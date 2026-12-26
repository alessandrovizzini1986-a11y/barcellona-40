package it.ironhorse.gym

import android.content.Context
import android.os.Build
import it.ironhorse.gym.ponte.GESTORI
import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Ponte
import it.ironhorse.gym.ponte.Registro
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.ponte.leggi
import it.ironhorse.gym.ponte.numeri
import it.ironhorse.gym.ponte.testo
import it.ironhorse.gym.ponte.vero
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** Il ponte senza Activity: contratto di info() e invia(), lettura dei messaggi. Solo dati finti. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class PonteTest {
    private val guscio = object : Guscio {
        override val contesto: Context get() = RuntimeEnvironment.getApplication()
        override fun suPrincipale(azione: (MainActivity) -> Unit) = Unit
        override fun evento(dettaglio: JSONObject) = Unit
    }
    private var dentro = true
    private fun ponte(vararg gestori: Gestore) =
        Ponte(guscio, "126.0", { dentro }, if (gestori.isEmpty()) Registro() else Registro(gestori.toList()))

    private object Eco : Gestore {
        override val tipo = "eco"
        override val capacita = "voce"
        override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject = Risposta.ok().put("testo", dati.testo("testo"))
    }

    private object Rotto : Gestore {
        override val tipo = "rotto"
        override val capacita = "voce"
        override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject = throw IllegalStateException("dato segreto")
    }

    @Test
    fun `info segue il contratto e le capacita vengono dal registro`() {
        val info = JSONObject(ponte().info())
        assertEquals(1, info.getInt("v"))
        assertEquals(BuildConfig.VERSION_CODE, info.getJSONObject("app").getInt("codice"))
        assertEquals(BuildConfig.VERSION_NAME, info.getJSONObject("app").getString("nome"))
        assertEquals(Build.VERSION.SDK_INT, info.getInt("android"))
        assertEquals("126.0", info.getString("webview"))
        // tutte quelle del contratto: il web usa una funzione nativa solo se la trova qui
        val capacita = info.getJSONArray("capacita").let { c -> List(c.length()) { c.getString(it) } }
        assertEquals(listOf("aptica", "file", "notifiche", "schermo", "stampa", "timer", "voce", "widget"), capacita.sorted())
        assertEquals(capacita.distinct(), capacita)
        // due gestori con la stessa capacità la annunciano una volta sola
        assertEquals("""["voce"]""", JSONObject(ponte(Eco, Rotto).info()).getJSONArray("capacita").toString())
    }

    @Test
    fun `ogni tipo del contratto ha il suo gestore`() {
        assertEquals(
            listOf(
                "pronto", "schermo", "apri", "vibra", "permessi", "chiedi-notifiche",
                "voce", "voce-zitta", "voce-stato", "timer", "timer-ferma", "timer-esito",
                "file-salva", "file-condividi", "stampa", "widget",
            ),
            GESTORI.map { it.tipo },
        )
    }

    @Test
    fun `invia risponde sempre con un json`() {
        val p = ponte(Eco, Rotto)
        assertEquals("""{"ok":true,"testo":"ciao"}""", p.invia("""{"tipo":"eco","testo":"ciao"}"""))
        assertEquals("""{"ok":false,"errore":"tipo-sconosciuto"}""", p.invia("""{"tipo":"boh"}"""))
        assertEquals("""{"ok":false,"errore":"tipo-sconosciuto"}""", p.invia("""{"testo":"senza tipo"}"""))
        assertEquals("""{"ok":false,"errore":"tipo-sconosciuto"}""", p.invia("""{"tipo":7}"""))
        for (rotto in listOf(null, "", "{", "[1,2]", "\"testo\"", "null", "42")) {
            assertEquals(rotto, """{"ok":false,"errore":"json"}""", p.invia(rotto))
        }
        // un gestore che lancia non arriva mai a JS
        assertEquals("""{"ok":false,"errore":"interno"}""", p.invia("""{"tipo":"rotto"}"""))
    }

    @Test
    fun `fuori dall'app il ponte non risponde`() {
        val p = ponte(Eco)
        dentro = false
        assertEquals("""{"ok":false,"errore":"origine"}""", p.invia("""{"tipo":"eco","testo":"ciao"}"""))
        assertEquals("""{"ok":false,"errore":"origine"}""", p.info())
    }

    @Test
    fun `i gestori veri rifiutano i parametri sbagliati`() {
        val p = ponte()
        assertEquals("""{"ok":false,"errore":"parametri"}""", p.invia("""{"tipo":"schermo"}"""))
        assertEquals("""{"ok":false,"errore":"parametri"}""", p.invia("""{"tipo":"schermo","acceso":"true"}"""))
        assertEquals("""{"ok":false,"errore":"parametri"}""", p.invia("""{"tipo":"vibra","schema":"200"}"""))
        assertEquals("""{"ok":false,"errore":"parametri"}""", p.invia("""{"tipo":"vibra","schema":[200,"x"]}"""))
        assertEquals("""{"ok":false,"errore":"parametri"}""", p.invia("""{"tipo":"apri"}"""))
        assertEquals("""{"ok":false,"errore":"solo-https"}""", p.invia("""{"tipo":"apri","url":"http://example.com/"}"""))
        assertEquals("""{"ok":false,"errore":"solo-https"}""", p.invia("""{"tipo":"apri","url":"intent://x#Intent;end"}"""))
    }

    @Test
    fun `permessi risponde con i due booleani`() {
        val r = JSONObject(ponte().invia("""{"tipo":"permessi"}"""))
        assertTrue(r.getBoolean("ok"))
        assertTrue(r.get("notifiche") is Boolean)
        assertTrue(r.get("svegliaEsatta") is Boolean)
    }

    @Test
    fun `lettura dei campi senza conversioni silenziose`() {
        val m = leggi("""{"a":"x","b":true,"c":[1,2.5,3],"d":7,"e":[1,null],"f":"true"}""")!!
        assertEquals("x", m.testo("a"))
        assertNull(m.testo("d"))
        assertNull(m.testo("manca"))
        assertEquals(true, m.vero("b"))
        assertNull(m.vero("f"))
        assertEquals(listOf(1.0, 2.5, 3.0), m.numeri("c"))
        assertNull(m.numeri("e"))
        assertNull(m.numeri("a"))
        assertNull(leggi("non è json"))
        assertFalse(Risposta.errore("x").getBoolean("ok"))
    }
}
