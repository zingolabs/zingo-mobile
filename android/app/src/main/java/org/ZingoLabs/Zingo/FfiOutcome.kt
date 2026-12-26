package org.ZingoLabs.Zingo

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.WritableMap
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import uniffi.zingo.FailureKind
import uniffi.zingo.NodeReject
import uniffi.zingo.NymRequestException
import uniffi.zingo.ZingolibException

/**
 * The outcome of an FFI call, classified by channel alone
 * (zingo-mobile#1151): the value a call returns is Resolved verbatim —
 * never inspected for an error sentinel — and a thrown exception is
 * Rejected under a stable code: the FailureKind name of a Failed error,
 * otherwise the ZingolibError variant name. Both bridges reject the same
 * shape: that code and the error detail; the FFI's call name rides the
 * outcome only for diagnostics. No outcome is ever encoded as prose inside
 * the success channel.
 *
 * Classification (`of`) is pure — no I/O, no logging, no Android
 * dependencies — so it runs under plain JVM unit tests. Settling touches
 * only the React Native Promise interface.
 */
sealed class FfiOutcome {
    data class Resolved(val value: Any?) : FfiOutcome()

    data class Rejected(val code: String, val call: String, val error: Exception) : FfiOutcome()

    /** Settles `promise`, with `newMap` making the userInfo map, native in the app because `PromiseImpl.reject` asserts it. */
    fun settle(promise: Promise, newMap: () -> WritableMap = Arguments::createMap) {
        when (this) {
            is Resolved -> promise.resolve(value)
            is Rejected -> when (val reject = rejectOf(error)) {
                null -> promise.reject(code, messageOf(error) ?: code, error)
                else -> promise.reject(code, messageOf(error) ?: code, error, userInfoOf(reject, newMap()))
            }
        }
    }

    companion object {
        /**
         * The stable rejection code: the FailureKind name of a Failed error,
         * otherwise the ZingolibException or NymRequestException subclass name. Anything outside the
         * typed family is "Unknown", except a full storage, "DiskFull".
         */
        fun codeOf(error: Exception): String = when (error) {
            is ZingolibException.Failed -> codeOf(error.failure)
            is ZingolibException -> error.javaClass.simpleName
            is NymRequestException -> error.javaClass.simpleName
            is DiskFullException -> "DiskFull"
            else -> "Unknown"
        }

        /** The PascalCase name of a FailureKind, the spelling of the Rust variant. */
        fun codeOf(failure: FailureKind): String =
            failure.name.split('_').joinToString("") { it.lowercase().replaceFirstChar(Char::uppercase) }

        /** The node's refusal of a failed transmission, when the node answered one. */
        fun rejectOf(error: Throwable): NodeReject? = (error as? ZingolibException.Transmission)?.reject

        /** Fills `map` with the node's refusal for the userInfo that crosses to JavaScript. */
        fun userInfoOf(reject: NodeReject, map: WritableMap): WritableMap =
            map.apply {
                putInt("rejectCode", reject.code)
                putString("rejectReason", reject.reason)
            }

        /** The detail of a Failed or Transmission error, otherwise the exception message. */
        fun messageOf(error: Throwable): String? = when (error) {
            is ZingolibException.Failed -> error.detail
            is ZingolibException.Transmission -> error.detail
            is ZingolibException -> null
            else -> error.message
        }

        fun of(call: String, ffi: () -> Any?): FfiOutcome = try {
            Resolved(ffi())
        } catch (e: Exception) {
            Rejected(codeOf(e), call, e)
        }

        /**
         * Classifies `ffi` and settles `promise` with its outcome — the
         * one dispatch seam for every bridge method with no dispatch needs
         * of its own. The contract: `ffi` runs on the IO dispatcher, never
         * on the calling (React Native native-modules) thread, and the
         * promise settles on `main` — the pattern the sync family
         * established. React Native serializes all native-module calls onto
         * one thread, so a slow FFI — a wallet save, a server dial — must
         * not stall every other bridge call behind it.
         */
        fun settling(
            promise: Promise,
            call: String,
            main: CoroutineDispatcher = Dispatchers.Main,
            ffi: () -> Any?,
        ) {
            CoroutineScope(Dispatchers.IO).launch {
                val outcome = of(call, ffi)
                withContext(main) {
                    outcome.settle(promise)
                }
            }
        }
    }
}
