package it.gestionestipendio.watch.core

import java.time.LocalDate
import java.time.YearMonth
import kotlin.math.ceil
import kotlin.math.floor

/*
 * Copia di src/utils/curiosita.ts. CuriositaTest confronta i risultati con quelli del codice
 * TypeScript: la curiosità del widget è quella che la Home della PWA mostra lo stesso giorno.
 */

data class Curiosita(
    val id: String,
    val cosa: String,
    /** Mese e soggetto. */
    val spesa: String,
    val importo: Double,
    /** "in Benzina a novembre" */
    val dove: String,
    /** "Ci compravi due galline." */
    val frase: String,
    /** "E da lì in poi uova gratis." */
    val battuta: String,
    val icon: String,
) {
    val testo get() = "$frase $battuta"

    /** Come coloreCuriosita nella PWA; di un'emoji conta solo la prima metà. */
    val colore get() = COLORI[id.filterNot { it.isLowSurrogate() }.sumOf { it.code } % COLORI.size]
}

private val COLORI = listOf("#ffd43b", "#6ee7b7", "#7dd3fc", "#fdba74", "#fda4af")

private class Cosa(
    val id: String,
    val icon: String,
    val uno: String,
    val tanti: String,
    val prezzo: Double,
    val max: Int,
    val aRate: Boolean = false,
    val battuta: (Int) -> String,
)

private fun durata(giorni: Int) = when {
    giorni < 14 -> "$giorni giorni"
    giorni < 60 -> "${giorni / 7} settimane"
    else -> "${giorni / 30} mesi"
}

private val COSE = listOf(
    Cosa("cavallo", "cavallo", "un cavallo", "cavalli", 2000.0, 5, aRate = true) { "Il fieno è a parte." },
    Cosa("asino", "cavallo", "un asino", "asini", 500.0, 8, aRate = true) { "Va a erba e non paga il parcheggio." },
    Cosa("capretta", "erba", "una capretta tibetana", "caprette tibetane", 50.0, 12) { "Prato rasato compreso nel prezzo." },
    Cosa("gallina", "gallina", "una gallina", "galline", 14.0, 20) { "E da lì in poi uova gratis." },
    Cosa("uova", "uovo", "un uovo", "uova", 0.3, 1500) { "Una al giorno e bastano per ${durata(it)}." },
    Cosa("caffe", "caffe", "un caffè al bar", "caffè al bar", 1.3, 500) {
        if (it < 6) "Zucchero offerto dalla casa." else "Due al giorno e arrivi a ${durata(it / 2)}."
    },
    Cosa("pizza", "pizza", "una pizza con la bibita", "pizze con la bibita", 12.0, 40) {
        if (it < 4) "Una fetta si può anche offrire." else "Una pizzata tra amici, e offri tu."
    },
    Cosa("cinema", "cinema", "un biglietto del cinema", "biglietti del cinema", 9.5, 60) {
        if (it < 6) "Popcorn portati da casa, di nascosto." else "Una fila intera, tutta per te."
    },
    Cosa("pesci", "pesce", "un pesce rosso", "pesci rossi", 4.0, 60) {
        if (it < 6) "Poco rumore, zero passeggiate." else "Serve una vasca più grande."
    },
    Cosa("papere", "papera", "una papera di gomma", "papere di gomma", 2.5, 400) {
        if (it < 10) "Il bagno non sarà più lo stesso." else "Nella vasca non resta posto per te."
    },
    Cosa("basilico", "pianta", "una piantina di basilico", "piantine di basilico", 2.5, 200) {
        if (it < 6) "Pesto per una cena, se sopravvivono." else "Il balcone diventa Genova."
    },
    Cosa("gelato", "gelato", "un cono gelato", "coni gelato", 3.0, 200) {
        if (it < 6) "Panna compresa, se la chiedi bene."
        else "Uno al giorno per ${durata(it)}${if (it >= 60) ", inverno compreso" else ""}."
    },
    Cosa("parmigiano", "formaggio", "una forma intera di parmigiano", "forme intere di parmigiano", 600.0, 4, aRate = true) {
        "Quasi quaranta chili, grattugia esclusa."
    },
    Cosa("pasta", "pasta", "un chilo di pasta", "chili di pasta", 2.0, 400) { "Un piatto al giorno per ${durata(it * 10)}." },
)

private const val MIN_IMPORTO = 8.0
private const val MAX_RATE = 12
private val ESCLUSE = Regex(
    "salut|farmac|medic|dottor|ospedal|dentist|veterinar|funeral|invest|debit|prestit",
    RegexOption.IGNORE_CASE,
)
private val NUMERI = listOf("", "", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci")
private val MESI = listOf(
    "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
    "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
)

private fun inLettere(n: Int) = NUMERI.getOrNull(n) ?: n.toString() // Intl in italiano separa le migliaia solo da 10.000

private fun migliaia(cifre: String) = cifre.reversed().chunked(3).joinToString(".").reversed()

/** Come formatCurrency nella PWA. */
fun formatEuro(value: Double): String {
    val centesimi = java.math.BigDecimal(value.toString()).setScale(2, java.math.RoundingMode.HALF_UP)
    val (intero, decimali) = centesimi.abs().toPlainString().split(".")
    return "${if (centesimi.signum() < 0) "-" else ""}${migliaia(intero)},$decimali\u00a0€"
}

private fun nomeMeseConA(month: YearMonth): String {
    val mese = MESI[month.monthValue - 1]
    return "${if (mese.startsWith("a")) "ad" else "a"} $mese"
}

private fun frase(cosa: Cosa, importo: Double): Pair<String, String>? {
    val n = floor(importo / cosa.prezzo + 1e-9).toInt()
    if (n >= 1) {
        if (n > cosa.max) return null
        return "Ci compravi ${if (n == 1) cosa.uno else "${inLettere(n)} ${cosa.tanti}"}." to cosa.battuta(n)
    }
    val mesi = ceil(cosa.prezzo / importo - 1e-9).toInt()
    if (!cosa.aRate || mesi > MAX_RATE) return null
    val attesa = if (mesi == 2) "Con un altro mese uguale" else "Con altri ${inLettere(mesi - 1)} mesi uguali"
    return "$attesa ci compri ${cosa.uno}." to cosa.battuta(1)
}

private class Gruppo(val nome: String, val preposizione: String) {
    var totale = 0.0
    var volte = 0
}

/** Tutti i paragoni della Home: mese in corso e mese prima. */
fun tutteLeCuriosita(state: FinanceState, today: LocalDate): List<Curiosita> {
    val current = YearMonth.from(today)
    return listOf(current, current.minusMonths(1)).flatMap { month ->
        val gruppi = linkedMapOf<String, Gruppo>()
        fun add(key: String, nome: String, preposizione: String, importo: Double) {
            val gruppo = gruppi.getOrPut(key) { Gruppo(nome, preposizione) }
            gruppo.totale += importo
            gruppo.volte += 1
        }
        for (u in state.months[month.toString()]?.uscite.orEmpty()) {
            val categoria = effectiveCategory(u, state.rules)
            if (u.data != null && u.data > today.toString()) continue
            if (ESCLUSE.containsMatchIn(categoria) || ESCLUSE.containsMatchIn(u.descrizione)) continue
            if (u.isInvestimento || categoria == "Investimenti") continue
            if (categoria != "Altro") add("c:$categoria", categoria, "in", u.importo)
            val voce = u.descrizione.replace(Regex("^$JS_SPACE+|$JS_SPACE+$"), "")
            if (voce.isNotEmpty()) add("v:${normalizeKey(voce)}", voce, "per", u.importo)
        }
        gruppi.flatMap { (key, gruppo) ->
            // Una voce vista una volta sola è già raccontata dalla sua categoria
            if (gruppo.totale < MIN_IMPORTO || (key.startsWith("v:") && gruppo.volte < 2)) emptyList()
            else COSE.mapNotNull { cosa ->
                frase(cosa, gruppo.totale)?.let { (frase, battuta) ->
                    Curiosita(
                        id = "$month|$key|${cosa.id}",
                        cosa = cosa.id,
                        spesa = "$month|$key",
                        importo = gruppo.totale,
                        dove = "${gruppo.preposizione} ${gruppo.nome} ${nomeMeseConA(month)}",
                        frase = frase,
                        battuta = battuta,
                        icon = cosa.icon,
                    )
                }
            }
        }
    }
}

private fun hash(text: String): UInt {
    var h = -2128831035
    for (c in text) h = (h xor c.code) * 16777619
    h = h xor (h ushr 15)
    return (h * -2048144789).toUInt()
}

private fun mescola(testi: List<String>) = testi.distinct().sortedWith(compareBy(::hash).thenBy { it })

private const val SALTO = 1009

/**
 * La curiosità della Home per quel giorno, o null se non ci sono spese da raccontare.
 * [saltate] è quante volte oggi si è chiesta un'altra, come nella PWA.
 */
fun curiositaDelGiorno(pool: List<Curiosita>, today: LocalDate, saltate: Int = 0): Curiosita? {
    if (pool.isEmpty()) return null
    val giorno = today.toEpochDay() + saltate * SALTO
    val cose = mescola(pool.map { it.cosa })
    val turno = giorno % cose.size
    val giro = giorno / cose.size
    val conCosa = pool.filter { it.cosa == cose[turno.toInt()] }
    val spese = mescola(conCosa.map { it.spesa })
    val spesa = spese[((turno + giro) % spese.size).toInt()]
    return conCosa.first { it.spesa == spesa }
}
