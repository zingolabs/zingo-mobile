package org.ZingoLabs.Zingo

import android.content.Context
import android.util.Log
import android.util.Base64
import androidx.security.crypto.EncryptedFile
import androidx.security.crypto.MasterKeys
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Promise
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import org.json.JSONArray
import org.json.JSONObject
import org.ZingoLabs.Zingo.Constants.*

class RPCModule internal constructor(private val reactContext: ReactApplicationContext?) : ReactContextBaseJavaModule(reactContext) {
    private val applicationContext: Context = reactContext?.applicationContext ?: MainApplication.getAppContext()!!

    override fun getName(): String {
        return "RPCModule"
    }

    private val filesDir: File get() = applicationContext.filesDir

    // The keyset is one per app; the file *name* is the AAD, so a file with
    // the same name in another directory decrypts with the same keyset.
    private fun buildEncryptedFile(file: File): EncryptedFile {
        val masterKeyAlias = MasterKeys.getOrCreate(MasterKeys.AES256_GCM_SPEC)
        return EncryptedFile.Builder(
            file,
            applicationContext,
            masterKeyAlias,
            EncryptedFile.FileEncryptionScheme.AES256_GCM_HKDF_4KB,
        ).build()
    }

    // The legacy decrypt used only as load recovery. Injectable so a test
    // can replay a transient Keystore failure (DoubleWrapReproTest).
    internal var legacyDecrypt: (File) -> String = { readEncryptedFile(it) }

    companion object {
        /** The wallet whose folder saves land in, null while no wallet file is open. */
        @Volatile
        @JvmField
        internal var openWalletId: String? = null

        /** The meta a new wallet commits with on its first save. */
        @Volatile
        @JvmField
        internal var pendingMeta: JSONObject? = null
    }

    fun fileExists(fileName: String): Boolean {
        // Check if a file already exists
        val file = File(applicationContext.filesDir, fileName)
        return if (file.exists()) {
            Log.i("MAIN", "File $fileName exists")
            true
        } else {
            Log.i("MAIN", "File $fileName DOES NOT exist")
            false
        }
    }

    private fun deleteFile(fileName: String): Boolean {
        val file = applicationContext.getFileStreamPath(fileName)
        return file!!.delete()
    }

    private fun readEncryptedFile(file: File): String {
        return buildEncryptedFile(file).openFileInput().use { input ->
            input.bufferedReader(Charsets.UTF_8).readText()
        }
    }

    // The full zingolib parse behind every destructive file decision.
    private fun isIntactWallet(bytes: ByteArray): Boolean = try {
        uniffi.zingo.validateWalletBytes(walletBytes = bytes)
        true
    } catch (e: Exception) {
        Log.w("MAIN", "[Native] wallet bytes failed validation: $e")
        false
    }

    // Writes validated plain wallet bytes.
    private fun writeWalletBytes(dir: File, fileName: String, bytes: ByteArray) {
        uniffi.zingo.validateWalletBytes(walletBytes = bytes)
        PlainWalletFile.write(dir, fileName, bytes)
    }

    // Reads a wallet file as raw bytes: the plain format first (the
    // format every save writes since the encryption removal, and the
    // legacy plain format of Zingo ≤ 2.0.20), then the legacy encrypted
    // formats as recovery only. A successful legacy read migrates the file
    // to plain in the same call; the legacy bytes stay at their path until
    // the verified temp copy renames over them, and a double wrap
    // additionally keeps its original at "$fileName.prerepair".
    //
    // Classification uses the raw bytes, never a trial decrypt (#965), so
    // a transient Keystore failure can only fail this read and the next
    // launch retries from unchanged bytes.
    //
    // A thrown IOException here is outside the FFI's typed family, so a
    // bridge caller rejects it under the "Unknown" code; the message text
    // is the user-actionable diagnosis.
    private fun readWalletBytes(dir: File, fileName: String): ByteArray {
        PlainWalletFile.resolveInterruptedMigration(dir, fileName, ::isIntactWallet)
        PlainWalletFile.readIfPlain(dir, fileName)?.let {
            return it
        }
        val file = File(dir, fileName)
        if (!file.exists()) {
            throw FileNotFoundException("Error: $fileName does not exist")
        }
        val payload = try {
            Base64.decode(legacyDecrypt(file), Base64.NO_WRAP)
        } catch (decryptError: Exception) {
            Log.e(
                "MAIN",
                "[$fileName] not a plain wallet and decryption failed, Keystore key likely lost: $decryptError"
            )
            throw IOException(
                "Error: wallet decryption failed and the file is not a plain wallet. " +
                "This usually means the device Keystore was reset, a backup of an old " +
                "wallet was restored, or the OEM Keystore lost its keys. Please restore " +
                "the wallet from your seed phrase or from your Viewing Key (UFVK).",
                decryptError
            )
        }
        val plain = when (WalletFileEnvelope.classify(payload)) {
            WalletFileEnvelope.PayloadKind.PLAIN_WALLET -> payload
            WalletFileEnvelope.PayloadKind.TINK_ENVELOPE -> {
                val unwrapErrors = mutableListOf<String>()
                val unwrapped = unwrapToPlainWallet(fileName, payload, unwrapErrors)
                    ?: throw IOException(
                        "Error: $fileName is wrapped in envelopes that could not be " +
                        "removed ($unwrapErrors). Please restore the wallet from your " +
                        "seed phrase or from your Viewing Key (UFVK)."
                    )
                file.copyTo(File(dir, "$fileName.prerepair"), overwrite = true)
                Log.i("MAIN", "[$fileName] removed ${unwrapped.second} extra envelope layer(s)")
                unwrapped.first
            }
            WalletFileEnvelope.PayloadKind.UNKNOWN ->
                throw IOException(
                    "Error: the decrypted content of $fileName is not a wallet. Please " +
                    "restore the wallet from your seed phrase or from your Viewing Key (UFVK)."
                )
        }
        try {
            uniffi.zingo.validateWalletBytes(walletBytes = plain)
            if (PlainWalletFile.migrateIfStillLegacy(dir, fileName, plain)) {
                Log.i("MAIN", "[$fileName] migrated to plain wallet bytes")
            }
        } catch (writeError: Exception) {
            Log.e("MAIN", "[$fileName] migration to plain skipped: $writeError")
        }
        return plain
    }

    // The content digest of a legacy root wallet file, streamed when the
    // file is plain and decrypted when it is legacy.
    private fun walletDigest(fileName: String): ByteArray =
        if (PlainWalletFile.readsPlain(filesDir, fileName)) {
            PlainWalletFile.digest(filesDir, fileName)
        } else {
            PlainWalletFile.digest(readWalletBytes(filesDir, fileName))
        }

    // Restores the legacy root wallet file from its "$fileName.write.tmp"
    // stash when the file fails the full parse, and drops the orphan once
    // the file passes.
    fun completePendingWrite() {
        val fileName = WalletFileName.value
        val tempName = "$fileName.write.tmp"
        if (!fileExists(tempName)) return
        try {
            val targetIntact = fileExists(fileName) && try {
                isIntactWallet(readWalletBytes(filesDir, fileName))
            } catch (_: Exception) {
                false
            }
            if (!targetIntact) {
                writeWalletBytes(filesDir, fileName, readWalletBytes(filesDir, tempName))
                Log.i("MAIN", "[Native] completePendingWrite: restored $fileName from $tempName")
            }
            deleteFile(tempName)
        } catch (e: Exception) {
            Log.e("MAIN", "[Native] completePendingWrite for $fileName failed: $e", e)
            // Leave temp in place for diagnosis / next attempt.
        }
    }

    // The legacy wallet and backup swap of older builds, finished before
    // the root files move into folders (audit Issue P (b)). The swap ran as:
    //   (1) write temp(originalMain)
    //   (2) write main(originalBackup)
    //   (3) write backup(originalMain)
    //   (4) delete temp
    // Recovery goes by content digest, and `walletDigest` levels the
    // formats: the temp may be a legacy encrypted file from an old release
    // or plain bytes from the current one.
    //
    // Possible interrupted states (temp exists with originalMain):
    //   between (1)–(2): main == temp  → write main(backup), write backup(temp)
    //   between (2)–(3): main != temp AND backup != temp → write backup(temp)
    //   between (3)–(4): main != temp AND backup == temp → nothing to write
    // Idempotent, a no-op when no temp file is present.
    fun completePendingSwap() {
        val tempFile = File(filesDir, WalletTempSwapFileName.value)
        if (!tempFile.exists()) return
        try {
            val tempDigest = walletDigest(WalletTempSwapFileName.value)
            if (fileExists(WalletFileName.value)) {
                if (walletDigest(WalletFileName.value).contentEquals(tempDigest)) {
                    // (1)–(2) window: main not yet overwritten.
                    if (fileExists(WalletBackupFileName.value)) {
                        writeWalletBytes(filesDir, WalletFileName.value, readWalletBytes(filesDir, WalletBackupFileName.value))
                    }
                    writeWalletBytes(filesDir, WalletBackupFileName.value, readWalletBytes(filesDir, WalletTempSwapFileName.value))
                } else {
                    // (2)–(3) or post-(3) window: main already holds the new content.
                    val backupMatches = fileExists(WalletBackupFileName.value) &&
                        walletDigest(WalletBackupFileName.value).contentEquals(tempDigest)
                    if (!backupMatches) {
                        // (2)–(3) window or backup missing: write the lost content.
                        writeWalletBytes(filesDir, WalletBackupFileName.value, readWalletBytes(filesDir, WalletTempSwapFileName.value))
                    }
                    // else: post-(3), backup already correct.
                }
            } else {
                // Main missing: restore from temp.
                writeWalletBytes(filesDir, WalletFileName.value, readWalletBytes(filesDir, WalletTempSwapFileName.value))
            }
            deleteFile(WalletTempSwapFileName.value)
            Log.i("MAIN", "[Native] completePendingSwap: interrupted swap recovered")
        } catch (e: Exception) {
            // The temp can hold the only copy of the original main wallet,
            // so it stays in place for diagnosis and the next attempt.
            Log.e("MAIN", "[Native] completePendingSwap failed: $e", e)
        }
    }

    private fun resolvePendingWalletFiles() {
        // Migration resolution runs first so a device stalled with only a
        // `.migrating` copy answers "exists". Write recovery runs before
        // swap recovery: a half-written save can leave main missing, which
        // would make a pending swap unable to read main.
        PlainWalletFile.resolveInterruptedMigration(filesDir, WalletFileName.value, ::isIntactWallet)
        completePendingWrite()
        completePendingSwap()
    }

    private fun legacySettings(): JSONObject? = try {
        JSONObject(File(filesDir, "settings.json").readText())
    } catch (e: Exception) {
        null
    }

    private fun legacyServer(): JSONObject? = legacySettings()?.optJSONObject("server")

    /** Moves a root wallet file into its folder, made plain first because a backup's encrypted bytes decrypt only under the legacy name. */
    private fun adoptLegacy(fileName: String, name: String, active: Boolean) {
        if (!fileExists(fileName)) return
        val server = legacyServer()
        val chain = try {
            val bytes = readWalletBytes(filesDir, fileName)
            if (!PlainWalletFile.readsPlain(filesDir, fileName)) {
                writeWalletBytes(filesDir, fileName, bytes)
            }
            uniffi.zingo.readWalletChain(walletBytes = bytes)
        } catch (e: Exception) {
            if (fileName != WalletStore.WALLET) {
                Log.e("MAIN", "[Native] $fileName stays in place, it does not read: $e")
                return
            }
            Log.w("MAIN", "[Native] $fileName moves unread: $e")
            server?.optString("chainName")
        }
        val uri = server?.takeIf { it.optString("chainName") == chain }?.optString("uri")
        WalletStore.adoptLegacy(filesDir, fileName, name, active, chain, uri)
    }

    /** Brings the files dir to the folder layout and ends what a crash interrupted. */
    fun prepareWallets() {
        PlainWalletFile.locked {
            resolvePendingWalletFiles()
            WalletStore.sweep(filesDir, openWalletId)
            adoptLegacy(WalletFileName.value, "Wallet 1", true)
            adoptLegacy(WalletBackupFileName.value, "Wallet Backup", false)
        }
    }

    /** The active wallet's server uri and chain as its meta records them, the legacy settings.json ones when the meta has none; an empty uri when either says offline. */
    fun activeServer(): Pair<String, String>? {
        prepareWallets()
        val settings = legacySettings()
        val legacy = settings?.optJSONObject("server")
        val id = WalletStore.active(filesDir)
        val meta = WalletStore.list(filesDir).firstOrNull { it.id == id }?.meta
        val server = meta?.optJSONObject("server") ?: legacy ?: return null
        val chain = server.optString("chainName")
            .ifEmpty { meta?.optString("chain") ?: "" }
            .ifEmpty { legacy?.optString("chainName") ?: "" }
        val select = (meta?.optString("selectServer") ?: "")
            .ifEmpty { settings?.optString("selectServer") ?: "" }
        val uri = if (select == "offline") "" else server.optString("uri")
        return Pair(uri, chain)
    }

    /** The server uri and chain of the wallet `id` as its meta records them, the legacy settings.json ones on its network when the meta has none; an empty uri when either says offline. */
    fun walletServer(id: String): Pair<String, String>? {
        val meta = WalletStore.list(filesDir).firstOrNull { it.id == id }?.meta ?: return null
        val chain = meta.optString("chain")
        val settings = legacySettings()
        val legacy = settings?.optJSONObject("server")?.takeIf { it.optString("chainName") == chain }
        val server = meta.optJSONObject("server") ?: legacy ?: return null
        val select = meta.optString("selectServer")
            .ifEmpty { if (legacy != null) settings?.optString("selectServer") ?: "" else "" }
        val uri = if (select == "offline") "" else server.optString("uri")
        return Pair(uri, server.optString("chainName").ifEmpty { chain })
    }

    fun hasActiveWallet(): Boolean {
        prepareWallets()
        return WalletStore.active(filesDir) != null
    }

    internal fun activeWalletDir(): File =
        WalletStore.active(filesDir)?.let { WalletStore.dir(filesDir, it) } ?: filesDir

    internal fun closeWalletFile() {
        PlainWalletFile.locked {
            openWalletId = null
            pendingMeta = null
        }
    }

    @ReactMethod
    fun walletExists(promise: Promise) {
        FfiOutcome.of("wallet_exists") {
            hasActiveWallet()
        }.settle(promise)
    }

    /** Takes the client back from a nightly sync in progress and answers the id of the wallet it holds, empty when it holds none. */
    @ReactMethod
    fun claimClient(promise: Promise) {
        FfiOutcome.settling(promise, "claim_client") {
            BackgroundSync.cancel()
            openWalletId ?: ""
        }
    }

    @ReactMethod
    fun appFileExists(name: String, promise: Promise) {
        try {
            promise.resolve(AppFiles.exists(applicationContext.filesDir, name))
        } catch (e: Exception) {
            promise.reject("Read", e.message, e)
        }
    }

    @ReactMethod
    fun readAppFile(name: String, promise: Promise) {
        try {
            promise.resolve(AppFiles.read(applicationContext.filesDir, name))
        } catch (e: Exception) {
            promise.reject("Read", e.message, e)
        }
    }

    @ReactMethod
    fun writeAppFile(name: String, text: String, promise: Promise) {
        try {
            AppFiles.write(applicationContext.filesDir, name, text)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("Write", e.message, e)
        }
    }

    // The FFI contract is structural (zingo-mobile#1151; audit Issue Q):
    // null means no save was needed, bytes are the wallet export, and
    // failure throws. The export lands on disk verbatim, so the file is
    // byte-identical to a desktop zingolib wallet.
    fun saveWalletFile(): Boolean =
        try {
            saveOpenWallet()
        } catch (e: DiskFullException) {
            Log.e("MAIN", "[Native] The storage is full. Couldn't save the wallet. $e")
            false
        }

    /** Saves the open wallet, a full storage thrown as DiskFullException and every other failure contained as false. */
    internal fun saveOpenWallet(): Boolean {
        return try {
            uniffi.zingo.initLogging()

            val id = openWalletId
            if (id == null) {
                Log.w("MAIN", "[Native] no wallet file open, save refused")
                return false
            }
            val walletBytes = uniffi.zingo.saveWalletBytes()
            if (walletBytes == null) {
                Log.i("MAIN", "[Native] No need to save the wallet.")
                true
            } else {
                Log.i("MAIN", "[Native] file size: ${walletBytes.size} bytes")
                PlainWalletFile.locked {
                    if (openWalletId != id) {
                        Log.w("MAIN", "[Native] another wallet opened during the export, save refused")
                        false
                    } else {
                        PlainWalletFile.write(WalletStore.dir(filesDir, id), WalletStore.WALLET, walletBytes)
                        pendingMeta?.let { meta ->
                            WalletStore.writeMeta(filesDir, id, meta)
                            WalletStore.setActive(filesDir, id)
                            pendingMeta = null
                        }
                        true
                    }
                }
            }
        } catch (e: Exception) {
            if (WalletStore.isDiskFull(e)) throw DiskFullException(e)
            Log.e("MAIN", "[Native] Unexpected error. Couldn't save the wallet. $e")
            false
        }
    }

    // Wallet-file diagnosis and the double-wrap repair. Support tooling for
    // the 2.0.21 incident: the migration of that release re-wrapped an
    // already encrypted file after a transient Keystore failure, and
    // zingolib then reported "Failed to read wallet version <huge number>".

    // Includes each .migrating twin, a plain copy that flags an interrupted migration, but not the encrypted .prerepair/.broken copies that would only read as undecryptable.
    private fun walletFileNames(): List<String> =
        WalletStore.WALLET.let {
            listOf(it, "$it.write.tmp", "$it.migrating")
        }

    // The outer layer stored the base64 text of an inner envelope. The inner
    // envelope goes under the same file name in a scratch dir, because the
    // name is the AAD.
    private fun unwrapEnvelope(fileName: String, envelope: ByteArray): ByteArray {
        val scratchDir = File(applicationContext.cacheDir, "wallet-unwrap").apply { mkdirs() }
        val scratch = File(scratchDir, fileName)
        try {
            scratch.delete()
            scratch.writeBytes(envelope)
            val text = buildEncryptedFile(scratch).openFileInput().use { it.readBytes() }
            return Base64.decode(text, Base64.NO_WRAP)
        } finally {
            scratch.delete()
        }
    }

    // Peels nested envelopes until a plain wallet appears, at most
    // MAX_UNWRAP_DEPTH layers. Returns the plain bytes and the layers removed.
    private fun unwrapToPlainWallet(
        fileName: String,
        payload: ByteArray,
        errors: MutableList<String>? = null,
    ): Pair<ByteArray, Int>? {
        var bytes = payload
        for (depth in 0..WalletFileEnvelope.MAX_UNWRAP_DEPTH) {
            when (WalletFileEnvelope.classify(bytes)) {
                WalletFileEnvelope.PayloadKind.PLAIN_WALLET -> return Pair(bytes, depth)
                WalletFileEnvelope.PayloadKind.UNKNOWN -> {
                    errors?.add("depth $depth: payload is neither a wallet nor a Tink envelope")
                    return null
                }
                WalletFileEnvelope.PayloadKind.TINK_ENVELOPE -> {
                    if (depth == WalletFileEnvelope.MAX_UNWRAP_DEPTH) {
                        errors?.add("still an envelope after ${WalletFileEnvelope.MAX_UNWRAP_DEPTH} layers")
                        return null
                    }
                    bytes = try {
                        unwrapEnvelope(fileName, bytes)
                    } catch (e: Exception) {
                        Log.w("MAIN", "[$fileName] unwrap at depth $depth failed: $e")
                        errors?.add("depth $depth: $e")
                        return null
                    }
                }
            }
        }
        return null
    }

    internal fun decryptedPayload(file: File): ByteArray =
        Base64.decode(legacyDecrypt(file), Base64.NO_WRAP)

    private fun fileHeadHex(file: File): String =
        file.inputStream().use { input ->
            val head = ByteArray(16)
            val n = input.read(head)
            (0 until maxOf(n, 0)).joinToString("") { "%02x".format(head[it]) }
        }

    // state: missing | plainWallet | encryptedLegacy | doubleWrapped | undecryptable | unknown
    internal fun diagnoseWalletFile(dir: File, fileName: String): JSONObject {
        val file = File(dir, fileName)
        val report = JSONObject()
            .put("name", fileName)
            .put("size", if (file.exists()) file.length() else 0)
            .put("mtime", if (file.exists()) file.lastModified() else 0)
            .put("depth", 0)
            .put("repairable", false)
        if (!file.exists()) return report.put("state", "missing")
        report.put("head", fileHeadHex(file))
        if (PlainWalletFile.readIfPlain(dir, fileName) != null) {
            return report.put("state", "plainWallet")
        }
        val payload = try {
            decryptedPayload(file)
        } catch (e: Exception) {
            Log.w("MAIN", "[$fileName] diagnosis: encrypted read failed: $e")
            return report.put("readError", e.toString()).put("state", "undecryptable")
        }
        return when (WalletFileEnvelope.classify(payload)) {
            WalletFileEnvelope.PayloadKind.PLAIN_WALLET -> report.put("state", "encryptedLegacy")
            WalletFileEnvelope.PayloadKind.UNKNOWN -> report.put("state", "unknown")
            WalletFileEnvelope.PayloadKind.TINK_ENVELOPE -> {
                val unwrapErrors = mutableListOf<String>()
                val unwrapped = unwrapToPlainWallet(fileName, payload, unwrapErrors)
                report.put("state", "doubleWrapped")
                    .put("repairable", unwrapped != null)
                    .put("depth", unwrapped?.second ?: 0)
                    .put("unwrapErrors", JSONArray(unwrapErrors))
            }
        }
    }

    @ReactMethod
    fun walletFileDiagnosisInfo(promise: Promise) {
        FfiOutcome.settling(promise, "wallet_file_diagnosis") {
            val dir = activeWalletDir()
            val files = JSONArray()
            for (name in walletFileNames()) {
                files.put(
                    try {
                        diagnoseWalletFile(dir, name)
                    } catch (e: Exception) {
                        Log.e("MAIN", "[$name] diagnosis failed: $e")
                        JSONObject().put("name", name).put("state", "unknown")
                            .put("size", 0).put("depth", 0).put("repairable", false)
                    }
                )
            }
            JSONObject().put("files", files).toString()
        }
    }

    // Outcome per file: repaired | skipped | failed. The untouched original
    // stays at "$fileName.prerepair" (raw copy, decryptable only under the
    // original name), and the repaired file holds plain wallet bytes.
    internal fun repairDoubleWrappedFile(dir: File, fileName: String): String {
        val file = File(dir, fileName)
        if (!file.exists()) return "skipped"
        if (PlainWalletFile.readIfPlain(dir, fileName) != null) return "skipped"
        val payload = try {
            decryptedPayload(file)
        } catch (e: Exception) {
            Log.w("MAIN", "[$fileName] repair: encrypted read failed, nothing to unwrap: $e")
            return "skipped"
        }
        if (WalletFileEnvelope.classify(payload) != WalletFileEnvelope.PayloadKind.TINK_ENVELOPE) return "skipped"
        val unwrapped = unwrapToPlainWallet(fileName, payload) ?: return "failed"
        return try {
            uniffi.zingo.validateWalletBytes(walletBytes = unwrapped.first)
            file.copyTo(File(dir, "$fileName.prerepair"), overwrite = true)
            PlainWalletFile.write(dir, fileName, unwrapped.first)
            val verified = PlainWalletFile.readIfPlain(dir, fileName) != null
            Log.i("MAIN", "[$fileName] repair: removed ${unwrapped.second} layer(s), verified=$verified")
            if (verified) "repaired" else "failed"
        } catch (e: Exception) {
            Log.e("MAIN", "[$fileName] repair: rewrite failed: $e")
            "failed"
        }
    }

    // Salvages seed and birthday from the raw bytes of the closed wallet
    // file and keeps the damaged bytes at "$fileName.broken".
    internal fun walletFileRecoveryInfoNative(): String {
        val dir = activeWalletDir()
        val file = File(dir, WalletStore.WALLET)
        val salvaged = uniffi.zingo.readWalletRecoveryInfo(walletBytes = file.readBytes())
        file.copyTo(File(dir, "${WalletStore.WALLET}.broken"), overwrite = true)
        return salvaged
    }

    @ReactMethod
    fun walletFileRecoveryInfo(promise: Promise) {
        FfiOutcome.settling(promise, "read_wallet_recovery_info") {
            uniffi.zingo.initLogging()
            walletFileRecoveryInfoNative()
        }
    }

    // The chain the wallet file was written for: main, test or regtest.
    @ReactMethod
    fun walletChainInfo(promise: Promise) {
        FfiOutcome.settling(promise, "read_wallet_chain") {
            uniffi.zingo.initLogging()
            uniffi.zingo.readWalletChain(walletBytes = readWalletBytes(activeWalletDir(), WalletStore.WALLET))
        }
    }

    @ReactMethod
    fun repairDoubleWrappedWalletProcess(promise: Promise) {
        FfiOutcome.settling(promise, "repair_double_wrapped_wallet") {
            JSONObject()
                .put(WalletStore.WALLET, repairDoubleWrappedFile(activeWalletDir(), WalletStore.WALLET))
                .toString()
        }
    }

    fun saveBackgroundFile(json: String) {
        try {
            AppFiles.write(applicationContext.filesDir, BackgroundFileName.value, json)
        } catch (e: Exception) {
            Log.e("MAIN", "[Native] Unexpected error. Couldn't save the background file")
        }
    }

    private fun syncSettings(performancelevel: String, minconfirmations: String) =
        uniffi.zingo.SyncSettings(performanceLevel = performancelevel, minConfirmations = minconfirmations.toUInt())

    private fun connection(serveruri: String, chainhint: String, performancelevel: String, minconfirmations: String) =
        uniffi.zingo.IndexerConnection(indexer = indexerChoice(serveruri), chainHint = chainhint, sync = syncSettings(performancelevel, minconfirmations), nymCacheDir = nymCacheDir())

    /** The app-private directory where the Nym client keeps its network snapshot. */
    private fun nymCacheDir(): String = File(filesDir, "nym").apply { mkdirs() }.absolutePath

    /** Opens a folder for the wallet just initialized, committed by its first save as the active wallet. */
    private fun openNewWallet(serveruri: String, chainhint: String, kind: String) {
        val id = WalletStore.allocate(filesDir)
        PlainWalletFile.locked {
            pendingMeta = WalletStore.newMeta(filesDir, id, WalletStore.defaultName(filesDir), chainhint, serveruri, kind)
            openWalletId = id
        }
        try {
            saveOpenWallet()
        } catch (e: DiskFullException) {
            closeWalletFile()
            WalletStore.dir(filesDir, id).deleteRecursively()
            throw e
        }
    }

    @ReactMethod
    fun createNewWallet(serveruri: String, birthday: String, chainhint: String, performancelevel: String, minconfirmations: String, promise: Promise) {
        FfiOutcome.settling(promise, "init_new") {
            BackgroundSync.cancel()
            uniffi.zingo.initLogging()
            closeWalletFile()

            // Create a seed. initNew throws on failure, so reaching the save
            // implies the wallet exists. Offline (empty serveruri) uses
            // `birthday` in place of the chain tip; online it is ignored
            // (pass "0").
            val resp = uniffi.zingo.initNew(connection = connection(serveruri, chainhint, performancelevel, minconfirmations), birthday = birthday.toUInt())
            openNewWallet(serveruri, chainhint, "seed")
            resp
        }
    }

    @ReactMethod
    fun restoreWalletFromSeed(seed: String, birthday: String, serveruri: String, chainhint: String, performancelevel: String, minconfirmations: String, promise: Promise) {
        FfiOutcome.settling(promise, "init_from_seed") {
            BackgroundSync.cancel()
            uniffi.zingo.initLogging()
            closeWalletFile()

            val resp = uniffi.zingo.initFromSeed(seed = seed, birthday = birthday.toUInt(), connection = connection(serveruri, chainhint, performancelevel, minconfirmations))
            openNewWallet(serveruri, chainhint, "seed")
            resp
        }
    }

    @ReactMethod
    fun restoreWalletFromUfvk(ufvk: String, birthday: String, serveruri: String, chainhint: String, performancelevel: String, minconfirmations: String, promise: Promise) {
        FfiOutcome.settling(promise, "init_from_ufvk") {
            BackgroundSync.cancel()
            uniffi.zingo.initLogging()
            closeWalletFile()

            val resp = uniffi.zingo.initFromUfvk(ufvk = ufvk, birthday = birthday.toUInt(), connection = connection(serveruri, chainhint, performancelevel, minconfirmations))
            openNewWallet(serveruri, chainhint, "ufvk")
            resp
        }
    }

    @ReactMethod
    fun loadExistingWallet(serveruri: String, chainhint: String, performancelevel: String, minconfirmations: String, promise: Promise) {
        FfiOutcome.settling(promise, "init_from_bytes") {
            BackgroundSync.cancel()
            loadExistingWalletNative(serveruri, chainhint, performancelevel, minconfirmations)
        }
    }

    // Throws on failure; callers own the error channel (a rejected promise
    // here, the worker's catch in BackgroundSyncWorker).
    fun loadExistingWalletNative(serveruri: String, chainhint: String, performancelevel: String, minconfirmations: String): String {
        prepareWallets()
        val id = WalletStore.active(filesDir) ?: throw FileNotFoundException("Error: no wallet is active")
        return loadWalletNative(id, serveruri, chainhint, performancelevel, minconfirmations)
    }

    /** Opens the wallet `id`, and makes it the active one when `activate` asks; a failure leaves the active wallet as it was. */
    internal fun loadWalletNative(id: String, serveruri: String, chainhint: String, performancelevel: String, minconfirmations: String, activate: Boolean = true): String {
        uniffi.zingo.initLogging()

        prepareWallets()
        if (WalletStore.list(filesDir).none { it.id == id }) throw FileNotFoundException("Error: no wallet $id")
        closeWalletFile()
        val walletBytes = readWalletBytes(WalletStore.dir(filesDir, id), WalletStore.WALLET)
        Log.i("MAIN", "file size: ${walletBytes.size} bytes")

        val resp = uniffi.zingo.initFromBytes(walletBytes = walletBytes, connection = connection(serveruri, chainhint, performancelevel, minconfirmations))
        PlainWalletFile.locked {
            openWalletId = id
            if (activate && WalletStore.active(filesDir) != id) WalletStore.setActive(filesDir, id)
        }
        return resp
    }

    @ReactMethod
    fun loadWalletProcess(id: String, serveruri: String, chainhint: String, performancelevel: String, minconfirmations: String, promise: Promise) {
        FfiOutcome.settling(promise, "init_from_bytes") {
            BackgroundSync.cancel()
            loadWalletNative(id, serveruri, chainhint, performancelevel, minconfirmations)
        }
    }

    /** The wallets on disk with their metas, and the active one. */
    @ReactMethod
    fun walletsInfo(promise: Promise) {
        FfiOutcome.of("wallets") {
            prepareWallets()
            WalletStore.info(filesDir).toString()
        }.settle(promise)
    }

    /** Sets the patch's fields on a wallet's meta, a null field removed, and resolves the meta written. */
    @ReactMethod
    fun updateWalletMetaProcess(id: String, patch: String, promise: Promise) {
        FfiOutcome.of("update_wallet_meta") {
            PlainWalletFile.locked {
                val fields = JSONObject(patch)
                val pending = pendingMeta
                if (openWalletId == id && pending != null) {
                    WalletStore.patchMeta(pending, fields).also { pendingMeta = it }.toString()
                } else {
                    val wallet = WalletStore.list(filesDir).firstOrNull { it.id == id }
                        ?: throw FileNotFoundException("Error: no wallet $id")
                    WalletStore.patchMeta(wallet.meta, fields).also { WalletStore.writeMeta(filesDir, id, it) }.toString()
                }
            }
        }.settle(promise)
    }

    /** Deletes the wallet `id`, closing it first when it is the open one. */
    @ReactMethod
    fun deleteWalletProcess(id: String, promise: Promise) {
        FfiOutcome.of("delete_wallet") {
            PlainWalletFile.locked {
                if (openWalletId == id) closeWalletFile()
                WalletStore.delete(filesDir, id)
            }
        }.settle(promise)
    }

    /** The free bytes of the wallets' storage and the size of the largest wallet, for the free-space check. */
    @ReactMethod
    fun diskSpaceInfo(promise: Promise) {
        FfiOutcome.of("disk_space") {
            JSONObject()
                .put("free", filesDir.usableSpace)
                .put("largest", WalletStore.largestWallet(filesDir))
                .toString()
        }.settle(promise)
    }

    // saveOpenWallet still contains its own failures
    // as a resolved false (the init flows depend on a save failure not
    // failing the whole init), so this shell resolves that boolean
    // verbatim; only an escaping exception rejects, a full storage as
    // DiskFull. No outcome is ever
    // re-encoded as prose in the success channel (zingo-mobile#1151).
    @ReactMethod
    fun doSave(promise: Promise) {
        FfiOutcome.settling(promise, "save_wallet_bytes") {
            uniffi.zingo.initLogging()
            saveOpenWallet()
        }
    }

    @ReactMethod
    fun getLatestBlockServerInfo(serveruri: String, promise: Promise) {
        FfiOutcome.settling(promise, "get_latest_block_server") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getLatestBlockServer(serveruri = serveruri)
        }
    }

    @ReactMethod
    fun probeServerInfo(serveruri: String, promise: Promise) {
        FfiOutcome.settling(promise, "probe_server") {
            uniffi.zingo.initLogging()
            uniffi.zingo.probeServer(serverUri = serveruri)
        }
    }

    @ReactMethod
    fun getLatestBlockWalletInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_latest_block_wallet") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getLatestBlockWallet()
        }
    }

    @ReactMethod
    fun getDonationAddress(promise: Promise) {
        FfiOutcome.settling(promise, "get_developer_donation_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getDeveloperDonationAddress()
        }
    }

    @ReactMethod
    fun getZenniesDonationAddress(promise: Promise) {
        FfiOutcome.settling(promise, "get_zennies_for_zingo_donation_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getZenniesForZingoDonationAddress()
        }
    }

    @ReactMethod
    fun getValueTransfersList(promise: Promise) {
        FfiOutcome.settling(promise, "get_value_transfers") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getValueTransfers()
        }
    }

    @ReactMethod
    fun pollSyncInfo(promise: Promise) {
        FfiOutcome.settling(promise, "poll_sync") {
            uniffi.zingo.initLogging()
            uniffi.zingo.pollSync()
        }
    }

    @ReactMethod
    fun runSyncProcess(promise: Promise) {
        FfiOutcome.settling(promise, "run_sync") {
            uniffi.zingo.initLogging()

            // Persistence is owned by JS (SyncCoordinator → doSave when
            // getWalletSaveRequired returns true). Auto-saving here was
            // racing against that doSave on the same wallet.dat — two
            // Dispatchers.IO threads writing in parallel produced the
            // EncryptedFile "output file already exists" crashes in the
            // logs. Single source of truth for save decisions = JS.
            uniffi.zingo.runSync()
        }
    }

    @ReactMethod
    fun pauseSyncProcess(promise: Promise) {
        FfiOutcome.settling(promise, "pause_sync") {
            uniffi.zingo.initLogging()
            uniffi.zingo.pauseSync()
        }
    }

    @ReactMethod
    fun stopSyncProcess(promise: Promise) {
        FfiOutcome.settling(promise, "stop_sync") {
            uniffi.zingo.initLogging()
            uniffi.zingo.stopSync()
        }
    }

    @ReactMethod
    fun syncCaughtUpInfo(promise: Promise) {
        FfiOutcome.settling(promise, "sync_caught_up") {
            uniffi.zingo.initLogging()
            uniffi.zingo.syncCaughtUp()
        }
    }

    @ReactMethod
    fun statusSyncInfo(promise: Promise) {
        FfiOutcome.settling(promise, "status_sync") {
            uniffi.zingo.initLogging()
            uniffi.zingo.statusSync()
        }
    }

    @ReactMethod
    fun runRescanProcess(promise: Promise) {
        FfiOutcome.settling(promise, "run_rescan") {
            uniffi.zingo.initLogging()
            uniffi.zingo.runRescan()
        }
    }

    @ReactMethod
    fun infoServerInfo(promise: Promise) {
        FfiOutcome.settling(promise, "info_server") {
            uniffi.zingo.initLogging()
            uniffi.zingo.infoServer()
        }
    }

    @ReactMethod
    fun getSeedInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_seed") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getSeed()
        }
    }

    @ReactMethod
    fun getUfvkInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_ufvk") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getUfvk()
        }
    }

    @ReactMethod
    fun changeServerProcess(serveruri: String, promise: Promise) {
        FfiOutcome.settling(promise, "change_server") {
            uniffi.zingo.initLogging()
            uniffi.zingo.changeServer(choice = indexerChoice(serveruri))
        }
    }

    @ReactMethod
    fun walletKindInfo(promise: Promise) {
        FfiOutcome.settling(promise, "wallet_kind") {
            uniffi.zingo.initLogging()
            uniffi.zingo.walletKind()
        }
    }

    @ReactMethod
    fun parseAddressInfo(address: String, promise: Promise) {
        FfiOutcome.settling(promise, "parse_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.parseAddress(address = address)
        }
    }

    @ReactMethod
    fun parseUfvkInfo(ufvk: String, promise: Promise) {
        FfiOutcome.settling(promise, "parse_ufvk") {
            uniffi.zingo.initLogging()
            uniffi.zingo.parseUfvk(ufvk = ufvk)
        }
    }

    @ReactMethod
    fun getVersionInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_version") {
            uniffi.zingo.initLogging()
            "${uniffi.zingo.getVersion()}-${applicationContext.getString(R.string.zm_descriptor)}"
        }
    }

    @ReactMethod
    fun getMessagesInfo(address: String, promise: Promise) {
        FfiOutcome.settling(promise, "get_messages") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getMessages(address = address)
        }
    }

    @ReactMethod
    fun getBalanceInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_balance") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getBalance()
        }
    }

    @ReactMethod
    fun getTotalMemobytesToAddressInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_total_memobytes_to_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getTotalMemobytesToAddress()
        }
    }

    @ReactMethod
    fun getTotalValueToAddressInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_total_value_to_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getTotalValueToAddress()
        }
    }

    @ReactMethod
    fun getTotalSpendsToAddressInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_total_spends_to_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getTotalSpendsToAddress()
        }
    }

    @ReactMethod
    fun zecPriceInfo(promise: Promise) {
        FfiOutcome.settling(promise, "zec_price") {
            uniffi.zingo.initLogging()
            uniffi.zingo.zecPrice()
        }
    }

    @ReactMethod
    fun removeTransactionProcess(txid: String, promise: Promise) {
        FfiOutcome.settling(promise, "remove_transaction") {
            uniffi.zingo.initLogging()
            uniffi.zingo.removeTransaction(txid = txid)
        }
    }

    /** Resolves the wallet's indexer link and Nym client state as JSON, or "null" while offline. */
    @ReactMethod
    fun networkStatusInfo(promise: Promise) {
        FfiOutcome.settling(promise, "network_status") {
            uniffi.zingo.initLogging()
            NetworkStatusJson.of(uniffi.zingo.networkStatus())
        }
    }

    /** Tells the wallet that the device's network changed. */
    @ReactMethod
    fun osReportedChange(promise: Promise) {
        FfiOutcome.settling(promise, "os_reported_change") {
            uniffi.zingo.initLogging()
            uniffi.zingo.osReportedChange()
            null
        }
    }

    /** Resolves a GET of `url` over Nym as JSON with the status and the base64 body. */
    @ReactMethod
    fun nymHttpGet(url: String, timeoutMs: String, maxBody: String, promise: Promise) {
        FfiOutcome.settling(promise, "nym_http_get") {
            uniffi.zingo.initLogging()
            NymResponseJson.of(uniffi.zingo.nymHttpGet(url = url, limits = httpLimits(timeoutMs, maxBody)))
        }
    }

    /** Resolves a POST of the UTF-8 `body` to `url` over Nym, answered like nymHttpGet. */
    @ReactMethod
    fun nymHttpPost(url: String, body: String, contentType: String, timeoutMs: String, maxBody: String, promise: Promise) {
        FfiOutcome.settling(promise, "nym_http_post") {
            uniffi.zingo.initLogging()
            NymResponseJson.of(
                uniffi.zingo.nymHttpPost(
                    url = url,
                    body = body.toByteArray(Charsets.UTF_8),
                    contentType = contentType,
                    limits = httpLimits(timeoutMs, maxBody),
                ),
            )
        }
    }

    /** Resolves one unary lightwallet call to `serverUri` over Nym as proto3 JSON. */
    @ReactMethod
    fun nymGrpcCall(serverUri: String, method: String, requestJson: String, timeoutMs: String, promise: Promise) {
        FfiOutcome.settling(promise, "nym_grpc_call") {
            uniffi.zingo.initLogging()
            uniffi.zingo.nymGrpcCall(
                serverUri = serverUri,
                method = method,
                requestJson = requestJson,
                timeoutMs = FfiArgs.requiredU64(timeoutMs, "timeoutMs"),
            )
        }
    }

    private fun httpLimits(timeoutMs: String, maxBody: String): uniffi.zingo.HttpLimits =
        uniffi.zingo.HttpLimits(
            timeoutMs = FfiArgs.requiredU64(timeoutMs, "timeoutMs"),
            maxBody = FfiArgs.requiredU64(maxBody, "maxBody"),
        )

    @ReactMethod
    fun getSpendableBalanceWithAddressInfo(address: String, promise: Promise) {
        FfiOutcome.settling(promise, "get_spendable_balance_with_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getSpendableBalanceWithAddress(address = address)
        }
    }

    @ReactMethod
    fun getSpendableBalanceTotalInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_spendable_balance_total") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getSpendableBalanceTotal()
        }
    }

    @ReactMethod
    fun getOptionWalletInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_option_wallet") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getOptionWallet()
        }
    }

    @ReactMethod
    fun setOptionWalletProcess(promise: Promise) {
        FfiOutcome.settling(promise, "set_option_wallet") {
            uniffi.zingo.initLogging()
            uniffi.zingo.setOptionWallet()
        }
    }

    @ReactMethod
    fun getUnifiedAddressesInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_unified_addresses") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getUnifiedAddresses()
        }
    }

    @ReactMethod
    fun getTransparentAddressesInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_transparent_addresses") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getTransparentAddresses()
        }
    }

    @ReactMethod
    fun createNewUnifiedAddressProcess(receivers: String, promise: Promise) {
        FfiOutcome.settling(promise, "create_new_unified_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.createNewUnifiedAddress(receivers = receivers)
        }
    }

    @ReactMethod
    fun createNewTransparentAddressProcess(promise: Promise) {
        FfiOutcome.settling(promise, "create_new_transparent_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.createNewTransparentAddress()
        }
    }

    @ReactMethod
    fun checkMyAddressInfo(address: String, promise: Promise) {
        FfiOutcome.settling(promise, "check_my_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.checkMyAddress(address = address)
        }
    }

    @ReactMethod
    fun getWalletSaveRequiredInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_wallet_save_required") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getWalletSaveRequired()
        }
    }

    @ReactMethod
    fun setConfigWalletToProdProcess(performancelevel: String, minconfirmations: String, promise: Promise) {
        FfiOutcome.settling(promise, "set_config_wallet_to_prod") {
            uniffi.zingo.initLogging()
            uniffi.zingo.setConfigWalletToProd(settings = syncSettings(performancelevel, minconfirmations))
        }
    }
    
    @ReactMethod
    fun getConfigWalletPerformanceInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_config_wallet_performance") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getConfigWalletPerformance()
        }
    }

    @ReactMethod
    fun getWalletVersionInfo(promise: Promise) {
        FfiOutcome.settling(promise, "get_wallet_version") {
            uniffi.zingo.initLogging()
            uniffi.zingo.getWalletVersion()
        }
    }

    @ReactMethod
    fun sendProcess(send_json: String, promise: Promise) {
        FfiOutcome.settling(promise, "send") {
            uniffi.zingo.initLogging()
            uniffi.zingo.send(sendJson = send_json)
        }
    }

    @ReactMethod
    fun sendAllProcess(address: String, memo: String, promise: Promise) {
        FfiOutcome.settling(promise, "send_all_shielded_funds") {
            uniffi.zingo.initLogging()
            uniffi.zingo.sendAllShieldedFunds(address = address, memo = memo)
        }
    }

    @ReactMethod
    fun shieldProcess(promise: Promise) {
        FfiOutcome.settling(promise, "shield") {
            uniffi.zingo.initLogging()
            uniffi.zingo.shield()
        }
    }

    @ReactMethod
    fun confirmProcess(promise: Promise) {
        FfiOutcome.settling(promise, "confirm") {
            uniffi.zingo.initLogging()
            uniffi.zingo.confirm()
        }
    }

    /** `sendProcess`'s answer without storing a proposal or pausing sync: a fee read. */
    @ReactMethod
    fun previewSendProcess(send_json: String, promise: Promise) {
        FfiOutcome.settling(promise, "preview_send") {
            uniffi.zingo.initLogging()
            uniffi.zingo.previewSend(sendJson = send_json)
        }
    }

    /** `sendAllProcess`'s answer without storing a proposal or pausing sync. */
    @ReactMethod
    fun previewSendAllProcess(address: String, memo: String, promise: Promise) {
        FfiOutcome.settling(promise, "preview_send_all_shielded_funds") {
            uniffi.zingo.initLogging()
            uniffi.zingo.previewSendAllShieldedFunds(address = address, memo = memo)
        }
    }

    /** `shieldProcess`'s answer without storing a proposal or pausing sync. */
    @ReactMethod
    fun previewShieldProcess(promise: Promise) {
        FfiOutcome.settling(promise, "preview_shield") {
            uniffi.zingo.initLogging()
            uniffi.zingo.previewShield()
        }
    }

    /** Drops the stored proposal without sending it, and lets sync resume. */
    @ReactMethod
    fun declineProcess(promise: Promise) {
        FfiOutcome.settling(promise, "decline") {
            uniffi.zingo.initLogging()
            uniffi.zingo.decline()
        }
    }

    @ReactMethod
    fun sendSwapDepositProcess(vaultAddress: String, amount: String, memoHex: String, promise: Promise) {
        FfiOutcome.settling(promise, "send_swap_deposit") {
            uniffi.zingo.initLogging()
            uniffi.zingo.sendSwapDeposit(
                vaultAddress = vaultAddress,
                amount = FfiArgs.requiredU64(amount, "amount"),
                memoHex = memoHex,
            )
        }
    }

    @ReactMethod
    fun reserveRefundAddressProcess(promise: Promise) {
        FfiOutcome.settling(promise, "reserve_refund_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.reserveRefundAddress()
        }
    }

    @ReactMethod
    fun deriveRefundAddressProcess(promise: Promise) {
        FfiOutcome.settling(promise, "derive_refund_address") {
            uniffi.zingo.initLogging()
            uniffi.zingo.deriveRefundAddress()
        }
    }

    @ReactMethod
    fun planOrchardDrainProcess(promise: Promise) {
        FfiOutcome.settling(promise, "plan_orchard_drain") {
            uniffi.zingo.initLogging()
            uniffi.zingo.planOrchardDrain()
        }
    }

    @ReactMethod
    fun drainOrchardProcess(promise: Promise) {
        FfiOutcome.settling(promise, "drain_orchard_to_ironwood") {
            uniffi.zingo.initLogging()
            uniffi.zingo.drainOrchardToIronwood()
        }
    }

    // Polled concurrently while drainOrchardProcess runs. settling launches on
    // Dispatchers.IO (a thread pool), so it does not queue behind the in-flight
    // drain; the native drainStatus() reads a side channel, never the
    // lightclient lock the drain holds, so the poll returns immediately.
    @ReactMethod
    fun drainStatusProcess(promise: Promise) {
        FfiOutcome.settling(promise, "drain_status") {
            uniffi.zingo.drainStatus()
        }
    }

    // An old private migration (ZIP 318), left by builds that offered it:
    // launch reads it, records what confirmed and cancels the rest.
    @ReactMethod
    fun migrationStatusProcess(promise: Promise) {
        FfiOutcome.settling(promise, "migration_status") {
            uniffi.zingo.migrationStatus()
        }
    }

    @ReactMethod
    fun reconcileMigrationProcess(promise: Promise) {
        FfiOutcome.settling(promise, "reconcile_migration") {
            uniffi.zingo.initLogging()
            uniffi.zingo.reconcileMigration()
        }
    }

    @ReactMethod
    fun cancelIronwoodMigrationProcess(promise: Promise) {
        FfiOutcome.settling(promise, "cancel_ironwood_migration") {
            uniffi.zingo.initLogging()
            uniffi.zingo.cancelIronwoodMigration()
        }
    }

}

internal fun indexerChoice(serveruri: String): uniffi.zingo.IndexerChoice =
    if (serveruri.isEmpty()) uniffi.zingo.IndexerChoice.Offline else uniffi.zingo.IndexerChoice.Named(uri = serveruri)
