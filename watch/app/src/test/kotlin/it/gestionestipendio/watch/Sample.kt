package it.gestionestipendio.watch

import it.gestionestipendio.watch.core.Snapshot
import it.gestionestipendio.watch.core.parseState
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject

val SAMPLE_DAY: LocalDate = LocalDate.of(2030, 12, 21)

/** Dati inventati: non inserire qui dati personali reali. */
fun sampleSnapshot(
    salary: String? = """{"data":"2030-12-24","monthKey":"2031-01"}""",
    start: Int = 100,
    category: String = "Cibo",
    amount: Int = 128,
): Snapshot {
    fun expense(id: Int, day: Int, name: String, amount: Int, category: String) =
        """{"id":"$id","data":"2030-12-$day","descrizione":"$name","importo":$amount,"tipologia":"ORDINARIA","catManuale":"$category"}"""
    val json = """{"settings":{"saldoInizialePrimoMese":$start${salary?.let { ""","stipendioAtteso":$it""" }.orEmpty()}},
        "categories":[{"nome":"$category","colore":"#f97316"},{"nome":"Benzina","colore":"#3b82f6"},{"nome":"Svago","colore":"#ec4899"},{"nome":"Casa","colore":"#10b981"}],
        "keywordRules":[],"months":{"2030-12":{"bustaPaga":1400,"uscite":[
        ${expense(1, 10, "Supermercato", amount, category)},${expense(2, 11, "Distributore", 96, "Benzina")},
        ${expense(3, 12, "Cinema", 38, "Svago")},${expense(4, 20, "Lampada", 80, "Casa")}]}},"recurring":[],"debts":[]}"""
    val syncedAt = SAMPLE_DAY.atTime(10, 30).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
    return Snapshot(parseState(Json.parseToJsonElement(json).jsonObject), syncedAt)
}
