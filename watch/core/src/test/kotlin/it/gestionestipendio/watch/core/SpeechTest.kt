package it.gestionestipendio.watch.core

import kotlin.test.Test
import kotlin.test.assertEquals

class SpeechTest {
    private fun check(text: String, descrizione: String, importo: Double?) =
        assertEquals(SpokenExpense(descrizione, importo), parseSpokenExpense(text), text)

    @Test
    fun `riconosce importo e descrizione`() {
        check("caffè 1 euro e 20", "Caffè", 1.2)
        check("caffè 1,20 €", "Caffè", 1.2)
        check("Benzina 35 euro", "Benzina", 35.0)
        check("12 euro benzina", "Benzina", 12.0)
        check("spesa 24,50", "Spesa", 24.5)
        check("bar 1 euro e 5 centesimi", "Bar", 1.05)
        check("gomme 80 centesimi", "Gomme", 0.8)
        check("ho speso 15 euro per il cinema", "Il cinema", 15.0)
        check("affitto 1.250 euro", "Affitto", 1250.0)
        check("€ 7,90 pizza", "Pizza", 7.9)
        check("supermercato €24,50", "Supermercato", 24.5)
    }

    @Test
    fun `nel dubbio lascia scrivere l'importo`() {
        check("pizza", "Pizza", null)
        check("treno 9 e 30", "Treno 9 e 30", null)
        check("Bar 2000", "Bar", 2000.0)
        check("Q8 40 euro", "Q8", 40.0)
        check("Q8", "Q8", null)
        check("", "", null)
    }
}
