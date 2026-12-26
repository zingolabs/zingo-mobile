package org.ZingoLabs.Zingo

import java.util.Base64
import org.json.JSONObject
import uniffi.zingo.HttpResponse

/** Writes a host's answer over Nym as the JSON both bridges resolve to the app, the body in base64. */
object NymResponseJson {
    fun of(response: HttpResponse): String =
        JSONObject()
            .put("status", response.status.toInt())
            .put("body", Base64.getEncoder().encodeToString(response.body))
            .toString()
}
