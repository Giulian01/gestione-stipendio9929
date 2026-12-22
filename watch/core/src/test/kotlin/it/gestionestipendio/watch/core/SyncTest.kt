package it.gestionestipendio.watch.core

import java.time.Instant
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject

class SyncTest {
    private val fixture = Json.parseToJsonElement(javaClass.getResource("/sync.json")!!.readText()).jsonObject
    private val remote = fixture.obj("remote")!!
    private val now = Instant.parse("2030-12-01T08:00:00Z")
    private val rules = parseState(stateOf(remote)).rules
    private fun expense(name: String = "bar", suffix: String = "abcd") =
        createExpense(NewExpense(name.replaceFirstChar { it.uppercase() }, 1.2), LocalDate.of(2030, 12, 1), rules, 1000, suffix)

    private fun JsonObject.with(vararg fields: Pair<String, kotlinx.serialization.json.JsonElement>) = JsonObject(this + fields)
    private fun historyOf(vararg revisions: String) = JsonArray(revisions.map(::JsonPrimitive))
    private fun ids(payload: JsonObject) = parseState(stateOf(payload)).months.values.flatMap { m -> m.uscite.map { it.id } }

    @Test
    fun `aggiunge la spesa e lascia identico tutto il resto, anche i campi sconosciuti`() {
        val plan = planSync(remote, listOf(expense()), "r2", now)
        assertEquals(fixture.obj("uploaded").toString(), plan.upload.toString())
        assertEquals("r2", plan.pending.single().uploadedRevision)
    }

    @Test
    fun `senza spese in attesa non scrive nulla`() {
        val plan = planSync(remote, emptyList(), "r2", now)
        assertNull(plan.upload)
        assertEquals(remote, plan.payload)
    }

    @Test
    fun `se il telefono sovrascrive il file la spesa viene rimessa`() {
        val pending = planSync(remote, listOf(expense()), "r2", now).pending
        val overwritten = remote.with("revision" to JsonPrimitive("t2"), "history" to historyOf("r1", "r0"))
        val plan = planSync(overwritten, pending, "r3", now)
        assertEquals(listOf("a", "exp-2030-12-1000-abcd"), ids(assertNotNull(plan.upload)))
        assertEquals("r3", plan.pending.single().uploadedRevision)
    }

    @Test
    fun `una spesa eliminata dal telefono non ritorna`() {
        val pending = planSync(remote, listOf(expense()), "r2", now).pending
        val deleted = remote.with("revision" to JsonPrimitive("t3"), "history" to historyOf("r2", "r1", "r0"))
        val plan = planSync(deleted, pending, "r4", now)
        assertNull(plan.upload)
        assertTrue(plan.pending.isEmpty())
    }

    @Test
    fun `se il caricamento era riuscito ma la risposta si e persa non crea doppioni`() {
        val item = expense()
        val uploaded = planSync(remote, listOf(item), "r2", now).upload!!
        val retry = planSync(uploaded, listOf(item), "r3", now)
        assertNull(retry.upload)
        assertEquals("r2", retry.pending.single().uploadedRevision)
    }

    @Test
    fun `una seconda spesa si aggiunge a quella appena caricata`() {
        val first = planSync(remote, listOf(expense()), "r2", now)
        val plan = planSync(first.upload!!, first.pending + expense("cinema", "efgh"), "r3", now)
        assertEquals(listOf("a", "exp-2030-12-1000-abcd", "exp-2030-12-1000-efgh"), ids(plan.upload!!))
    }

    @Test
    fun `non tocca file rovinati o di versioni future`() {
        for (bad in listOf("", "[]", "{}", """{"schemaVersion":1,"state":{"months":{}}}""")) {
            assertFailsWith<InvalidSyncFile> { parsePayload(bad) }
        }
        assertFailsWith<UnsupportedSyncFile> { parsePayload(remote.with("schemaVersion" to JsonPrimitive(2)).toString()) }
        assertEquals(remote, parsePayload(remote.toString()))
    }

    @Test
    fun `la spesa in attesa si salva e si rilegge uguale`() {
        val item = expense().copy(uploadedRevision = "r2")
        assertEquals(item, PendingExpense.fromJson(Json.parseToJsonElement(item.toJson().toString()).jsonObject))
        assertEquals("0.1", createExpense(NewExpense("x", 0.1), LocalDate.of(2030, 1, 1), rules, 1, "a").expense["importo"].toString())
        assertEquals("12", createExpense(NewExpense("x", 12.0), LocalDate.of(2030, 1, 1), rules, 1, "a").expense["importo"].toString())
    }
}
