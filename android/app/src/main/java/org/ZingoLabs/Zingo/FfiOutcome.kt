package org.ZingoLabs.Zingo

import com.facebook.react.bridge.Promise
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import uniffi.zingo.Failure
import uniffi.zingo.ZingolibException

/**
 * The outcome of an FFI call, classified by channel alone
 * (zingo-mobile#1151): the value a call returns is Resolved verbatim —
 * never inspected for an error sentinel — and a thrown exception is
 * Rejected under a stable code, the ZingolibError variant name. Both
 * bridges reject the same shape: the variant code and the error's own
 * message verbatim; the FFI's call name rides the outcome only for
 * diagnostics. No outcome is ever encoded as prose inside the success
 * channel.
 *
 * Classification (`of`) is pure — no I/O, no logging, no Android
 * dependencies — so it runs under plain JVM unit tests. Settling touches
 * only the React Native Promise interface.
 */
sealed class FfiOutcome {
    data class Resolved(val value: Any?) : FfiOutcome()

    data class Rejected(val code: String, val call: String, val error: Exception) : FfiOutcome()

    fun settle(promise: Promise, text: (ZingolibException) -> String = ZingolibException::text) {
        when (this) {
            is Resolved -> promise.resolve(value)
            // The code is the stable variant name the JS layer switches
            // on; the message crosses verbatim, the shape the iOS bridge
            // rejects with.
            is Rejected -> promise.reject(code, messageOf(error, text) ?: code, error)
        }
    }

    companion object {
        fun codeOf(error: Exception): String = when (error) {
            is ZingolibException.Failed -> failureCode(error.failure)
            is ZingolibException -> error.javaClass.simpleName
            is DiskFullException -> "DiskFull"
            else -> "Unknown"
        }

        fun failureCode(failure: Failure): String = when (failure) {
            Failure.PANIC -> "Panic"
            Failure.SAVE -> "Save"
            Failure.INIT -> "Init"
            Failure.SYNC -> "Sync"
            Failure.RESCAN -> "Rescan"
            Failure.READ -> "Read"
            Failure.SEND -> "Send"
            Failure.SHIELD -> "Shield"
            Failure.SEND_AFTER_DESHIELD -> "SendAfterDeshield"
            Failure.INVALID_INPUT -> "InvalidInput"
            Failure.WALLET -> "Wallet"
            Failure.INDEXER -> "Indexer"
            Failure.MIGRATION_CONSENT_STALE -> "MigrationConsentStale"
            Failure.MIGRATION_CADENCE_FIXED -> "MigrationCadenceFixed"
            Failure.MIGRATION_SPLIT -> "MigrationSplit"
            Failure.MIGRATION -> "Migration"
            Failure.MIXNET -> "Mixnet"
            Failure.WALLET_CHAIN_MISMATCH -> "WalletChainMismatch"
        }

        fun messageOf(
            error: Throwable,
            text: (ZingolibException) -> String = ZingolibException::text,
        ): String? = when (error) {
            is ZingolibException -> text(error)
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
