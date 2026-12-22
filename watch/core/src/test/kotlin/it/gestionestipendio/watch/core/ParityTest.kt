package it.gestionestipendio.watch.core

import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject

/** parity.json è prodotto dal codice della PWA (src/utils/watchParity.test.ts). */
class ParityTest {
    private val cases = Json.parseToJsonElement(javaClass.getResource("/parity.json")!!.readText())
        .jsonArray.map { it.jsonObject }

    private fun eachCase(check: (JsonObject, FinanceState, LocalDate) -> Unit) {
        assertTrue(cases.size >= 50)
        for (case in cases) check(case.obj("expected")!!, parseState(case.obj("state")!!), LocalDate.parse(case.text("today")))
    }

    @Test
    fun `saldi, uscite e categorie coincidono al centesimo di centesimo`() = eachCase { expected, state, _ ->
        val timeline = computeTimeline(state)
        val months = expected.objects("months")
        assertEquals(months.map { it.text("monthKey") }, timeline.map { it.monthKey })
        for ((e, m) in months.zip(timeline)) {
            assertEquals(e.number("usciteNette"), m.usciteNette, 1e-9)
            assertEquals(e.number("bustaNelSaldo"), m.bustaNelSaldo, 1e-9)
            assertEquals(e.number("saldoFinale"), m.saldoFinale, 1e-9)
            val byCategory = e.obj("byCategory")!!
            assertEquals(byCategory.keys, m.byCategory.keys)
            for (key in byCategory.keys) assertEquals(byCategory.number(key), m.byCategory.getValue(key), 1e-9)
        }
        assertEquals(expected.number("saldoHome"), homeBalance(state, timeline), 1e-9)
    }

    @Test
    fun `quanto si puo spendere al giorno coincide`() = eachCase { expected, state, today ->
        val e = expected.obj("budget")
        val salary = state.stipendioAtteso
        assertEquals(e == null, salary == null)
        if (e == null || salary == null) return@eachCase
        val b = computeDailyBudget(state, computeTimeline(state), salary, today)
        assertEquals(e.number("saldo"), b.saldo, 1e-9)
        assertEquals(e.number("debiti"), b.debiti, 1e-9)
        assertEquals(e.number("risparmi"), b.risparmi, 1e-9)
        assertEquals(e.number("ricorrentiMancanti"), b.ricorrentiMancanti, 1e-9)
        assertEquals(e.number("bustaNonArrivata"), b.bustaNonArrivata, 1e-9)
        assertEquals(e.number("disponibile"), b.disponibile, 1e-9)
        assertEquals(e.number("daysLeft").toInt(), b.daysLeft)
        assertEquals(e.number("daysLate").toInt(), b.daysLate)
        assertEquals(e.present("alGiorno") == null, b.alGiorno == null)
        assertEquals(e.number("alGiorno"), b.alGiorno ?: 0.0, 1e-9)
    }

    @Test
    fun `le spese frequenti coincidono`() = eachCase { expected, state, today ->
        val e = expected.objects("frequenti").map {
            FrequentExpense(
                it.text("descrizione")!!,
                it.present("importo")?.let { _ -> it.number("importo") },
                it.text("tipologia")!!,
                it.text("catManuale"),
            )
        }
        assertEquals(e, frequentExpenses(state, monthKeyOf(today)))
    }
}
