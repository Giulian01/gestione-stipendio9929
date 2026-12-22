package it.gestionestipendio.watch.core

import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

/** Come MAX_HISTORY in useGoogleDriveSync.ts. */
private const val MAX_HISTORY = 500
private const val SUPPORTED_SCHEMA = 1.0

/** Il file su Drive non ha la forma attesa: non va né usato né riscritto. */
class InvalidSyncFile : Exception("Il file su Google Drive non ha un formato valido.")

/** Il file è di una versione più recente della PWA: scriverlo potrebbe rovinarlo. */
class UnsupportedSyncFile : Exception("Aggiorna l'app dell'orologio.")

/** Spesa registrata sull'orologio, conservata finché non è al sicuro su Drive. */
data class PendingExpense(
    val monthKey: String,
    val expense: JsonObject,
    /** Versione del file in cui è stata caricata l'ultima volta. */
    val uploadedRevision: String? = null,
) {
    val id: String get() = expense.text("id").orEmpty()

    fun toJson(): JsonObject = buildJsonObject {
        put("monthKey", monthKey)
        put("expense", expense)
        uploadedRevision?.let { put("uploadedRevision", it) }
    }

    companion object {
        fun fromJson(json: JsonObject) = PendingExpense(
            json.text("monthKey")!!, json.obj("expense")!!, json.text("uploadedRevision"),
        )
    }
}

data class SyncPlan(
    /** Dati da mostrare: quelli su Drive più le spese in attesa. */
    val payload: JsonObject,
    /** Da caricare su Drive, o null se non c'è nulla di nuovo. */
    val upload: JsonObject?,
    /** Spese in attesa dopo il caricamento, se `upload` c'è ed è riuscito. */
    val pending: List<PendingExpense>,
)

fun parsePayload(text: String): JsonObject {
    val payload = runCatching { Json.parseToJsonElement(text).jsonObject }.getOrNull() ?: throw InvalidSyncFile()
    val state = payload.obj("state") ?: throw InvalidSyncFile()
    if (state.obj("months") == null || state.obj("settings") == null) throw InvalidSyncFile()
    if (payload.number("schemaVersion") > SUPPORTED_SCHEMA) throw UnsupportedSyncFile()
    return payload
}

fun stateOf(payload: JsonObject): JsonObject = payload.obj("state") ?: throw InvalidSyncFile()

private fun revisionOf(payload: JsonObject): String =
    payload.text("revision") ?: "legacy:${payload.text("updatedAt")}"

private fun historyOf(payload: JsonObject): List<String> =
    (payload["history"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }

private fun monthHas(state: JsonObject, item: PendingExpense): Boolean =
    state.obj("months")!!.keys.any { key ->
        state.obj("months")!!.obj(key)?.objects("uscite").orEmpty().any { it.text("id") == item.id }
    }

/** Aggiunge la spesa toccando solo il suo mese; il resto del JSON resta identico. */
fun addExpense(state: JsonObject, item: PendingExpense): JsonObject {
    if (monthHas(state, item)) return state
    val months = state.obj("months")!!
    val (year, month) = item.monthKey.split("-").map { it.toInt() }
    // Il mese nuovo resta "da aprire": le ricorrenti le aggiunge la PWA, con le sue regole
    val current = months.obj(item.monthKey) ?: buildJsonObject {
        put("monthKey", item.monthKey)
        put("year", year)
        put("month", month)
        put("bustaPaga", 0)
        put("paghetta", 0)
        put("altreEntrate", JsonArray(emptyList()))
        put("uscite", JsonArray(emptyList()))
        put("ricorrentiGenerati", false)
    }
    val uscite = JsonArray((current["uscite"] as? JsonArray).orEmpty() + item.expense)
    val nextMonth = JsonObject(current + ("uscite" to uscite))
    return JsonObject(state + ("months" to JsonObject(months + (item.monthKey to nextMonth))))
}

/**
 * Decide cosa fare con le spese in attesa rispetto al file appena scaricato.
 *
 * Drive non permette di scrivere "solo se nessuno ha cambiato il file": se il telefono carica nello
 * stesso istante, la nostra versione può sparire. Per questo una spesa caricata si dimentica solo
 * quando la versione che la conteneva compare nella storia di una versione successiva. Se la
 * storia la contiene ma la spesa no, l'ha eliminata Giulian dal telefono e non va rimessa.
 */
fun planSync(remote: JsonObject, pending: List<PendingExpense>, revision: String, now: Instant): SyncPlan {
    val remoteRevision = revisionOf(remote)
    val history = historyOf(remote)
    val waiting = pending.filter { it.uploadedRevision == null || it.uploadedRevision !in history }
    val remoteState = stateOf(remote)
    val toAdd = waiting.filter { it.uploadedRevision != remoteRevision && !monthHas(remoteState, it) }
    if (toAdd.isEmpty()) {
        // Già presente ma senza una versione nota: vale quella attuale, che la contiene
        val known = waiting.map { if (it.uploadedRevision == remoteRevision) it else it.copy(uploadedRevision = remoteRevision) }
        return SyncPlan(remote, null, known)
    }
    val nextState = toAdd.fold(remoteState, ::addExpense)
    val upload = JsonObject(
        remote + mapOf(
            "updatedAt" to JsonPrimitive(jsTimestamp(now)),
            "state" to nextState,
            "revision" to JsonPrimitive(revision),
            "history" to buildJsonArray {
                (listOf(remoteRevision) + history).take(MAX_HISTORY).forEach { add(JsonPrimitive(it)) }
            },
        ),
    )
    return SyncPlan(upload, upload, waiting.map { it.copy(uploadedRevision = revision) })
}

/** Dati salvati sull'orologio più le spese in attesa che ancora non contengono. */
fun withPending(payload: JsonObject, pending: List<PendingExpense>): JsonObject =
    pending.fold(stateOf(payload), ::addExpense)

/** Spese che esistono solo sull'orologio. */
fun notUploaded(payload: JsonObject, pending: List<PendingExpense>): Int =
    pending.count { !monthHas(stateOf(payload), it) }

/** Come `toISOString()` in JavaScript: sempre tre cifre di millisecondi. */
fun jsTimestamp(now: Instant): String =
    DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC).format(now)

fun newRevision(nowMillis: Long, suffix: String): String = "${nowMillis.toString(36)}-$suffix"

data class NewExpense(
    val descrizione: String,
    val importo: Double,
    val tipologia: String = "ORDINARIA",
    val catManuale: String? = null,
)

/** Come QuickAddModal: data di oggi, mese in corso, categoria riconosciuta dalle parole chiave. */
fun createExpense(
    input: NewExpense,
    today: java.time.LocalDate,
    rules: List<Rule>,
    nowMillis: Long,
    suffix: String,
): PendingExpense {
    val monthKey = monthKeyOf(today)
    val descrizione = normalizeTypo(input.descrizione)
    val category = input.catManuale?.takeIf { it.isNotEmpty() } ?: matchCategory(descrizione, rules)
    return PendingExpense(
        monthKey,
        buildJsonObject {
            put("data", today.toString())
            put("descrizione", descrizione)
            put("importo", numberLiteral(input.importo))
            put("tipologia", input.tipologia)
            put("catManuale", input.catManuale?.takeIf { it.isNotEmpty() }?.let(::JsonPrimitive) ?: JsonNull)
            put("isInvestimento", category == "Investimenti")
            put("id", "exp-$monthKey-$nowMillis-$suffix")
        },
    )
}

/** 12.0 diventa 12, come farebbe JSON.stringify. */
private fun numberLiteral(value: Double): JsonPrimitive =
    if (value % 1.0 == 0.0 && kotlin.math.abs(value) < 1e15) JsonPrimitive(value.toLong()) else JsonPrimitive(value)
