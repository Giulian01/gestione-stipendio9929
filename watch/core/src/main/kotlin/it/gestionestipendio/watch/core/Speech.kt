package it.gestionestipendio.watch.core

/** Una spesa dettata: "caffè 1 euro e 20", "spesa 24,50", "12 euro benzina". */
data class SpokenExpense(val descrizione: String, val importo: Double?)

private const val EURO = "(?:€|euro)"
private val EURO_AND_CENTS =
    Regex("(?<![\\d.,])(\\d{1,6})\\s*$EURO\\s*(?:e\\s*)?(\\d{1,2})(?!\\d)(?:\\s*(?:centesimi|cent)(?!\\p{L}))?", RegexOption.IGNORE_CASE)
private val ONLY_CENTS = Regex("(?<![\\d.,])(\\d{1,2})\\s*(?:centesimi|cent)(?!\\p{L})", RegexOption.IGNORE_CASE)
private const val AMOUNT = "\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{1,6}(?:[.,:]\\d{1,2})?"
private val WITH_EURO = Regex("(?:$EURO\\s*)(?<![\\d.,])($AMOUNT)(?![\\d.,:]*\\d)|(?<![\\d.,])($AMOUNT)\\s*$EURO(?!\\p{L})", RegexOption.IGNORE_CASE)
private val PLAIN = Regex("(?<![\\p{L}\\d.,])($AMOUNT)(?![\\p{L}\\d]|[.,:]\\d)")
private val EDGE_WORDS = Regex("^(?:(?:ho\\s+)?(?:speso|pagato)|di|da|per|a|e|in|al|alla|dal|dalla)\\s+|\\s+(?:di|da|per|a|e|in)$", RegexOption.IGNORE_CASE)

private fun toAmount(text: String): Double {
    val thousands = Regex("\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?").matches(text)
    return (if (thousands) text.replace(".", "") else text).replace(',', '.').replace(':', '.').toDouble()
}

fun parseSpokenExpense(text: String): SpokenExpense {
    val spoken = normalizeTypo(text)
    var amount: Double? = null
    var range: IntRange? = null

    val split = EURO_AND_CENTS.find(spoken)
    val euro = WITH_EURO.find(spoken)
    val cents = ONLY_CENTS.find(spoken)
    val plain = PLAIN.findAll(spoken).toList()
    if (split != null) {
        // "1 euro e 5" detto a voce sono cinque centesimi, come "1 euro e 05"
        amount = (split.groupValues[1].toLong() * 100 + split.groupValues[2].toLong()) / 100.0
        range = split.range
    } else if (euro != null) {
        amount = toAmount(euro.groupValues[1].ifEmpty { euro.groupValues[2] })
        range = euro.range
    } else if (cents != null) {
        amount = cents.groupValues[1].toLong() / 100.0
        range = cents.range
    } else if (plain.size == 1) {
        // Con più numeri e nessun "euro" non si sa quale sia l'importo: va scritto a mano
        amount = toAmount(plain[0].groupValues[1])
        range = plain[0].range
    }

    var description = if (range == null) spoken else normalizeTypo(spoken.removeRange(range))
    while (true) {
        val shorter = description.replace(EDGE_WORDS, "")
        if (shorter == description) break
        description = shorter
    }
    return SpokenExpense(
        description.replaceFirstChar { it.uppercase() },
        amount?.takeIf { it > 0 },
    )
}
