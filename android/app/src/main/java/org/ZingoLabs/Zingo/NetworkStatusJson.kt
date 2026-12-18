package org.ZingoLabs.Zingo

import org.json.JSONObject
import uniffi.zingo.NetworkStatus
import uniffi.zingo.NymStatus

/** Writes the wallet's network status as the JSON both bridges resolve to the app. */
object NetworkStatusJson {
    /** The status as JSON, or "null" while the wallet is offline. */
    fun of(status: NetworkStatus?): String = status?.let { json(it).toString() } ?: "null"

    private fun json(status: NetworkStatus): JSONObject =
        JSONObject()
            .put(
                "indexer",
                JSONObject()
                    .put("status", status.indexer.status.name.lowercase())
                    .put("label", status.indexer.label)
                    .put("severity", status.indexer.severity.name.lowercase()),
            )
            .put("nym", status.nym?.let(::nym) ?: JSONObject.NULL)

    private fun nym(nym: NymStatus): JSONObject =
        when (nym) {
            is NymStatus.Starting -> JSONObject().put("state", "starting")
            is NymStatus.Ready -> JSONObject().put("state", "ready")
            is NymStatus.Stalled -> JSONObject().put("state", "stalled")
            is NymStatus.Reconnecting ->
                JSONObject()
                    .put("state", "reconnecting")
                    .put("attempt", nym.attempt.toLong())
                    .put("cause", nym.cause)
            is NymStatus.Stopped -> JSONObject().put("state", "stopped")
        }
}
