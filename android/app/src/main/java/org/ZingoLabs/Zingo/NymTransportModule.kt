package org.ZingoLabs.Zingo

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import uniffi.zingo_nym_proxy_ffi.MixnetProxyHandle
import uniffi.zingo_nym_proxy_ffi.ProxyDeathObserver
import uniffi.zingo_nym_proxy_ffi.ProxyDeathReason
import uniffi.zingo_nym_proxy_ffi.discoverExitNodes

/**
 * The platform half of Mixnet Mode on Android (send-over-nym step 3,
 * zingolib#2513): hosts the UniFFI proxy shim (`uniffi.zingo_nym_proxy_ffi`)
 * inside the app process and offers its local SOCKS5 endpoint to the app
 * layer, which hands it to the wallet's `attach_mixnet` seam. The shim is a
 * UniFFI component distinct from the wallet's (`uniffi.zingo`) by ratified
 * decision — the loopback socket, not a shared compile unit, is the boundary
 * between the two lockfile-incompatible stacks.
 *
 * Lifecycle: `startMixnetTransport` (re)starts the proxy and resolves its
 * binding — the `host:port` endpoint and the Exit Node it bound, both of
 * which the wallet's attach seam requires.
 * A proxy that dies on its own is observed by the shim's liveness monitor;
 * the observer clears the stored handle so the next start begins afresh,
 * while the wallet's own probe surfaces the `died` mode the app polls and
 * reconnects from.
 *
 * Failures settle out of band in the error channel (zingo-mobile ADRs 0002
 * and 0003): the promise rejects under this module's name, never prose in
 * the data payload. JVM `Error`s from shim linkage are converted to
 * exceptions at this boundary because a build whose APK carries no shim
 * library must degrade fail-closed — an `UnsatisfiedLinkError` becomes a
 * rejected start, sends stay blocked, and the app survives to offer
 * re-enable.
 */
/**
 * The identity decision for a proxy death report (zingo-mobile#1227): a
 * death may clear only the handle its observer was started for. A closed
 * union so the observer must render both verdicts.
 */
internal sealed interface HandleDeathVerdict {
    /** The stored handle is the one that died; clear it. */
    data object ClearStored : HandleDeathVerdict

    /** The stored handle is a replacement (or absent); leave it running. */
    data object RetainStored : HandleDeathVerdict
}

/**
 * Pure: the stored handle is cleared only when it is identically the one
 * the reporting observer watched. Reference identity is the contract —
 * every start stores the exact instance it created.
 */
internal fun <T : Any> verdictOnDeath(stored: T?, watched: T?): HandleDeathVerdict =
    if (stored != null && stored === watched) {
        HandleDeathVerdict.ClearStored
    } else {
        HandleDeathVerdict.RetainStored
    }

class NymTransportModule internal constructor(reactContext: ReactApplicationContext?) :
    ReactContextBaseJavaModule(reactContext) {
    override fun getName(): String {
        return "NymTransportModule"
    }

    companion object {
        // One proxy per app process, shared across React context reloads.
        private val handleLock = Any()
        private var handle: MixnetProxyHandle? = null

        /**
         * Why the proxy last died, kept for the app's journal: the system log
         * it also goes to rotates within minutes.
         */
        private var lastDeathReason: String = ""

        /**
         * Frees the stored handle and clears the slot before anything that
         * can throw, so a failed restart never strands a destroyed wrapper.
         */
        private fun releaseHandle() {
            // destroy() frees the Rust Arc, whose Drop runs the ordered
            // off-thread teardown.
            val stored = handle
            handle = null
            stored?.destroy()
        }
    }

    /**
     * The proxy-owner-remediates contract: a death report clears the stored
     * handle and destroys it, which runs the ordered teardown on a proxy
     * whose dead endpoint the app layer never sees again. Recovery stays
     * with the app's coordinator, which reconnects when the wallet's own
     * liveness probe lands the `died` mode it is already polling.
     *
     * Identity-checked (#1227): the observer speaks only for the handle it
     * was started with, so a dying predecessor's late report cannot wipe a
     * fresh replacement. `watched` is assigned inside the same
     * `handleLock` section that stores the started handle, and `onDeath`
     * takes the lock, so a death can never observe a half-started state.
     */
    private class HandleClearingObserver : ProxyDeathObserver {
        var watched: MixnetProxyHandle? = null

        override fun onDeath(reason: ProxyDeathReason) {
            android.util.Log.w("NymTransportModule", "mixnet proxy died: $reason")
            synchronized(handleLock) {
                lastDeathReason = reason.toString()
                when (verdictOnDeath(handle, watched)) {
                    HandleDeathVerdict.ClearStored -> releaseHandle()
                    HandleDeathVerdict.RetainStored -> Unit
                }
            }
        }
    }

    /**
     * Runs `call`, converting JVM `Error`s (a missing or mismatched shim
     * library) into exceptions so [FfiOutcome] settles them as rejections
     * instead of the process dying.
     */
    private fun <T> guardingLinkage(call: () -> T): T = try {
        call()
    } catch (error: Error) {
        throw IllegalStateException("the nym proxy shim is unavailable", error)
    }

    /** One Exit Node drawn uniformly from those the Nym directory declares. */
    private fun drawExitNode(): String =
        discoverExitNodes().randomOrNull()
            ?: throw IllegalStateException("the Nym directory declared no exit node")

    @ReactMethod
    fun startMixnetTransport(promise: Promise) {
        FfiOutcome.settling(promise, "start_mixnet_transport") {
            guardingLinkage {
                synchronized(handleLock) {
                    releaseHandle()
                    val observer = HandleClearingObserver()
                    val started = MixnetProxyHandle.start(drawExitNode(), observer)
                    observer.watched = started
                    handle = started
                    val endpoint = started.socks5Endpoint()
                    val exitNode = started.exitNode()
                        ?: throw IllegalStateException("the started proxy reported no exit node")
                    Arguments.createMap().apply {
                        putString("socks5Addr", "${endpoint.host}:${endpoint.port}")
                        putString("exitNode", exitNode)
                    }
                }
            }
        }
    }

    /**
     * Hands over why the proxy last died, once, or an empty string when it has
     * not died since the last time anyone asked.
     */
    @ReactMethod
    fun takeProxyDeathReason(promise: Promise) {
        val reason = synchronized(handleLock) {
            val taken = lastDeathReason
            lastDeathReason = ""
            taken
        }
        promise.resolve(reason)
    }

    /**
     * Stops the hosted proxy, if one is running. Idempotent: stopping
     * nothing is a success, so a session that never went online can still
     * go Offline through the same call — the outcome, not the transition,
     * is the contract.
     */
    @ReactMethod
    fun stopMixnetTransport(promise: Promise) {
        FfiOutcome.settling(promise, "stop_mixnet_transport") {
            guardingLinkage<Any?> {
                synchronized(handleLock) {
                    releaseHandle()
                    null
                }
            }
        }
    }
}
