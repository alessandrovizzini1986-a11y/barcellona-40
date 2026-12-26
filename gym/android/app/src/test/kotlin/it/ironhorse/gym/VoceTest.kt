package it.ironhorse.gym

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Bundle
import android.os.Looper
import android.speech.tts.TextToSpeech
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Ponte
import it.ironhorse.gym.voce.MotoreVoce
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadows.ShadowTextToSpeech
import org.robolectric.util.ReflectionHelpers
import java.time.Duration
import java.util.Locale

/** Un motore che può rifiutare le prossime frasi, come quando Android lo ha chiuso alle spalle dell'app. */
@Implements(TextToSpeech::class)
class MotoreCheSiRompe : ShadowTextToSpeech() {
    @Implementation
    public override fun speak(text: CharSequence, queueMode: Int, params: Bundle?, utteranceId: String?): Int {
        if (rifiuti > 0) {
            rifiuti--
            return TextToSpeech.ERROR
        }
        return super.speak(text, queueMode, params, utteranceId)
    }

    companion object {
        var rifiuti = 0
    }
}

/** La voce: il motore finto di Robolectric al posto di quello del telefono. Solo frasi finte. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [26, 31, 35, 36], shadows = [MotoreCheSiRompe::class])
class VoceTest {
    private val app: Context get() = RuntimeEnvironment.getApplication()
    private val guscio = object : Guscio {
        override val contesto: Context get() = app
        override fun suPrincipale(azione: (MainActivity) -> Unit) = Unit
        override fun evento(dettaglio: JSONObject) = Unit
    }
    private val ponte = Ponte(guscio, "126.0", { true })
    private val coda get() = shadowOf(Looper.getMainLooper())
    private fun attesa() = coda.idle()
    private fun tts(): TextToSpeech = ShadowTextToSpeech.getLastTextToSpeechInstance()
    private fun motore(): ShadowTextToSpeech = shadowOf(tts())
    private fun audio() = shadowOf(app.getSystemService(AudioManager::class.java))
    /** I parametri che TextToSpeech tiene per il motore: la velocità ci sta come percentuale, sotto "rate". */
    private fun parametri(): Bundle = ReflectionHelpers.getField(tts(), "mParams")

    /** Il motore parte e risponde [esito], come fa Android qualche istante dopo la richiesta. */
    private fun avviaMotore(esito: Int = TextToSpeech.SUCCESS, italiano: Boolean = true) {
        if (italiano) ShadowTextToSpeech.addLanguageAvailability(Locale.ITALY)
        MotoreVoce.prepara(app)
        attesa()
        motore().onInitListener.onInit(esito)
        attesa()
    }

    @Before
    fun daCapo() {
        MotoreVoce.azzera()
        MotoreCheSiRompe.rifiuti = 0
    }

    @After
    fun pulizia() = MotoreVoce.azzera()

    @Test
    fun `voce-stato dice se il motore e pronto e se ha l'italiano`() {
        // la domanda mette in moto il motore, che si sta ancora avviando: la risposta arriva subito lo stesso
        assertEquals("""{"ok":true,"pronta":false,"italiano":false}""", ponte.invia("""{"tipo":"voce-stato"}"""))
        attesa()
        ShadowTextToSpeech.addLanguageAvailability(Locale.ITALY)
        motore().onInitListener.onInit(TextToSpeech.SUCCESS)
        attesa()
        assertEquals("""{"ok":true,"pronta":true,"italiano":true}""", ponte.invia("""{"tipo":"voce-stato"}"""))
        assertEquals(Locale.ITALY, motore().currentLanguage)
    }

    @Test
    fun `il motore parte con l'app, prima che la pagina lo chieda`() {
        Robolectric.buildActivity(MainActivity::class.java).setup()
        ShadowTextToSpeech.addLanguageAvailability(Locale.ITALY)
        motore().onInitListener.onInit(TextToSpeech.SUCCESS)
        attesa()
        assertEquals("""{"ok":true,"pronta":true,"italiano":true}""", ponte.invia("""{"tipo":"voce-stato"}"""))
    }

    @Test
    fun `senza voce italiana il motore e pronto ma lo dice`() {
        avviaMotore(italiano = false)
        assertEquals("""{"ok":true,"pronta":true,"italiano":false}""", ponte.invia("""{"tipo":"voce-stato"}"""))
    }

    @Test
    fun `il motore si avvia una volta sola e resta pronto`() {
        avviaMotore()
        val primo = tts()
        MotoreVoce.prepara(app)
        ponte.invia("""{"tipo":"voce-stato"}""")
        ponte.invia("""{"tipo":"voce","testo":"Vai","volume":0.8,"velocita":1}""")
        ponte.invia("""{"tipo":"voce","testo":"Ancora","volume":0.8,"velocita":1}""")
        attesa()
        assertSame(primo, tts())
        assertFalse(motore().isShutdown)
        assertEquals(listOf("Vai", "Ancora"), motore().spokenTextList)
    }

    @Test
    fun `dopo un avvio fallito chiedere lo stato a ogni tocco non rimette in moto il motore, piu tardi si`() {
        avviaMotore(esito = TextToSpeech.ERROR)
        val fallito = tts()
        assertTrue(motore().isShutdown)
        repeat(20) {
            assertEquals("""{"ok":true,"pronta":false,"italiano":false}""", ponte.invia("""{"tipo":"voce-stato"}"""))
            attesa()
        }
        assertSame(fallito, tts())

        coda.idleFor(Duration.ofSeconds(31))
        ponte.invia("""{"tipo":"voce-stato"}""")
        attesa()
        assertTrue(tts() !== fallito)
        motore().onInitListener.onInit(TextToSpeech.SUCCESS)
        attesa()
        assertTrue(JSONObject(ponte.invia("""{"tipo":"voce-stato"}""")).getBoolean("pronta"))
    }

    @Test
    fun `un motore che non risponde all'avvio vale come uno che non c'e`() {
        MotoreVoce.prepara(app)
        attesa()
        coda.idleFor(Duration.ofSeconds(9))
        assertFalse(motore().isShutdown)
        coda.idleFor(Duration.ofSeconds(2))
        assertTrue(motore().isShutdown)
        // la sua risposta in ritardo non conta più
        motore().onInitListener.onInit(TextToSpeech.SUCCESS)
        attesa()
        assertFalse(MotoreVoce.pronta)
    }

    @Test
    fun `voce parla col volume e la velocita del messaggio, abbassando la musica finche parla`() {
        avviaMotore()
        assertEquals("""{"ok":true}""", ponte.invia("""{"tipo":"voce","testo":"Recupero finito","volume":0.35,"velocita":1.25}"""))
        coda.runOneTask()   // la frase parte; il motore finto non ha ancora detto di aver finito

        assertEquals("Recupero finito", motore().lastSpokenText)
        assertEquals(TextToSpeech.QUEUE_FLUSH, motore().queueMode)
        assertEquals(0.35f, ShadowTextToSpeech.getLastParams()!!.getFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME), 0.001f)
        assertEquals(125, parametri().getInt("rate"))
        val richiesta = audio().lastAudioFocusRequest.audioFocusRequest
        assertEquals(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK, richiesta.focusGain)
        assertEquals(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE, richiesta.audioAttributes.usage)
        assertEquals(AudioAttributes.CONTENT_TYPE_SPEECH, richiesta.audioAttributes.contentType)
        assertNull("la musica resta bassa finché la frase non finisce", audio().lastAbandonedAudioFocusRequest)

        attesa()   // frase finita
        assertSame(richiesta, audio().lastAbandonedAudioFocusRequest)
    }

    @Test
    fun `volume e velocita fuori scala rientrano nei limiti`() {
        avviaMotore()
        ponte.invia("""{"tipo":"voce","testo":"Piano","volume":7,"velocita":0.01}""")
        attesa()
        assertEquals(1f, ShadowTextToSpeech.getLastParams()!!.getFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME), 0.001f)
        assertEquals(50, parametri().getInt("rate"))
    }

    @Test
    fun `una frase nuova interrompe la precedente e la musica risale una volta sola, alla fine`() {
        avviaMotore()
        val finite = mutableListOf<String>()
        var rilasciataTroppoPresto = false
        MotoreVoce.parla(app, "Prima frase", 1f, 1f) {
            finite += "prima"
            rilasciataTroppoPresto = audio().lastAbandonedAudioFocusRequest != null
        }
        MotoreVoce.parla(app, "Seconda frase", 1f, 1f) { finite += "seconda" }
        attesa()
        assertEquals(listOf("Prima frase", "Seconda frase"), motore().spokenTextList)
        assertEquals(TextToSpeech.QUEUE_FLUSH, motore().queueMode)
        assertEquals(listOf("prima", "seconda"), finite)
        assertFalse(rilasciataTroppoPresto)
        assertNotNull(audio().lastAbandonedAudioFocusRequest)
    }

    @Test
    fun `l'avviso di fine di una frase vecchia non chiude quella in corso`() {
        avviaMotore()
        var finita = 0
        MotoreVoce.parla(app, "Frase in corso", 1f, 1f) { finita++ }
        coda.runOneTask()   // la frase parte
        // il motore avvisa, in ritardo, che ha interrotto una frase di prima
        motore().utteranceProgressListener.onStop("una-frase-di-prima", true)
        coda.runOneTask()   // il motore finto dice «iniziata»
        coda.runOneTask()   // arriva l'avviso in ritardo
        assertEquals(0, finita)
        assertNull(audio().lastAbandonedAudioFocusRequest)
        attesa()
        assertEquals(1, finita)
    }

    @Test
    fun `voce-zitta ferma la frase e ridà l'audio`() {
        avviaMotore()
        var finita = 0
        MotoreVoce.parla(app, "Una frase lunga", 1f, 1f) { finita++ }
        coda.runOneTask()
        assertEquals("""{"ok":true}""", ponte.invia("""{"tipo":"voce-zitta"}"""))
        attesa()
        assertTrue(motore().isStopped)
        assertNotNull(audio().lastAbandonedAudioFocusRequest)
        assertEquals(1, finita)
        // zitta senza niente in corso non fa danni
        assertEquals("""{"ok":true}""", ponte.invia("""{"tipo":"voce-zitta"}"""))
        attesa()
    }

    @Test
    fun `senza motore voce risponde voce-non-pronta, e chi aspettava la frase lo sa`() {
        // motore ancora in avvio
        assertEquals("""{"ok":false,"errore":"voce-non-pronta"}""", ponte.invia("""{"tipo":"voce","testo":"Vai","volume":1,"velocita":1}"""))
        attesa()
        motore().onInitListener.onInit(TextToSpeech.ERROR)
        attesa()
        assertTrue(motore().isShutdown)
        assertEquals("""{"ok":true,"pronta":false,"italiano":false}""", ponte.invia("""{"tipo":"voce-stato"}"""))
        assertEquals("""{"ok":false,"errore":"voce-non-pronta"}""", ponte.invia("""{"tipo":"voce","testo":"Vai","volume":1,"velocita":1}"""))

        // chi chiede una frase a un motore che ha appena fallito lo sa subito, senza un altro giro a vuoto
        val fallito = tts()
        var finita = 0
        MotoreVoce.parla(app, "Frase senza motore", 1f, 1f) { finita++ }
        attesa()
        assertEquals(1, finita)
        assertSame(fallito, tts())
        assertTrue(motore().spokenTextList.isEmpty())
    }

    @Test
    fun `la frase chiesta mentre il motore si avvia parte appena e pronto`() {
        var finita = 0
        MotoreVoce.parla(app, "Recupero finito", 0.8f, 1f) { finita++ }
        attesa()
        assertEquals(0, finita)
        ShadowTextToSpeech.addLanguageAvailability(Locale.ITALY)
        motore().onInitListener.onInit(TextToSpeech.SUCCESS)
        attesa()
        assertEquals("Recupero finito", motore().lastSpokenText)
        assertEquals(1, finita)
    }

    @Test
    fun `se il motore non risponde il tetto chiude la frase e la musica risale`() {
        var finita = 0
        MotoreVoce.parla(app, "Frase mai detta", 1f, 1f, tettoMs = 8_000) { finita++ }
        attesa()
        coda.idleFor(Duration.ofMillis(7_900))
        assertEquals(0, finita)
        coda.idleFor(Duration.ofMillis(200))
        assertEquals(1, finita)
        assertNotNull(audio().lastAbandonedAudioFocusRequest)
        // il motore arriva tardi: una frase in ritardo è peggio del silenzio
        motore().onInitListener.onInit(TextToSpeech.SUCCESS)
        attesa()
        assertTrue(motore().spokenTextList.isEmpty())
        assertEquals(1, finita)
    }

    @Test
    fun `se il motore e stato chiuso alle spalle dell'app si rifa e la frase si dice lo stesso`() {
        avviaMotore()
        val vecchio = tts()
        var finita = 0
        MotoreCheSiRompe.rifiuti = 1
        MotoreVoce.parla(app, "Recupero finito", 1f, 1f) { finita++ }
        attesa()
        assertTrue(shadowOf(vecchio).isShutdown)
        assertTrue(tts() !== vecchio)
        assertEquals(0, finita)
        motore().onInitListener.onInit(TextToSpeech.SUCCESS)
        attesa()
        assertEquals("Recupero finito", motore().lastSpokenText)
        assertEquals(1, finita)
    }

    @Test
    fun `un motore che rifiuta due volte non fa girare a vuoto`() {
        avviaMotore()
        var finita = 0
        MotoreCheSiRompe.rifiuti = 2
        MotoreVoce.parla(app, "Recupero finito", 1f, 1f) { finita++ }
        attesa()
        motore().onInitListener.onInit(TextToSpeech.SUCCESS)
        attesa()
        assertEquals(1, finita)
        assertNotNull(audio().lastAbandonedAudioFocusRequest)
        assertFalse(MotoreVoce.pronta)
    }

    @Test
    fun `voce rifiuta i parametri sbagliati`() {
        avviaMotore()
        for (rotto in listOf(
            """{"tipo":"voce"}""",
            """{"tipo":"voce","testo":"   ","volume":1,"velocita":1}""",
            """{"tipo":"voce","testo":7,"volume":1,"velocita":1}""",
            """{"tipo":"voce","testo":"Vai","velocita":1}""",
            """{"tipo":"voce","testo":"Vai","volume":"alto","velocita":1}""",
            """{"tipo":"voce","testo":"Vai","volume":1}""",
        )) {
            assertEquals(rotto, """{"ok":false,"errore":"parametri"}""", ponte.invia(rotto))
        }
        attesa()
        assertTrue(motore().spokenTextList.isEmpty())
    }
}
