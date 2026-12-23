package it.gestionestipendio.telefono

import android.content.Context
import android.util.AtomicFile
import androidx.core.content.edit
import it.gestionestipendio.watch.core.FinanceState
import it.gestionestipendio.watch.core.parseState
import java.io.File
import java.time.LocalDate
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject

/** Perché l'ultima lettura di Drive non è riuscita, quando serve un intervento. */
enum class Problema { ACCESSO, CLIENT, FILE_ASSENTE, FILE_NON_VALIDO }

/** Copia locale delle spese: il widget cambia ogni giorno anche senza rete. */
class Dati(context: Context) {
    private val prefs = context.getSharedPreferences("widget", Context.MODE_PRIVATE)
    private val file = AtomicFile(File(context.filesDir, "spese.json"))

    /** null finché Google Drive non è stato letto almeno una volta. */
    val lettoIl: Long? get() = prefs.getLong("lettoIl", 0).takeIf { it > 0 }

    var problema: Problema?
        get() = prefs.getString("problema", null)?.let { name -> Problema.entries.find { it.name == name } }
        set(value) = prefs.edit { putString("problema", value?.name) }

    /** Quante volte oggi è stata chiesta un'altra curiosità; da domani si riparte. */
    fun saltate(today: LocalDate): Int =
        if (prefs.getString("saltateIl", null) == today.toString()) prefs.getInt("saltate", 0) else 0

    fun salta(today: LocalDate) = prefs.edit {
        putInt("saltate", saltate(today) + 1)
        putString("saltateIl", today.toString())
    }

    fun leggi(): FinanceState? = runCatching {
        parseState(Json.parseToJsonElement(file.readFully().decodeToString()).jsonObject)
    }.getOrNull()

    fun salva(state: JsonObject, now: Long) {
        // Saldi, buste paga e debiti al widget non servono: non si conservano
        val mesi = JsonObject(
            state.getValue("months").jsonObject.mapValues { (_, month) ->
                JsonObject(month.jsonObject.filterKeys { it == "uscite" })
            },
        )
        val soloSpese = JsonObject(
            mapOf("settings" to JsonObject(emptyMap()), "months" to mesi) + state.filterKeys { it == "keywordRules" },
        )
        val stream = file.startWrite()
        try {
            stream.write(soloSpese.toString().toByteArray())
            file.finishWrite(stream)
        } catch (e: Exception) {
            file.failWrite(stream)
            throw e
        }
        prefs.edit { putLong("lettoIl", now).remove("problema") }
    }

    fun cancella() {
        file.delete()
        prefs.edit { clear() }
    }
}
