package it.gestionestipendio.watch

/** Colori vivi su fondo nero, con testo scuro sopra: gli stessi di Home e widget. */
object Palette {
    const val INK = 0xFF141515.toInt()
    const val WHITE = 0xFFFFFFFF.toInt()
    const val DIM = 0xFFB9BDBF.toInt()
    const val TRACK = 0xFF2C2F31.toInt()
    const val GREEN = 0xFF6EE7B7.toInt()
    const val YELLOW = 0xFFFFD43B.toInt()
    const val SKY = 0xFF7DD3FC.toInt()
    const val ORANGE = 0xFFFDBA74.toInt()
    const val ROSE = 0xFFFDA4AF.toInt()
}

fun parseColor(hex: String): Int =
    runCatching { android.graphics.Color.parseColor(hex) }.getOrDefault(0xFF64748B.toInt())

val CURIOSITY_ICONS = mapOf(
    "cavallo" to R.drawable.ic_cavallo, "gallina" to R.drawable.ic_gallina, "uovo" to R.drawable.ic_uovo,
    "caffe" to R.drawable.ic_caffe, "pizza" to R.drawable.ic_pizza, "cinema" to R.drawable.ic_cinema,
    "pesce" to R.drawable.ic_pesce, "papera" to R.drawable.ic_papera, "pianta" to R.drawable.ic_pianta,
    "gelato" to R.drawable.ic_gelato, "formaggio" to R.drawable.ic_formaggio, "pasta" to R.drawable.ic_pasta,
    "erba" to R.drawable.ic_erba,
)
