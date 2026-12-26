package it.ironhorse.gym

import android.app.AlarmManager
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Looper
import android.speech.tts.TextToSpeech
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Ponte
import it.ironhorse.gym.timer.Avvisi
import it.ironhorse.gym.timer.DatiTimer
import it.ironhorse.gym.timer.MemoriaTimer
import it.ironhorse.gym.timer.RicevitoreSveglia
import it.ironhorse.gym.timer.ServizioVoce
import it.ironhorse.gym.timer.Sveglia
import it.ironhorse.gym.voce.MotoreVoce
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ServiceController
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlarmManager
import org.robolectric.shadows.ShadowPowerManager
import org.robolectric.shadows.ShadowTextToSpeech
import java.util.Locale

/**
 * La fine del timer: la sveglia arriva al receiver, con l'app in primo piano e no, con e senza frase, e il
 * servizio dice la frase. Il timer passa sempre dal ponte, come farà la pagina. Solo dati finti.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [26, 31, 35, 36])
class FineTimerTest {
    private val app: Application get() = RuntimeEnvironment.getApplication()
    private val guscio = object : Guscio {
        override val contesto: Context get() = app
        override fun suPrincipale(azione: (MainActivity) -> Unit) = Unit
        override fun evento(dettaglio: JSONObject) = Unit
    }
    private val ponte = Ponte(guscio, "126.0", { true })
    private val notifiche get() = shadowOf(app.getSystemService(NotificationManager::class.java))
    private val sveglie get() = shadowOf(app.getSystemService(AlarmManager::class.java))
    private fun attesa() = shadowOf(Looper.getMainLooper()).idle()
    private fun motore(): ShadowTextToSpeech = shadowOf(ShadowTextToSpeech.getLastTextToSpeechInstance())
    private fun esito(id: String = "t1") = ponte.invia(JSONObject().put("tipo", "timer-esito").put("id", id).toString())

    /**
     * Manda dal ponte un timer che finisce fra [traMs] e restituisce l'Intent che la sveglia consegnerà al receiver.
     * Senza dirlo finisce adesso: la sveglia che il test fa suonare subito arriva alla sua ora, come sul telefono.
     */
    private fun timer(frase: String? = null, id: String = "t1", traMs: Long = 0): Intent {
        val messaggio = JSONObject()
            .put("tipo", "timer").put("id", id).put("fine", System.currentTimeMillis() + traMs).put("tot", 90)
            .put("titolo", "Recupero").put("testo", "Poi: panca piana")
            .put("fineTitolo", "Recupero finito").put("fineTesto", "Tocca a te: panca piana")
            .putOpt("frase", frase).put("volume", 0.35).put("velocita", 1.25)
        assertEquals("""{"ok":true}""", ponte.invia(messaggio.toString()))
        return sveglia()
    }

    /** L'Intent della sveglia programmata (ce n'è una sola). */
    @Suppress("DEPRECATION")   // il campo è l'unico modo di leggerlo
    private fun sveglia(): Intent = shadowOf(sveglie.scheduledAlarms.single().operation).savedIntent

    private fun suona(sveglia: Intent, contesto: Context = app) = RicevitoreSveglia().onReceive(contesto, sveglia)

    private fun motoreProntoInItaliano() {
        ShadowTextToSpeech.addLanguageAvailability(Locale.ITALY)
        motore().onInitListener.onInit(TextToSpeech.SUCCESS)
        attesa()
    }

    @Before
    fun daCapo() {
        MotoreVoce.azzera()
        Processo.inPrimoPiano = false
        ShadowAlarmManager.setCanScheduleExactAlarms(true)   // il caso normale su un telefono
    }

    @After
    fun pulizia() = MotoreVoce.azzera()

    @Test
    fun `il manifest dichiara sveglia e servizio come servono`() {
        val pacchetti = app.packageManager
        val ricevitore = pacchetti.getReceiverInfo(ComponentName(app, RicevitoreSveglia::class.java), 0)
        assertFalse(ricevitore.exported)
        val servizio = pacchetti.getServiceInfo(ComponentName(app, ServizioVoce::class.java), 0)
        assertFalse(servizio.exported)
        if (Build.VERSION.SDK_INT >= 29) {
            assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK, servizio.foregroundServiceType)
        }
        val permessi = pacchetti.getPackageInfo(app.packageName, PackageManager.GET_PERMISSIONS).requestedPermissions!!.toSet()
        for (serve in listOf(
            "android.permission.USE_EXACT_ALARM",
            "android.permission.FOREGROUND_SERVICE", "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
            "android.permission.WAKE_LOCK", "android.permission.POST_NOTIFICATIONS",
        )) {
            assertTrue(serve, serve in permessi)
        }
        // il permesso che l'utente può togliere si chiede solo fin dove serve: da Android 13 basta USE_EXACT_ALARM
        assertEquals(Build.VERSION.SDK_INT <= 32, "android.permission.SCHEDULE_EXACT_ALARM" in permessi)
    }

    @Test
    fun `in primo piano la sveglia toglie il conto alla rovescia e lascia fare alla pagina`() {
        val sveglia = timer(frase = "Tocca a te")
        Processo.inPrimoPiano = true
        suona(sveglia)
        attesa()
        assertTrue(notifiche.allNotifications.isEmpty())
        assertNull(shadowOf(app).nextStartedService)
        assertEquals("""{"ok":true,"avvisato":false,"alle":0}""", esito())
        assertNull(MemoriaTimer(app).corrente)
    }

    @Test
    fun `in background senza frase - avviso di fine, esito registrato, nessun servizio`() {
        val sveglia = timer()
        val prima = System.currentTimeMillis()
        suona(sveglia)
        attesa()

        assertNull(notifiche.getNotification(Avvisi.ID_RECUPERO))
        val n = notifiche.getNotification(Avvisi.ID_FINE)
        assertEquals(Avvisi.CANALE_FINE, n.channelId)
        assertEquals("Recupero finito", n.extras.getString(Notification.EXTRA_TITLE))
        assertEquals("Tocca a te: panca piana", n.extras.getString(Notification.EXTRA_TEXT))
        assertEquals(Notification.CATEGORY_ALARM, n.category)
        assertTrue(n.flags and Notification.FLAG_AUTO_CANCEL != 0)
        assertEquals(0, n.flags and Notification.FLAG_ONGOING_EVENT)
        assertEquals(R.drawable.ic_notifica, n.smallIcon.resId)
        assertTrue(shadowOf(n.contentIntent).isActivity && shadowOf(n.contentIntent).isImmutable)

        val risposta = JSONObject(esito())
        assertTrue(risposta.getBoolean("avvisato"))
        assertTrue(risposta.getLong("alle") >= prima)
        assertNull(shadowOf(app).nextStartedService)
        assertNull(ShadowTextToSpeech.getLastTextToSpeechInstance())
    }

    @Test
    fun `in background con frase - parte il servizio, che la dice abbassando la musica e lascia l'avviso`() {
        val sveglia = timer(frase = "Tocca a te, panca piana")
        suona(sveglia)
        assertNotNull(notifiche.getNotification(Avvisi.ID_FINE))
        assertTrue(JSONObject(esito()).getBoolean("avvisato"))
        assertTrue("il telefono resta sveglio per la frase", ShadowPowerManager.getLatestWakeLock().isHeld)

        val richiesta = shadowOf(app).nextStartedService
        assertEquals(ServizioVoce::class.java.name, richiesta.component!!.className)
        val servizio = Robolectric.buildService(ServizioVoce::class.java, richiesta).create().startCommand(0, 1)
        val ombra = shadowOf(servizio.get())
        // in primo piano da subito, con la stessa notifica dell'avviso
        assertEquals(Avvisi.ID_FINE, ombra.lastForegroundNotificationId)
        assertEquals("Recupero finito", ombra.lastForegroundNotification.extras.getString(Notification.EXTRA_TITLE))
        if (Build.VERSION.SDK_INT >= 29) {   // prima di Android 10 i servizi in primo piano non hanno un tipo
            assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK, servizio.get().foregroundServiceType)
        }
        assertFalse(ombra.isStoppedBySelf)

        attesa()
        motoreProntoInItaliano()
        assertEquals("Tocca a te, panca piana", motore().lastSpokenText)
        assertEquals(0.35f, ShadowTextToSpeech.getLastParams()!!.getFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME), 0.001f)
        val audio = shadowOf(app.getSystemService(AudioManager::class.java))
        assertEquals(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK, audio.lastAudioFocusRequest.audioFocusRequest.focusGain)
        // frase finita: musica di nuovo piena, servizio chiuso, avviso ancora lì
        assertNotNull(audio.lastAbandonedAudioFocusRequest)
        assertTrue(ombra.isForegroundStopped)
        assertFalse(ombra.notificationShouldRemoved)
        assertTrue(ombra.isStoppedBySelf)
        assertNotNull(notifiche.getNotification(Avvisi.ID_FINE))
    }

    @Test
    fun `se l'utente torna nell'app mentre la frase e in corso l'avviso va via col servizio`() {
        suona(timer(frase = "Tocca a te"))
        val servizio = avviaServizio()
        attesa()
        Processo.inPrimoPiano = true
        motoreProntoInItaliano()
        assertTrue(shadowOf(servizio.get()).notificationShouldRemoved)
        assertNull(notifiche.getNotification(Avvisi.ID_FINE))
    }

    @Test
    fun `se il motore della voce non c'e il servizio si chiude e l'avviso resta`() {
        suona(timer(frase = "Tocca a te"))
        val servizio = avviaServizio()
        attesa()
        motore().onInitListener.onInit(TextToSpeech.ERROR)
        attesa()
        assertTrue(shadowOf(servizio.get()).isStoppedBySelf)
        assertFalse(shadowOf(servizio.get()).notificationShouldRemoved)
        assertNotNull(notifiche.getNotification(Avvisi.ID_FINE))
    }

    @Test
    fun `se Android rifiuta il primo piano al servizio niente crash, e la frase si dice lo stesso`() {
        suona(timer(frase = "Tocca a te"))
        val controllo = Robolectric.buildService(ServizioVoce::class.java, shadowOf(app).nextStartedService).create()
        shadowOf(controllo.get()).setThrowInStartForeground(SecurityException("non permesso"))
        controllo.startCommand(0, 1)
        attesa()
        motoreProntoInItaliano()
        assertEquals("Tocca a te", motore().lastSpokenText)
        assertTrue(shadowOf(controllo.get()).isStoppedBySelf)
        assertNotNull("la notifica col suo suono era già partita", notifiche.getNotification(Avvisi.ID_FINE))
    }

    @Test
    fun `un servizio avviato senza dati si chiude senza lasciare niente`() {
        val controllo = Robolectric.buildService(ServizioVoce::class.java, Intent()).create().startCommand(0, 1)
        attesa()
        assertEquals(Avvisi.ID_FINE, shadowOf(controllo.get()).lastForegroundNotificationId)
        assertTrue(shadowOf(controllo.get()).isStoppedBySelf)
        assertTrue(shadowOf(controllo.get()).notificationShouldRemoved)
    }

    @Test
    fun `se il servizio non puo partire la frase si dice dal receiver`() {
        val sveglia = timer(frase = "Tocca a te")
        // Android 12+ senza sveglia esatta: startForegroundService dal background lancia
        val senzaServizi = object : ContextWrapper(app) {
            override fun getApplicationContext(): Context = this
            override fun startForegroundService(service: Intent?): ComponentName? = throw IllegalStateException("non permesso")
        }
        suona(sveglia, senzaServizi)
        attesa()
        assertNotNull(notifiche.getNotification(Avvisi.ID_FINE))
        motoreProntoInItaliano()
        assertEquals("Tocca a te", motore().lastSpokenText)
    }

    @Test
    fun `senza notifiche - la frase si dice lo stesso, e senza frase l'avviso non risulta dato`() {
        notifiche.setNotificationsEnabled(false)
        suona(timer(frase = "Tocca a te", id = "con-frase"))
        assertTrue(notifiche.allNotifications.isEmpty())
        assertEquals(ServizioVoce::class.java.name, shadowOf(app).nextStartedService.component!!.className)
        assertTrue(JSONObject(esito("con-frase")).getBoolean("avvisato"))

        suona(timer(id = "muto"))
        assertFalse(JSONObject(esito("muto")).getBoolean("avvisato"))
    }

    @Test
    fun `una sveglia vecchia non conta - dopo timer-ferma, o dopo un timer nuovo`() {
        val vecchia = Intent(timer(id = "t1"))
        ponte.invia("""{"tipo":"timer-ferma"}""")
        suona(vecchia)
        assertTrue(notifiche.allNotifications.isEmpty())
        assertFalse(JSONObject(esito("t1")).getBoolean("avvisato"))

        timer(id = "t2")
        suona(vecchia)
        assertNotNull("il conto alla rovescia del timer nuovo resta", notifiche.getNotification(Avvisi.ID_RECUPERO))
        assertNull(notifiche.getNotification(Avvisi.ID_FINE))
        assertEquals("t2", MemoriaTimer(app).corrente!!.id)
        // una sveglia senza dati, o arrivata due volte, non fa danni
        suona(Intent())
        val buona = sveglia()
        suona(buona)
        suona(buona)
        assertNotNull(notifiche.getNotification(Avvisi.ID_FINE))
    }

    @Test
    fun `una sveglia in anticipo non conta - e quella vecchia coi dati del timer nuovo`() {
        // La sveglia vecchia può partire mentre il timer nuovo la sta riprogrammando: per Android è la stessa
        // (FLAG_UPDATE_CURRENT), e porta già id e fine nuovi. Arriva subito, non alla fine del timer nuovo.
        suona(timer(id = "t2", traMs = 90_000))
        attesa()
        assertEquals("il timer nuovo resta", "t2", MemoriaTimer(app).corrente?.id)
        assertNotNull(notifiche.getNotification(Avvisi.ID_RECUPERO))
        assertNull(notifiche.getNotification(Avvisi.ID_FINE))
        assertFalse(JSONObject(esito("t2")).getBoolean("avvisato"))
        // la sveglia vera arriva alla fine del timer; meno di un secondo prima vale lo stesso
        suona(timer(id = "t3", traMs = 900))
        assertNotNull(notifiche.getNotification(Avvisi.ID_FINE))
        assertNull(MemoriaTimer(app).corrente)
        assertTrue(JSONObject(esito("t3")).getBoolean("avvisato"))
    }

    @Test
    fun `la sveglia e i messaggi del ponte toccano il timer uno alla volta`() {
        // Il plank finisce con l'app davanti: la sveglia del plank scatta mentre la pagina manda il timer del recupero.
        // Se i due si incrociano, la sveglia che ha già letto «plank» cancella dalla memoria il recupero appena scritto.
        fun timerNuovo(id: String) = DatiTimer(id, System.currentTimeMillis() + 90_000, 90, "Recupero", "", "Recupero finito", "")
        val plank = Intent(timer(id = "plank"))
        Processo.inPrimoPiano = true
        val memoria = MemoriaTimer(app)

        // chi tiene il timer è a metà del lavoro: l'altro thread non fa un passo finché non ha finito
        fun aspettaIlTurno(altro: () -> Unit, intanto: () -> Unit) {
            lateinit var thread: Thread
            MemoriaTimer.unoAllaVolta {
                thread = Thread(altro).apply { start() }
                thread.join(300)
                intanto()
            }
            thread.join(5_000)
            assertFalse("l'altro thread ha finito", thread.isAlive)
        }

        aspettaIlTurno({ RicevitoreSveglia().onReceive(app, plank) }) {
            assertEquals("la sveglia aspetta", "plank", memoria.corrente?.id)
            memoria.corrente = timerNuovo("recupero")
        }
        assertEquals("il timer nuovo resta in memoria", "recupero", memoria.corrente?.id)

        aspettaIlTurno({ ponte.invia("""{"tipo":"timer-ferma"}""") }) {
            assertEquals("timer-ferma aspetta", "recupero", memoria.corrente?.id)
        }
        assertNull(memoria.corrente)

        aspettaIlTurno({ timer(id = "dopo") }) {
            assertNull("timer aspetta", memoria.corrente)
        }
        assertEquals("dopo", memoria.corrente?.id)
    }

    @Test
    fun `canale Fine recupero bloccato dall'utente - l'avviso non risulta dato, e permessi lo dice`() {
        fun notificheAccese() = JSONObject(ponte.invia("""{"tipo":"permessi"}""")).getBoolean("notifiche")
        assertTrue("finché il canale non esiste vale acceso", notificheAccese())
        val sveglia = timer()   // il primo timer crea i canali
        assertTrue(notificheAccese())
        // Impostazioni → Notifiche → IronHorse → «Fine recupero» spento: le notifiche dell'app restano accese
        app.getSystemService(NotificationManager::class.java).getNotificationChannel(Avvisi.CANALE_FINE).importance =
            NotificationManager.IMPORTANCE_NONE
        assertFalse(notificheAccese())
        suona(sveglia)
        assertNull(notifiche.getNotification(Avvisi.ID_FINE))
        assertFalse("al rientro la pagina mostra l'avviso perso", JSONObject(esito()).getBoolean("avvisato"))
    }

    @Test
    fun `al rientro la pagina chiede timer-esito e poi manda timer-ferma - il ricordo dell'avviso regge`() {
        // l'id che manda la pagina: «<id del motore>@<fine>»
        val id = "rec-7@1767000090000"
        val sveglia = timer(id = id)
        assertEquals(id, sveglia.getStringExtra(Sveglia.EXTRA_ID))
        suona(sveglia)
        assertTrue(JSONObject(esito(id)).getBoolean("avvisato"))
        // timer-ferma a sveglia già scattata non è un errore, e non cancella il ricordo
        assertEquals("""{"ok":true}""", ponte.invia("""{"tipo":"timer-ferma"}"""))
        assertTrue(JSONObject(esito(id)).getBoolean("avvisato"))
        assertNotNull("l'avviso resta finché l'utente non torna nell'app", notifiche.getNotification(Avvisi.ID_FINE))
        // ±15 lascia l'id del motore e cambia la fine: per il guscio è un altro timer, mai avvisato
        assertEquals("""{"ok":true,"avvisato":false,"alle":0}""", esito("rec-7@1767000105000"))
        // e il ricordo regge anche al timer dopo, finché quello non avvisa a sua volta
        timer(id = "rec-8@1767000300000")
        assertTrue(JSONObject(esito(id)).getBoolean("avvisato"))
    }

    @Test
    fun `timer-ferma dopo la scadenza viva - sveglia gia scattata con l'app davanti`() {
        val id = "rec-7@1767000090000"
        val sveglia = timer(id = id)
        Processo.inPrimoPiano = true
        suona(sveglia)
        // la pagina ha fatto da sé suono e voce: chiede l'esito, poi ferma
        assertEquals("""{"ok":true,"avvisato":false,"alle":0}""", esito(id))
        assertEquals("""{"ok":true}""", ponte.invia("""{"tipo":"timer-ferma"}"""))
        assertTrue(notifiche.allNotifications.isEmpty())
        assertTrue(sveglie.scheduledAlarms.isEmpty())
        assertNull(MemoriaTimer(app).corrente)
        assertNull(shadowOf(app).nextStartedService)
    }

    @Test
    fun `quando l'app torna in primo piano l'avviso di fine va via`() {
        suona(timer())
        assertNotNull(notifiche.getNotification(Avvisi.ID_FINE))
        Robolectric.buildActivity(MainActivity::class.java).setup()
        assertNull(notifiche.getNotification(Avvisi.ID_FINE))
        assertTrue(JSONObject(esito()).getBoolean("avvisato"))
    }

    private fun avviaServizio(): ServiceController<ServizioVoce> =
        Robolectric.buildService(ServizioVoce::class.java, shadowOf(app).nextStartedService)
            .create().startCommand(0, 1)
}
