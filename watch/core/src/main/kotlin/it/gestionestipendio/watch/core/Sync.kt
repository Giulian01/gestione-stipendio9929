package it.gestionestipendio.watch.core

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject

private const val SUPPORTED_SCHEMA = 1.0

/** Il file su Drive non ha la forma attesa. */
class InvalidSyncFile : Exception("Il file su Google Drive non ha un formato valido.")

/** Il file è di una versione più recente della PWA: le cifre potrebbero essere sbagliate. */
class UnsupportedSyncFile : Exception("Aggiorna l'app dell'orologio.")

fun parsePayload(text: String): JsonObject {
    val payload = runCatching { Json.parseToJsonElement(text).jsonObject }.getOrNull() ?: throw InvalidSyncFile()
    val state = payload.obj("state") ?: throw InvalidSyncFile()
    if (state.obj("months") == null || state.obj("settings") == null) throw InvalidSyncFile()
    if (payload.number("schemaVersion") > SUPPORTED_SCHEMA) throw UnsupportedSyncFile()
    return payload
}

fun stateOf(payload: JsonObject): JsonObject = payload.obj("state") ?: throw InvalidSyncFile()
