package it.ironhorse.gym.voce

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import androidx.annotation.VisibleForTesting
import it.ironhorse.gym.TAG
import java.util.Locale

/**
 * La voce dell'app: il TextToSpeech del telefono in italiano, avviato una volta e tenuto pronto finché vive il
 * processo. Mentre parla chiede l'audio «con abbassamento» (la musica delle altre app scende, non si ferma) e lo
 * rilascia a frase finita, comunque finisca: detta, interrotta, fallita o mai partita. Una frase nuova interrompe
 * la precedente. Chi chiama può stare su qualunque thread e non aspetta mai; lo stato si tocca solo su quello
 * principale.
 */
object MotoreVoce {
    private enum class Fase { SPENTO, AVVIO, PRONTO }

    private class Frase(
        val contesto: Context, val testo: String, val volume: Float, val velocita: Float, val allaFine: () -> Unit,
    ) {
        val id = "ih-" + ++contatore
        var riprovata = false
        val tetto = Runnable { chiudi(this, ferma = true) }
    }

    private const val VELOCITA_MIN = 0.5f
    private const val VELOCITA_MAX = 2f

    /** Un motore che in questo tempo non ha risposto all'avvio vale come uno che non c'è. */
    private const val TETTO_AVVIO_MS = 10_000L

    /** Dopo un avvio fallito non si riprova subito: la pagina chiede lo stato della voce a ogni tocco. */
    private const val RIPROVA_DOPO_MS = 30_000L

    // Il tetto di una frase: l'avvio del motore, più il tempo di dirla con largo margine. Passato quello la frase
    // si chiude d'ufficio, perché la musica non resti bassa se il motore non avvisa di aver finito.
    private const val TETTO_BASE_MS = 8_000L
    private const val TETTO_PER_CARATTERE_MS = 150L

    private val principale = Handler(Looper.getMainLooper())

    // «Guida vocale»: usa il volume dei contenuti, e per Android è una voce che passa sopra la musica.
    private val attributi: AudioAttributes by lazy {
        AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()
    }
    private val richiestaAudio: AudioFocusRequest by lazy {
        AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attributi).build()
    }

    @Volatile
    private var fase = Fase.SPENTO

    /** Il motore è pronto a parlare adesso? */
    val pronta: Boolean get() = fase == Fase.PRONTO

    /** Il motore ha una voce italiana? (false finché non è pronto) */
    @Volatile
    var italiano = false
        private set

    // Da qui in giù: solo thread principale.
    private var tts: TextToSpeech? = null
    private var giro = 0            // quale avvio è quello buono: l'esito in ritardo di un motore buttato non conta
    private var fermoFinoA = 0L     // dopo un avvio fallito: prima di questo momento non si riprova
    private var contatore = 0

    @SuppressLint("StaticFieldLeak")   // il contesto dentro la frase è quello d'applicazione, che vive quanto il processo
    private var frase: Frase? = null   // quella in corso, o quella che aspetta il motore

    /** Avvia il motore, se non c'è già. L'esito si legge poi in [pronta] e [italiano]. */
    fun prepara(contesto: Context) {
        val app = contesto.applicationContext
        principale.post { avvia(app) }
    }

    /**
     * Dice [testo] ([volume] 0..1, [velocita] 1 = normale). Se il motore non è ancora partito lo avvia e parla
     * appena può. [allaFine] arriva una volta sola, sul thread principale, comunque vada a finire e mai dopo
     * [tettoMs] (senza, il tetto si calcola dalla lunghezza della frase).
     */
    fun parla(
        contesto: Context, testo: String, volume: Float, velocita: Float, tettoMs: Long? = null,
        allaFine: () -> Unit = {},
    ) {
        val app = contesto.applicationContext
        principale.post {
            val nuova = Frase(app, testo, volume.coerceIn(0f, 1f), velocita.coerceIn(VELOCITA_MIN, VELOCITA_MAX), allaFine)
            frase?.let { chiudi(it, tieniAudio = true) }   // la precedente finisce qui: l'audio passa alla nuova
            frase = nuova
            principale.postDelayed(
                nuova.tetto,
                tettoMs ?: (TETTO_BASE_MS + (testo.length * TETTO_PER_CARATTERE_MS / nuova.velocita).toLong()),
            )
            when (fase) {
                Fase.PRONTO -> pronuncia(nuova)
                Fase.AVVIO -> Unit            // la dice avviato()
                Fase.SPENTO -> avviaPer(nuova)
            }
        }
    }

    /** Ferma la frase in corso, o quella che aspetta il motore. */
    fun zitta() {
        principale.post { frase?.let { chiudi(it, ferma = true) } }
    }

    /** Solo per i test: l'oggetto vive quanto il processo, e fra un test e l'altro deve tornare com'era all'avvio. */
    @VisibleForTesting
    fun azzera() {
        frase?.let { chiudi(it) }
        spegni()
        fermoFinoA = 0
    }

    private fun avvia(contesto: Context) {
        if (fase != Fase.SPENTO || SystemClock.elapsedRealtime() < fermoFinoA) return
        fase = Fase.AVVIO
        val questo = ++giro
        principale.postDelayed({ if (questo == giro) avviato(TextToSpeech.ERROR) }, TETTO_AVVIO_MS)
        try {
            // L'esito può arrivare già dentro il costruttore (sul telefono non c'è un motore): per questo passa
            // dalla coda, quando tts è assegnato.
            tts = TextToSpeech(contesto) { esito -> principale.post { if (questo == giro) avviato(esito) } }
        } catch (e: Exception) {
            Log.w(TAG, "voce, avvio: " + e.javaClass.simpleName)
            avviato(TextToSpeech.ERROR)
        }
    }

    /** Avvia il motore per una frase che lo aspetta; se non si può (ha appena fallito) la frase finisce qui. */
    private fun avviaPer(f: Frase) {
        avvia(f.contesto)
        if (fase == Fase.SPENTO) chiudi(f)
    }

    private fun avviato(esito: Int) {
        if (fase != Fase.AVVIO) return   // Android ripete l'esito quando si ricollega al motore: vale il primo
        val motore = tts
        val pronto = esito == TextToSpeech.SUCCESS && motore != null && try {
            motore.setAudioAttributes(attributi)
            motore.setOnUtteranceProgressListener(ascolto)
            italiano = motore.setLanguage(Locale.ITALY) >= TextToSpeech.LANG_AVAILABLE
            true
        } catch (e: Exception) {
            Log.w(TAG, "voce, motore: " + e.javaClass.simpleName)
            false
        }
        if (pronto) {
            fase = Fase.PRONTO
        } else {
            spegni()
            fermoFinoA = SystemClock.elapsedRealtime() + RIPROVA_DOPO_MS
        }
        frase?.let { if (pronto) pronuncia(it) else chiudi(it) }
    }

    private fun spegni() {
        sicuro("spegni") { tts?.shutdown() }
        tts = null
        giro++
        italiano = false
        fase = Fase.SPENTO
    }

    private fun pronuncia(f: Frase) {
        val esito = try {
            // Se l'audio viene negato (capita durante una telefonata) la frase si dice lo stesso.
            audio(f.contesto).requestAudioFocus(richiestaAudio)
            val motore = tts!!
            motore.setSpeechRate(f.velocita)
            val parametri = Bundle().apply { putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, f.volume) }
            motore.speak(f.testo, TextToSpeech.QUEUE_FLUSH, parametri, f.id)
        } catch (e: Exception) {
            Log.w(TAG, "voce, frase: " + e.javaClass.simpleName)
            TextToSpeech.ERROR
        }
        if (esito == TextToSpeech.SUCCESS) return
        // Il motore non risponde più (Android può averlo chiuso mentre l'app era in background): si rifà da capo
        // e si riprova, una volta sola.
        spegni()
        if (f.riprovata) {
            chiudi(f)
        } else {
            f.riprovata = true
            avviaPer(f)
        }
    }

    /**
     * Fine di una frase, comunque sia andata: via il tetto, l'audio torna alle altre app, e chi aspettava lo sa.
     * Vale una volta sola per frase.
     */
    private fun chiudi(f: Frase, ferma: Boolean = false, tieniAudio: Boolean = false) {
        if (frase !== f) return
        frase = null
        principale.removeCallbacks(f.tetto)
        if (ferma) sicuro("stop") { tts?.stop() }
        if (!tieniAudio) sicuro("audio") { audio(f.contesto).abandonAudioFocusRequest(richiestaAudio) }
        sicuro("allaFine") { f.allaFine() }
    }

    /** Il motore ha chiuso una frase: detta, fallita o interrotta. Arriva da un suo thread. */
    private fun finita(id: String?) {
        principale.post { frase?.takeIf { it.id == id }?.let { chiudi(it) } }
    }

    private val ascolto = object : UtteranceProgressListener() {
        override fun onStart(utteranceId: String?) = Unit
        override fun onDone(utteranceId: String?) = finita(utteranceId)

        @Deprecated("Android lo chiama ancora sui motori vecchi")
        override fun onError(utteranceId: String?) = finita(utteranceId)
        override fun onStop(utteranceId: String?, interrupted: Boolean) = finita(utteranceId)
    }

    private fun audio(contesto: Context): AudioManager = contesto.getSystemService(AudioManager::class.java)

    private inline fun sicuro(cosa: String, azione: () -> Unit) {
        try {
            azione()
        } catch (e: Exception) {
            Log.w(TAG, "voce, $cosa: " + e.javaClass.simpleName)
        }
    }
}
