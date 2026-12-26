package org.ZingoLabs.Zingo

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch

/**
 * Forwards Android's default-network callbacks to zingolib, which has no
 * route monitor on Android and asks for every one of them. Callbacks that
 * arrive while a report runs fold into one more report. A refusal other
 * than "no wallet open" reaches JavaScript as REFUSED_EVENT, and so does a
 * callback the system refused to register, once JavaScript runs.
 */
class NetworkChangeReporter(private val reactContext: ReactApplicationContext) {
    private val connectivity =
        reactContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val reports = Channel<Unit>(Channel.CONFLATED)
    private var registered = false

    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            report()
        }

        override fun onLost(network: Network) {
            report()
        }

        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
            report()
        }

        override fun onLinkPropertiesChanged(network: Network, properties: LinkProperties) {
            report()
        }
    }

    fun start() {
        scope.launch {
            for (ignored in reports) {
                val outcome = FfiOutcome.of("os_reported_change") {
                    uniffi.zingo.initLogging()
                    uniffi.zingo.osReportedChange()
                    null
                }
                if (outcome is FfiOutcome.Rejected && outcome.code != NO_WALLET) {
                    emitRefusal(outcome)
                }
            }
        }
        registered = try {
            connectivity.registerDefaultNetworkCallback(callback)
            true
        } catch (refused: RuntimeException) {
            reportOnResume(refused)
            false
        }
    }

    fun stop() {
        if (registered) {
            connectivity.unregisterNetworkCallback(callback)
            registered = false
        }
        scope.cancel()
    }

    /** Sends a failed registration to JavaScript the first time the host resumes, since the module starts before it runs. */
    private fun reportOnResume(refused: RuntimeException) {
        reactContext.addLifecycleEventListener(object : LifecycleEventListener {
            override fun onHostResume() {
                reactContext.removeLifecycleEventListener(this)
                emit(refused.javaClass.simpleName, refused.message ?: refused.javaClass.simpleName)
            }

            override fun onHostPause() {}

            override fun onHostDestroy() {}
        })
    }

    private fun report() {
        reports.trySend(Unit)
    }

    private fun emitRefusal(outcome: FfiOutcome.Rejected) {
        emit(outcome.code, FfiOutcome.messageOf(outcome.error) ?: outcome.code)
    }

    private fun emit(code: String, message: String) {
        if (!reactContext.hasActiveReactInstance()) {
            return
        }
        val refusal = Arguments.createMap()
        refusal.putString("code", code)
        refusal.putString("message", message)
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(REFUSED_EVENT, refusal)
    }

    companion object {
        const val REFUSED_EVENT = "networkReportRefused"

        /** With no wallet open there is no Nym client to restart. */
        private const val NO_WALLET = "LightclientNotInitialized"
    }
}
