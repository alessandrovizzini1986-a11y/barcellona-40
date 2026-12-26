package it.ironhorse.gym

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.view.View
import android.widget.TextView
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Ponte
import it.ironhorse.gym.widget.DatiWidget
import it.ironhorse.gym.widget.DatiWidget.Riga
import it.ironhorse.gym.widget.WidgetProssimo
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.time.LocalDate

/** Il messaggio widget e il widget «Prossimo allenamento»: dati, scelta fra oggi e poi, tocco. Solo dati finti. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [26, 31, 35])
class WidgetTest {
    private val app: Context get() = RuntimeEnvironment.getApplication()
    private val guscio = object : Guscio {
        override val contesto: Context get() = app
        override fun suPrincipale(azione: (MainActivity) -> Unit) = Unit
        override fun evento(dettaglio: JSONObject) = Unit
    }
    private val ponte = Ponte(guscio, "126.0", { true })
    private val gestore: AppWidgetManager get() = AppWidgetManager.getInstance(app)
    private val oggi = LocalDate.now()

    private fun riga(sopra: String, titolo: String, sotto: String) =
        JSONObject().put("sopra", sopra).put("titolo", titolo).put("riga", sotto)

    private fun messaggio(data: LocalDate = oggi) = JSONObject()
        .put("tipo", "widget").put("data", data.toString())
        .put("oggi", riga("Oggi · Scheda A", "Petto e tricipiti", "6 esercizi · circa 55 minuti"))
        .put("poi", riga("Prossimo · Scheda B", "Gambe", "7 esercizi"))
        .put("stella", "5/8")

    private fun nuovoWidget(): Int = shadowOf(gestore).createWidget(WidgetProssimo::class.java, R.layout.widget_prossimo)
    private fun vista(id: Int): View = shadowOf(gestore).getViewFor(id)
    private fun testi(id: Int): List<String> =
        listOf(R.id.widget_sopra, R.id.widget_titolo, R.id.widget_riga).map { vista(id).findViewById<TextView>(it).text.toString() }

    private fun stella(id: Int): String? = vista(id).let { v ->
        v.findViewById<TextView>(R.id.widget_conteggio).text.toString()
            .takeIf { v.findViewById<View>(R.id.widget_stella).visibility == View.VISIBLE }
    }

    @Test
    fun `senza dati il widget dice Apri IronHorse`() {
        val id = nuovoWidget()
        assertEquals(listOf("IronHorse", "Apri IronHorse", "Qui compare il prossimo allenamento"), testi(id))
        assertNull(stella(id))
        // lo stesso che si vede prima del primo disegno: è il layout così com'è
        val grezzo = View.inflate(app, R.layout.widget_prossimo, null)
        assertEquals("Apri IronHorse", grezzo.findViewById<TextView>(R.id.widget_titolo).text.toString())
        assertEquals(View.GONE, grezzo.findViewById<View>(R.id.widget_stella).visibility)
    }

    @Test
    fun `il messaggio widget arriva sui widget che ci sono`() {
        val primo = nuovoWidget()
        val secondo = nuovoWidget()
        assertEquals("""{"ok":true}""", ponte.invia(messaggio().toString()))
        for (id in listOf(primo, secondo)) {
            assertEquals(listOf("Oggi · Scheda A", "Petto e tricipiti", "6 esercizi · circa 55 minuti"), testi(id))
            assertEquals("5/8", stella(id))
        }
        // senza stella il conteggio sparisce; una riga vuota non occupa posto
        ponte.invia(messaggio().apply { remove("stella"); put("oggi", riga("", "Riposo", "")) }.toString())
        assertNull(stella(primo))
        assertEquals(listOf("", "Riposo", ""), testi(primo))
        assertEquals(View.GONE, vista(primo).findViewById<View>(R.id.widget_sopra).visibility)
        assertEquals(View.GONE, vista(primo).findViewById<View>(R.id.widget_riga).visibility)
    }

    @Test
    fun `mostra oggi finche la data e quella, poi mostra poi`() {
        val id = nuovoWidget()
        ponte.invia(messaggio(oggi.minusDays(1)).toString())
        assertEquals(listOf("Prossimo · Scheda B", "Gambe", "7 esercizi"), testi(id))
        ponte.invia(messaggio(oggi.plusDays(1)).toString())
        assertEquals("Petto e tricipiti", testi(id)[1])

        val dati = DatiWidget.da(messaggio(LocalDate.parse("2026-01-07")))!!
        assertEquals("Petto e tricipiti", dati.per("2026-01-07").titolo)
        assertEquals("Petto e tricipiti", dati.per("2026-01-06").titolo)
        assertEquals("Gambe", dati.per("2026-01-08").titolo)
        assertEquals("Gambe", dati.per("2026-02-01").titolo)
        assertEquals("Gambe", dati.per("2027-01-01").titolo)
        // la riga sotto di «poi» («Settimana N di M · K serie») è calcolata per il giorno dopo: oltre può essere vecchia
        assertEquals(Riga("Prossimo · Scheda B", "Gambe", "7 esercizi"), dati.per("2026-01-08"))
        assertEquals(Riga("Prossimo · Scheda B", "Gambe", ""), dati.per("2026-01-09"))
        assertEquals(Riga("Prossimo · Scheda B", "Gambe", ""), dati.per("2027-01-01"))
        // a cavallo del mese, e con una data che il calendario non ha
        assertEquals("7 esercizi", dati.copy(data = "2026-01-31").per("2026-02-01").riga)
        assertEquals("", dati.copy(data = "2026-02-30").per("2026-03-01").riga)
        // sul widget: due giorni dopo la riga sotto non occupa posto
        ponte.invia(messaggio(oggi.minusDays(2)).toString())
        assertEquals(listOf("Prossimo · Scheda B", "Gambe", ""), testi(id))
        assertEquals(View.GONE, vista(id).findViewById<View>(R.id.widget_riga).visibility)
    }

    @Test
    fun `i dati restano su disco per il widget messo dopo e per l'aggiornamento di Android`() {
        assertEquals("""{"ok":true}""", ponte.invia(messaggio(oggi.minusDays(3)).toString()))
        val id = nuovoWidget()   // un provider nuovo, come dopo che Android ha chiuso l'app
        assertEquals("Gambe", testi(id)[1])
        assertEquals("5/8", stella(id))
        WidgetProssimo().onUpdate(app, gestore, intArrayOf(id))
        assertEquals("Gambe", testi(id)[1])
    }

    @Test
    fun `un tocco apre l'app sull'allenamento di oggi`() {
        val id = nuovoWidget()
        assertTrue(vista(id).hasOnClickListeners())
        val apri = PendingIntent.getActivity(
            app, 0, Intent(app, MainActivity::class.java).setAction("it.ironhorse.gym.APRI_DA_WIDGET"),
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
        )
        assertNotNull("il PendingIntent del widget", apri)
        assertTrue(shadowOf(apri).isImmutable)
        assertTrue(shadowOf(apri).isActivity)
        val intent = shadowOf(apri).savedIntent
        assertEquals(ComponentName(app, MainActivity::class.java), intent.component)
        assertEquals("oggi", intent.getStringExtra(MainActivity.EXTRA_AZIONE))
        assertTrue(intent.flags and Intent.FLAG_ACTIVITY_NEW_TASK != 0)
        // non è quello delle notifiche: quello non porta azioni
        ponte.invia(
            """{"tipo":"timer","id":"t","fine":${System.currentTimeMillis() + 60_000},"tot":60,"titolo":"a","testo":"b","fineTitolo":"c","fineTesto":"d"}"""
        )
        assertEquals("oggi", shadowOf(apri).savedIntent.getStringExtra(MainActivity.EXTRA_AZIONE))
    }

    @Test
    fun `in una cella bassa le righe piccole si tolgono, e tornano quando si allunga`() {
        val id = nuovoWidget()
        ponte.invia(messaggio().toString())
        fun alto(dp: Int): List<Int> {
            val opzioni = Bundle().apply {
                putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, dp)
                putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 40)
            }
            gestore.updateAppWidgetOptions(id, opzioni)
            WidgetProssimo().onAppWidgetOptionsChanged(app, gestore, id, opzioni)
            return listOf(R.id.widget_sopra, R.id.widget_titolo, R.id.widget_riga).map { vista(id).findViewById<View>(it).visibility }
        }
        assertEquals(listOf(View.VISIBLE, View.VISIBLE, View.GONE), alto(70))
        assertEquals(listOf(View.GONE, View.VISIBLE, View.GONE), alto(44))
        assertEquals(listOf(View.VISIBLE, View.VISIBLE, View.VISIBLE), alto(96))
    }

    @Test
    fun `un messaggio sbagliato non tocca il widget`() {
        val id = nuovoWidget()
        ponte.invia(messaggio().toString())
        val sbagliati = listOf(
            JSONObject().put("tipo", "widget"),
            messaggio().put("data", "7 gennaio"),
            messaggio().put("data", 20260107),
            messaggio().apply { remove("poi") },
            messaggio().put("oggi", "Petto"),
            messaggio().put("oggi", riga("a", "", "c")),
            messaggio().put("poi", JSONObject().put("sopra", "a").put("titolo", "b")),
            messaggio().put("poi", riga("a", "b", "c").put("titolo", 3)),
            messaggio().put("stella", 5),
        )
        for (m in sbagliati) assertEquals(m.toString(), """{"ok":false,"errore":"parametri"}""", ponte.invia(m.toString()))
        assertEquals("Petto e tricipiti", testi(id)[1])
    }

    @Test
    fun `i testi si puliscono e fanno il giro del disco`() {
        val lungo = "x".repeat(500)
        val dati = DatiWidget.da(messaggio().put("oggi", riga("  sopra ", lungo, "")).put("stella", "  12  "))!!
        assertEquals(Riga("sopra", "x".repeat(80), ""), dati.oggi)
        assertEquals("12", dati.stella)
        assertEquals(dati, DatiWidget.daTesto(dati.comeTesto()))
        assertNull(DatiWidget.da(messaggio().put("stella", "   "))!!.stella)
        assertNull(DatiWidget.da(messaggio().put("stella", JSONObject.NULL))!!.stella)
        assertNull(DatiWidget.daTesto(null))
        assertNull(DatiWidget.daTesto("rotto"))
    }

    @Test
    fun `il widget e dichiarato nel manifest, non esportato`() {
        val info = app.packageManager.getReceiverInfo(ComponentName(app, WidgetProssimo::class.java), PackageManager.GET_META_DATA)
        assertFalse(info.exported)
        assertEquals(R.xml.widget_prossimo, info.metaData.getInt(AppWidgetManager.META_DATA_APPWIDGET_PROVIDER))
        assertEquals("Prossimo allenamento", info.loadLabel(app.packageManager).toString())
    }
}
