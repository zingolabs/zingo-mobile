package org.ZingoLabs.Zingo

import org.junit.Assert.assertEquals
import org.junit.Test
import uniffi.zingo.FailureKind
import uniffi.zingo.NymRequestException
import uniffi.zingo.ZingolibException

/**
 * The bridge-outcome contract for every migrated FFI
 * (zingo-mobile#1151): whether a call succeeded is knowable from the
 * channel of its result — Resolved versus Rejected — never from its
 * content. The rejection code is the FailureKind name of a Failed error,
 * otherwise the ZingolibException subclass name. The message is the error
 * detail, and the call name rides the outcome only for diagnostics. One
 * case per FFI, exercising a typed exception family the Rust side throws
 * for it and pinning the code that family must reject under.
 */
class FfiOutcomeTest {
    private val ffiFailures: Map<String, Pair<Exception, String>> = mapOf(
        "init_new" to (ZingolibException.Failed(FailureKind.INITIALIZATION, "boom") to "Initialization"),
        "init_from_seed" to (ZingolibException.Failed(FailureKind.INITIALIZATION, "boom") to "Initialization"),
        "init_from_ufvk" to (ZingolibException.Failed(FailureKind.INITIALIZATION, "boom") to "Initialization"),
        "init_from_bytes" to (ZingolibException.Failed(FailureKind.INITIALIZATION, "boom") to "Initialization"),
        "run_sync" to (ZingolibException.Failed(FailureKind.SYNC, "boom") to "Sync"),
        "pause_sync" to (ZingolibException.Failed(FailureKind.SYNC, "boom") to "Sync"),
        "status_sync" to (ZingolibException.Failed(FailureKind.SYNC, "boom") to "Sync"),
        "poll_sync" to (ZingolibException.Failed(FailureKind.SYNC, "boom") to "Sync"),
        "run_rescan" to (ZingolibException.Failed(FailureKind.RESCAN, "boom") to "Rescan"),
        // The read getters' Rust sides are prose-free; their one typed
        // failure family is the uninitialized client.
        "get_latest_block_wallet" to (ZingolibException.LightclientNotInitialized() to "LightclientNotInitialized"),
        "get_version" to (ZingolibException.LightclientNotInitialized() to "LightclientNotInitialized"),
        "get_unified_addresses" to (ZingolibException.LightclientNotInitialized() to "LightclientNotInitialized"),
        "get_transparent_addresses" to (ZingolibException.LightclientNotInitialized() to "LightclientNotInitialized"),
        "get_wallet_save_required" to (ZingolibException.LightclientNotInitialized() to "LightclientNotInitialized"),
        "get_config_wallet_performance" to (ZingolibException.LightclientNotInitialized() to "LightclientNotInitialized"),
        "get_wallet_version" to (ZingolibException.LightclientNotInitialized() to "LightclientNotInitialized"),
        "get_developer_donation_address" to (ZingolibException.LightclientNotInitialized() to "LightclientNotInitialized"),
        "get_zennies_for_zingo_donation_address" to (ZingolibException.LightclientNotInitialized() to "LightclientNotInitialized"),
        // The save shells resolve their helpers' contained boolean; what
        // rejects is an escaping exception, FFI-typed or platform I/O —
        // the latter is outside the typed family, hence "Unknown".
        "save_wallet_bytes" to (ZingolibException.Failed(FailureKind.SAVE, "boom") to "Save"),
        "save_wallet_backup" to (java.io.IOException("boom") to "Unknown"),
        // The wallet-read getters whose domain failures are the typed
        // Read variant.
        "get_balance" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_spendable_balance_total" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_value_transfers" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_messages" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_latest_block_server" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_seed" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_ufvk" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "wallet_kind" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_total_memobytes_to_address" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_total_value_to_address" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_total_spends_to_address" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_spendable_balance_with_address" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        "get_option_wallet" to (ZingolibException.Failed(FailureKind.READ, "boom") to "Read"),
        // Server-facing calls fail as the Indexer variant.
        "info_server" to (ZingolibException.Failed(FailureKind.INDEXER, "boom") to "Indexer"),
        "change_server" to (ZingolibException.Failed(FailureKind.INDEXER, "boom") to "Indexer"),
        "zec_price" to (ZingolibException.Failed(FailureKind.INDEXER, "boom") to "Indexer"),
        // Argument-validation failures are the InvalidInput variant.
        "parse_address" to (ZingolibException.Failed(FailureKind.INVALID_INPUT, "boom") to "InvalidInput"),
        "parse_ufvk" to (ZingolibException.Failed(FailureKind.INVALID_INPUT, "boom") to "InvalidInput"),
        "check_my_address" to (ZingolibException.Failed(FailureKind.INVALID_INPUT, "boom") to "InvalidInput"),
        "remove_transaction" to (ZingolibException.Failed(FailureKind.WALLET, "boom") to "Wallet"),
        "set_option_wallet" to (ZingolibException.Failed(FailureKind.WALLET, "boom") to "Wallet"),
        "create_new_unified_address" to (ZingolibException.Failed(FailureKind.WALLET, "boom") to "Wallet"),
        "create_new_transparent_address" to (ZingolibException.Failed(FailureKind.WALLET, "boom") to "Wallet"),
        "set_config_wallet_to_prod" to (ZingolibException.Failed(FailureKind.WALLET, "boom") to "Wallet"),
        "send" to (ZingolibException.Failed(FailureKind.SEND, "boom") to "Send"),
        "confirm" to (ZingolibException.Failed(FailureKind.SEND, "boom") to "Send"),
        "shield" to (ZingolibException.Failed(FailureKind.SHIELD, "boom") to "Shield"),
        "plan_orchard_drain" to (ZingolibException.Failed(FailureKind.SHIELD, "boom") to "Shield"),
        "drain_orchard_to_ironwood" to (ZingolibException.Failed(FailureKind.SHIELD, "boom") to "Shield"),
        // The side-channel polls map a poisoned progress lock to the
        // SideChannelPoisoned variant, never the lightclient lock's.
        "drain_status" to (ZingolibException.SideChannelPoisoned() to "SideChannelPoisoned"),
        "execute_due_parts_status" to (ZingolibException.SideChannelPoisoned() to "SideChannelPoisoned"),
        // The ZIP-318 migration family, one variant per call.
        "plan_ironwood_migration" to (ZingolibException.Failed(FailureKind.MIGRATION, "boom") to "Migration"),
        "start_ironwood_migration" to (ZingolibException.Failed(FailureKind.MIGRATION_CONSENT_STALE, "boom") to "MigrationConsentStale"),
        "continue_note_splitting" to (ZingolibException.Failed(FailureKind.MIGRATION_SPLIT, "boom") to "MigrationSplit"),
        "reschedule_parts" to (ZingolibException.Failed(FailureKind.MIGRATION_CADENCE_FIXED, "boom") to "MigrationCadenceFixed"),
        "migration_status" to (ZingolibException.MigrationNotInProgress() to "MigrationNotInProgress"),
        "reconcile_migration" to (ZingolibException.MigrationAlreadyInProgress() to "MigrationAlreadyInProgress"),
        "execute_due_parts" to (ZingolibException.Offline() to "Offline"),
        "cancel_ironwood_migration" to (ZingolibException.MigrationNotInProgress() to "MigrationNotInProgress"),
    )

    @Test
    fun resolvedValuesPassThroughUnclassified() {
        // The value deliberately wears the historical error sentinel:
        // classification must be by channel, never by content.
        val proseLikeData = "Error: looks like prose but is legitimate data"

        for ((call, _) in ffiFailures) {
            assertEquals(
                "FFI $call must resolve its value verbatim",
                FfiOutcome.Resolved(proseLikeData),
                FfiOutcome.of(call) { proseLikeData },
            )
        }
    }

    @Test
    fun thrownFfiErrorsRejectUnderTheirVariantName() {
        for ((call, case) in ffiFailures) {
            val (failure, code) = case
            assertEquals(
                "FFI $call must reject under the thrown variant's name",
                FfiOutcome.Rejected(code, call, failure),
                FfiOutcome.of(call) { throw failure },
            )
        }
    }

    @Test
    fun migrationVariantRejectsUnderItsVariantName() {
        val failure = ZingolibException.Failed(FailureKind.MIGRATION_CONSENT_STALE, "boom")
        assertEquals(
            FfiOutcome.Rejected("MigrationConsentStale", "start_ironwood_migration", failure),
            FfiOutcome.of("start_ironwood_migration") { throw failure },
        )
    }

    @Test
    fun lockPoisonedRejectsUnderItsVariantName() {
        // The one code the table above does not carry, thrown by any
        // lightclient call whose lock a panicking thread poisoned.
        val failure = ZingolibException.LightclientLockPoisoned()
        assertEquals(
            FfiOutcome.Rejected("LightclientLockPoisoned", "get_balance", failure),
            FfiOutcome.of("get_balance") { throw failure },
        )
    }

    @Test
    fun transmissionRejectsUnderItsVariantName() {
        val failure = ZingolibException.Transmission("boom", null)
        assertEquals(
            FfiOutcome.Rejected("Transmission", "confirm", failure),
            FfiOutcome.of("confirm") { throw failure },
        )
        assertEquals("boom", FfiOutcome.messageOf(failure))
    }

    @Test
    fun nymRequestFailuresRejectUnderTheirVariantName() {
        val unreached = NymRequestException.Unreached("no exit")
        assertEquals(
            FfiOutcome.Rejected("Unreached", "nym_http_get", unreached),
            FfiOutcome.of("nym_http_get") { throw unreached },
        )
        val offline = NymRequestException.Offline()
        assertEquals(
            FfiOutcome.Rejected("Offline", "nym_grpc_call", offline),
            FfiOutcome.of("nym_grpc_call") { throw offline },
        )
    }

    @Test
    fun failureKindCodesSpellTheRustVariant() {
        assertEquals("SendAfterDeshield", FfiOutcome.codeOf(FailureKind.SEND_AFTER_DESHIELD))
        assertEquals("WalletChainMismatch", FfiOutcome.codeOf(FailureKind.WALLET_CHAIN_MISMATCH))
        assertEquals("Initialization", FfiOutcome.codeOf(FailureKind.INITIALIZATION))
    }

    @Test
    fun unknownThrowableRejectsAsUnknown() {
        // The derivation is total: anything outside the typed FFI family
        // crosses under "Unknown", never under a class name of its own.
        val failure = IllegalStateException("not from the FFI")
        assertEquals(
            FfiOutcome.Rejected("Unknown", "get_version", failure),
            FfiOutcome.of("get_version") { throw failure },
        )
    }

    @Test
    fun `Tests that a full storage rejects as DiskFull`() {
        val failure = DiskFullException(java.io.IOException("write failed: ENOSPC (No space left on device)"))
        assertEquals(
            FfiOutcome.Rejected("DiskFull", "save_wallet_bytes", failure),
            FfiOutcome.of("save_wallet_bytes") { throw failure },
        )
    }
}
