package it.gestionestipendio.watch.core

import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject

/** curiosita.json è prodotto dal codice della PWA (src/utils/watchParity.test.ts). */
class CuriositaTest {
    @Test
    fun `la curiosita del giorno e quella della PWA`() {
        val cases = Json.parseToJsonElement(javaClass.getResource("/curiosita.json")!!.readText()).jsonArray
        assertTrue(cases.size >= 200)
        for (case in cases.map { it.jsonObject }) {
            val today = LocalDate.parse(case.text("today"))
            val state = parseState(case.obj("state")!!)
            val expected = case.obj("expected")!!
            val pool = tutteLeCuriosita(state, today)
            assertEquals(expected.number("quante").toInt(), pool.size)
            val e = expected.obj("scelta")
            val c = curiositaDelGiorno(pool, today)
            assertEquals(e?.text("id"), c?.id)
            assertEquals(expected.text("saltandoTre"), curiositaDelGiorno(pool, today, saltate = 3)?.id)
            assertEquals(e?.text("testo"), c?.testo)
            assertEquals(e?.text("icon"), c?.icon)
            assertEquals(e?.text("colore"), c?.colore)
            assertEquals(e?.text("spesa"), c?.let { "${formatEuro(it.importo)} ${it.dove}.".replace('\u00a0', ' ') })
        }
    }
}
