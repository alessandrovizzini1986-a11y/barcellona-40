package it.ironhorse.gym

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Ponte
import it.ironhorse.gym.timer.Avvisi
import it.ironhorse.gym.timer.DatiTimer
import it.ironhorse.gym.timer.MemoriaTimer
import it.ironhorse.gym.timer.RicevitoreSveglia
import it.ironhorse.gym.timer.Sveglia
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlarmManager

/** I messaggi timer, timer-ferma e timer-esito: notifica continua, sveglia, memoria. Solo dati finti. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [26, 31, 35, 36])
class TimerTest {
    private val app: Context get() = RuntimeEnvironment.getApplication()
    private val guscio = object : Guscio {
        override val contesto: Context get() = app
        override fun suPrincipale(azione: (MainActivity) -> Unit) = Unit
        override fun evento(dettaglio: JSONObject) = Unit
    }
    private val ponte = Ponte(guscio, "126.0", { true })
    private val notifiche get() = shadowOf(app.getSystemService(NotificationManager::class.java))
    private val sveglie get() = shadowOf(app.getSystemService(AlarmManager::class.java))
    private val fine = System.currentTimeMillis() + 90_000

    /** A chi va la sveglia programmata (ce n'è una sola). */
    @Suppress("DEPRECATION")   // il campo è l'unico modo di leggerlo
    private fun bersaglio() = shadowOf(sveglie.scheduledAlarms.single().operation)

    /** Il caso normale su un telefono: la sveglia esatta è permessa (nei test, senza dirlo, non lo è). */
    @Before
    fun svegliaEsattaPermessa() = ShadowAlarmManager.setCanScheduleExactAlarms(true)

    private fun messaggio(id: String = "t1", fine: Long = this.fine) = JSONObject()
        .put("tipo", "timer").put("id", id).put("fine", fine).put("tot", 90)
        .put("titolo", "Recupero").put("testo", "Poi: panca piana, serie 3 di 4")
        .put("fineTitolo", "Recupero finito").put("fineTesto", "Tocca a te: panca piana")

    @Test
    fun `timer mostra il conto alla rovescia e programma la sveglia esatta`() {
        assertEquals("""{"ok":true}""", ponte.invia(messaggio().toString()))

        val n = notifiche.getNotification(Avvisi.ID_RECUPERO)
        assertEquals(Avvisi.CANALE_RECUPERO, n.channelId)
        assertEquals("Recupero", n.extras.getString(Notification.EXTRA_TITLE))
        assertEquals("Poi: panca piana, serie 3 di 4", n.extras.getString(Notification.EXTRA_TEXT))
        assertEquals(fine, n.`when`)
        assertTrue(n.extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER))
        assertTrue(n.extras.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN))
        assertTrue(n.flags and Notification.FLAG_ONGOING_EVENT != 0)
        assertTrue(n.flags and Notification.FLAG_ONLY_ALERT_ONCE != 0)
        assertTrue(n.timeoutAfter in 1..90_000 + Avvisi.MARGINE_MS)
        assertEquals(R.drawable.ic_notifica, n.smallIcon.resId)
        assertEquals(app.getColor(R.color.ambra), n.color)
        assertEquals(Notification.VISIBILITY_PUBLIC, n.visibility)
        // un tocco apre l'app; il PendingIntent non si può modificare da fuori
        val apri = shadowOf(n.contentIntent)
        assertTrue(apri.isActivity && apri.isImmutable)
        assertEquals(MainActivity::class.java.name, apri.savedIntent.component!!.className)
        assertNull("nessuna azione per la pagina: si apre e basta", apri.savedIntent.getStringExtra(MainActivity.EXTRA_AZIONE))

        val sveglia = sveglie.scheduledAlarms.single()
        assertEquals(AlarmManager.RTC_WAKEUP, sveglia.getType())
        assertEquals(fine, sveglia.triggerAtMs)
        assertEquals(ShadowAlarmManager.WINDOW_EXACT, sveglia.windowLengthMs)
        assertTrue(sveglia.isAllowWhileIdle)
        val bersaglio = bersaglio()
        assertTrue(bersaglio.isBroadcast && bersaglio.isImmutable)
        assertEquals(RicevitoreSveglia::class.java.name, bersaglio.savedIntent.component!!.className)
        assertEquals("t1", bersaglio.savedIntent.getStringExtra(Sveglia.EXTRA_ID))
        assertEquals(fine, bersaglio.savedIntent.getLongExtra(Sveglia.EXTRA_FINE, 0))
        assertEquals("t1", MemoriaTimer(app).corrente!!.id)
    }

    @Test
    fun `i due canali - recupero silenzioso, fine recupero con suono e vibrazione`() {
        ponte.invia(messaggio().toString())
        val gestore = app.getSystemService(NotificationManager::class.java)
        val recupero = gestore.getNotificationChannel(Avvisi.CANALE_RECUPERO)
        assertEquals("Recupero", recupero.name)
        assertEquals(NotificationManager.IMPORTANCE_LOW, recupero.importance)
        val fineRecupero = gestore.getNotificationChannel(Avvisi.CANALE_FINE)
        assertEquals("Fine recupero", fineRecupero.name)
        assertEquals(NotificationManager.IMPORTANCE_HIGH, fineRecupero.importance)
        assertNotNull(fineRecupero.sound)
        assertTrue(fineRecupero.shouldVibrate())
    }

    @Test
    fun `senza il permesso della sveglia esatta resta quella elastica`() {
        val timer = DatiTimer.da(messaggio())!!
        ShadowAlarmManager.setCanScheduleExactAlarms(false)
        // il permesso esiste da Android 12: prima la sveglia esatta è di tutti
        val conPermesso = Build.VERSION.SDK_INT >= 31
        assertEquals(if (conPermesso) Sveglia.Modo.ELASTICA else Sveglia.Modo.ESATTA, Sveglia.programma(app, timer))
        var sveglia = sveglie.scheduledAlarms.single()
        assertEquals(
            if (conPermesso) ShadowAlarmManager.WINDOW_HEURISTIC else ShadowAlarmManager.WINDOW_EXACT,
            sveglia.windowLengthMs,
        )
        assertEquals(fine, sveglia.triggerAtMs)
        assertTrue(sveglia.isAllowWhileIdle)
        assertEquals(!conPermesso, JSONObject(ponte.invia("""{"tipo":"permessi"}""")).getBoolean("svegliaEsatta"))

        ShadowAlarmManager.setCanScheduleExactAlarms(true)
        assertEquals(Sveglia.Modo.ESATTA, Sveglia.programma(app, timer))
        sveglia = sveglie.scheduledAlarms.single()
        assertEquals(ShadowAlarmManager.WINDOW_EXACT, sveglia.windowLengthMs)
    }

    @Test
    fun `un timer nuovo sostituisce il precedente`() {
        ponte.invia(messaggio("t1").toString())
        ponte.invia(messaggio("t2", fine + 30_000).toString())
        val sveglia = sveglie.scheduledAlarms.single()
        assertEquals(fine + 30_000, sveglia.triggerAtMs)
        assertEquals("t2", bersaglio().savedIntent.getStringExtra(Sveglia.EXTRA_ID))
        assertEquals(1, notifiche.allNotifications.size)
        assertEquals(fine + 30_000, notifiche.getNotification(Avvisi.ID_RECUPERO).`when`)
        assertEquals("t2", MemoriaTimer(app).corrente!!.id)
    }

    @Test
    fun `negli ultimi secondi lo stesso timer non riprogramma la sveglia - Android la sposterebbe in la`() {
        // Android non fa suonare una sveglia prima di cinque secondi da quando la si programma
        val vicina = System.currentTimeMillis() + 3_000
        ponte.invia(messaggio("t1", vicina).toString())
        val prima = sveglie.scheduledAlarms.single()
        // la pagina rimanda lo stesso timer (è cambiata la prossima serie): memoria e notifica si aggiornano lo stesso
        assertEquals("""{"ok":true}""", ponte.invia(messaggio("t1", vicina).put("testo", "Poi: croci ai cavi").toString()))
        assertSame("la sveglia è quella di prima", prima, sveglie.scheduledAlarms.single())
        assertEquals("Poi: croci ai cavi", MemoriaTimer(app).corrente!!.testo)
        assertEquals("Poi: croci ai cavi", notifiche.getNotification(Avvisi.ID_RECUPERO).extras.getString(Notification.EXTRA_TEXT))

        // un altro timer (±15 cambia id e fine) si programma sempre
        ponte.invia(messaggio("t2", vicina + 1_000).toString())
        assertEquals(vicina + 1_000, sveglie.scheduledAlarms.single().triggerAtMs)

        // la sveglia può non esserci più anche se la memoria dice di sì (arresto forzato, riavvio): allora si programma
        Sveglia.annulla(app)
        assertTrue(sveglie.scheduledAlarms.isEmpty())
        ponte.invia(messaggio("t2", vicina + 1_000).toString())
        assertEquals(vicina + 1_000, sveglie.scheduledAlarms.single().triggerAtMs)

        // lontano dalla fine si riprogramma sempre
        ponte.invia(messaggio("t3").toString())
        val lontana = sveglie.scheduledAlarms.single()
        ponte.invia(messaggio("t3").toString())
        assertNotSame(lontana, sveglie.scheduledAlarms.single())
    }

    @Test
    fun `timer-ferma annulla sveglia e notifica continua`() {
        ponte.invia(messaggio().toString())
        assertEquals("""{"ok":true}""", ponte.invia("""{"tipo":"timer-ferma"}"""))
        assertTrue(sveglie.scheduledAlarms.isEmpty())
        assertNull(notifiche.getNotification(Avvisi.ID_RECUPERO))
        assertNull(MemoriaTimer(app).corrente)
        // fermare due volte, o senza timer, non fa danni
        assertEquals("""{"ok":true}""", ponte.invia("""{"tipo":"timer-ferma"}"""))
    }

    @Test
    fun `senza il permesso delle notifiche niente crash - la sveglia resta e permessi lo dice`() {
        notifiche.setNotificationsEnabled(false)
        assertEquals("""{"ok":true}""", ponte.invia(messaggio().toString()))
        assertTrue(notifiche.allNotifications.isEmpty())
        assertEquals(fine, sveglie.scheduledAlarms.single().triggerAtMs)
        assertFalse(JSONObject(ponte.invia("""{"tipo":"permessi"}""")).getBoolean("notifiche"))
    }

    @Test
    fun `timer-esito dice se il nativo ha gia avvisato`() {
        assertEquals("""{"ok":true,"avvisato":false,"alle":0}""", ponte.invia("""{"tipo":"timer-esito","id":"t1"}"""))
        MemoriaTimer(app).registraAvviso("t1", 1_800_000_000_123)
        assertEquals("""{"ok":true,"avvisato":true,"alle":1800000000123}""", ponte.invia("""{"tipo":"timer-esito","id":"t1"}"""))
        // vale per quel timer, non per un altro
        assertEquals("""{"ok":true,"avvisato":false,"alle":0}""", ponte.invia("""{"tipo":"timer-esito","id":"t2"}"""))
        assertEquals("""{"ok":false,"errore":"parametri"}""", ponte.invia("""{"tipo":"timer-esito"}"""))
    }

    @Test
    fun `la memoria del timer sopravvive al processo`() {
        val timer = DatiTimer.da(messaggio().put("frase", "Recupero finito").put("volume", 0.35).put("velocita", 1.05))!!
        MemoriaTimer(app).corrente = timer
        MemoriaTimer(app).registraAvviso("t0", 42)
        // un altro oggetto, come dopo che Android ha chiuso e riaperto il processo
        val dopo = MemoriaTimer(app)
        assertEquals(timer, dopo.corrente)
        assertEquals(42L, dopo.avvisoDi("t0"))
        assertNull(dopo.avvisoDi("t1"))
        dopo.corrente = null
        assertNull(MemoriaTimer(app).corrente)
        assertEquals(42L, MemoriaTimer(app).avvisoDi("t0"))
    }

    @Test
    fun `il messaggio timer si legge senza conversioni silenziose`() {
        val base = DatiTimer.da(messaggio())!!
        assertEquals(DatiTimer("t1", fine, 90, "Recupero", "Poi: panca piana, serie 3 di 4", "Recupero finito", "Tocca a te: panca piana"), base)
        assertNull(base.frase)
        assertEquals(1f, base.volume)
        assertEquals(1f, base.velocita)

        val conFrase = DatiTimer.da(messaggio().put("frase", "Tocca a te").put("volume", 0.35).put("velocita", 1.05))!!
        assertEquals("Tocca a te", conFrase.frase)
        assertEquals(0.35f, conFrase.volume)
        assertEquals(1.05f, conFrase.velocita)
        assertEquals(conFrase, DatiTimer.daTesto(conFrase.comeTesto()))
        // una frase vuota vale «nessuna frase»; la fine può arrivare con la virgola
        assertNull(DatiTimer.da(messaggio().put("frase", "  "))!!.frase)
        assertEquals(fine, DatiTimer.da(messaggio().put("fine", fine + 0.4))!!.fine)

        for (campo in listOf("id", "fine", "tot", "titolo", "testo", "fineTitolo", "fineTesto")) {
            val senza = messaggio().apply { remove(campo) }
            assertNull(campo, DatiTimer.da(senza))
            assertEquals(campo, """{"ok":false,"errore":"parametri"}""", ponte.invia(senza.toString()))
        }
        assertNull(DatiTimer.da(messaggio().put("id", "")))
        assertNull(DatiTimer.da(messaggio().put("fine", "domani")))
        assertNull(DatiTimer.da(messaggio().put("fine", -5)))
        assertNull(DatiTimer.da(messaggio().put("tot", -1)))
        assertNull(DatiTimer.da(messaggio().put("titolo", 7)))
        assertNull(DatiTimer.da(messaggio().put("frase", 7)))
        assertNull(DatiTimer.da(messaggio().put("volume", "alto")))
        assertNull(DatiTimer.daTesto(null))
        assertNull(DatiTimer.daTesto("{"))
        assertTrue(sveglie.scheduledAlarms.isEmpty())
    }
}
