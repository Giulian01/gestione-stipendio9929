package it.gestionestipendio.watch.core

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull

/**
 * Letture dallo stato della PWA (src/types/finance.ts). Il JSON originale non viene mai ricostruito
 * da questi oggetti: i campi che l'orologio non conosce andrebbero persi.
 */
data class Movement(
    val id: String,
    val data: String?,
    val descrizione: String,
    val importo: Double,
    val tipologia: String,
    val catManuale: String?,
    val isInvestimento: Boolean,
    val recurringId: String?,
)

data class Month(
    val monthKey: String,
    val bustaPaga: Double,
    val paghetta: Double,
    val altreEntrate: List<Movement>,
    val uscite: List<Movement>,
)

data class Rule(val keyword: String, val categoria: String)

data class Recurring(
    val id: String,
    val descrizione: String,
    val importo: Double,
    val giornoTipico: Double,
    val attiva: Boolean,
    val frequenza: String?,
    val meseInizio: String?,
    val meseFine: String?,
)

data class Debt(val importo: Double, val stato: String, val pagamenti: List<Double>)

data class Restart(
    val data: String,
    val saldo: Double,
    val movimentiCompresi: Set<String>,
    val bustaCompresa: Double,
    val paghettaCompresa: Double,
    val bustaInArrivo: String?,
) {
    val monthKey get() = data.take(7)
}

data class ExpectedSalary(val data: String, val monthKey: String)

data class FinanceState(
    val saldoIniziale: Double,
    val mostraLiquiditaNetta: Boolean,
    val stipendioAtteso: ExpectedSalary?,
    val ripartenza: Restart?,
    val categorie: List<String>,
    val rules: List<Rule>,
    val months: Map<String, Month>,
    val recurring: List<Recurring>,
    val debts: List<Debt>,
    /** Versamenti di ogni obiettivo. */
    val goals: List<List<Double>>,
)

internal fun JsonObject.present(key: String): JsonElement? = this[key]?.takeIf { it !is JsonNull }
internal fun JsonObject.obj(key: String): JsonObject? = present(key) as? JsonObject
internal fun JsonObject.text(key: String): String? = (present(key) as? JsonPrimitive)?.contentOrNull
internal fun JsonObject.number(key: String): Double = (present(key) as? JsonPrimitive)?.doubleOrNull ?: 0.0
internal fun JsonObject.flag(key: String): Boolean = (present(key) as? JsonPrimitive)?.booleanOrNull ?: false
internal fun JsonObject.objects(key: String): List<JsonObject> =
    (present(key) as? JsonArray)?.filterIsInstance<JsonObject>().orEmpty()

private fun JsonObject.toMovement() = Movement(
    id = text("id").orEmpty(),
    data = text("data"),
    descrizione = text("descrizione").orEmpty(),
    importo = number("importo"),
    tipologia = text("tipologia").orEmpty(),
    catManuale = text("catManuale"),
    isInvestimento = flag("isInvestimento"),
    recurringId = text("recurringId"),
)

fun parseState(json: JsonObject): FinanceState {
    val settings = json.obj("settings") ?: throw InvalidSyncFile()
    val months = json.obj("months") ?: throw InvalidSyncFile()
    return FinanceState(
        saldoIniziale = settings.number("saldoInizialePrimoMese"),
        mostraLiquiditaNetta = settings.flag("mostraLiquiditaNetta"),
        stipendioAtteso = settings.obj("stipendioAtteso")?.let {
            ExpectedSalary(it.text("data").orEmpty(), it.text("monthKey").orEmpty())
        },
        ripartenza = settings.obj("ripartenza")?.let { r ->
            Restart(
                data = r.text("data").orEmpty(),
                saldo = r.number("saldo"),
                movimentiCompresi = (r.present("movimentiCompresi") as? JsonArray).orEmpty()
                    .mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.toSet(),
                bustaCompresa = r.number("bustaCompresa"),
                paghettaCompresa = r.number("paghettaCompresa"),
                bustaInArrivo = r.text("bustaInArrivo"),
            )
        },
        categorie = json.objects("categories").mapNotNull { it.text("nome") },
        rules = json.objects("keywordRules").map { Rule(it.text("keyword").orEmpty(), it.text("categoria").orEmpty()) },
        months = months.keys.sorted().mapNotNull { key ->
            months.obj(key)?.let { m ->
                key to Month(
                    monthKey = key,
                    bustaPaga = m.number("bustaPaga"),
                    paghetta = m.number("paghetta"),
                    altreEntrate = m.objects("altreEntrate").map { it.toMovement() },
                    uscite = m.objects("uscite").map { it.toMovement() },
                )
            }
        }.toMap(),
        recurring = json.objects("recurring").map {
            Recurring(
                id = it.text("id").orEmpty(),
                descrizione = it.text("descrizione").orEmpty(),
                importo = it.number("importo"),
                giornoTipico = it.number("giornoTipico"),
                attiva = it.flag("attiva"),
                frequenza = it.text("frequenza"),
                meseInizio = it.text("meseInizio"),
                meseFine = it.text("meseFine"),
            )
        },
        debts = json.objects("debts").map { d ->
            Debt(d.number("importo"), d.text("stato").orEmpty(), d.objects("pagamenti").map { it.number("importo") })
        },
        goals = json.objects("goals").map { g -> g.objects("versamenti").map { it.number("importo") } },
    )
}
