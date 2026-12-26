package it.ironhorse.gym.timer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import android.util.Log
import androidx.core.content.ContextCompat
import it.ironhorse.gym.Processo
import it.ironhorse.gym.TAG
import it.ironhorse.gym.voce.MotoreVoce

/**
 * La sveglia di fine timer. Toglie il conto alla rovescia; se l'app è in primo piano si ferma lì (suono,
 * vibrazione e voce li fa la pagina). Altrimenti avvisa con una notifica, se lo ricorda per timer-esito e, se c'è
 * una frase, la dice a voce. Qualunque cosa vada storta con la voce, la notifica col suo suono è già partita.
 */
class RicevitoreSveglia : BroadcastReceiver() {

    override fun onReceive(contesto: Context, intent: Intent) {
        try {
            val app = contesto.applicationContext
            val memoria = MemoriaTimer(app)
            val timer = MemoriaTimer.unoAllaVolta { scaduto(app, memoria, intent) } ?: return
            if (Processo.inPrimoPiano) return

            val mostrata = Avvisi.mostraFine(app, timer)
            if (mostrata || timer.frase != null) memoria.registraAvviso(timer.id, System.currentTimeMillis())
            if (timer.frase != null) aVoce(app, timer, timer.frase)
        } catch (e: Exception) {
            Log.w(TAG, "sveglia: " + e.javaClass.simpleName)
        }
    }

    /**
     * Il timer di cui questa sveglia segna la fine, tolto dalla memoria e dal conto alla rovescia; null se la sveglia
     * non conta. Dentro [MemoriaTimer.unoAllaVolta].
     */
    private fun scaduto(app: Context, memoria: MemoriaTimer, intent: Intent): DatiTimer? {
        val timer = memoria.corrente ?: return null
        // una sveglia già partita quando arriva un timer nuovo, o timer-ferma, non conta più
        val sua = timer.id == intent.getStringExtra(Sveglia.EXTRA_ID) &&
            timer.fine == intent.getLongExtra(Sveglia.EXTRA_FINE, 0)
        // Nemmeno una sveglia in anticipo: Android non le consegna mai prima del tempo, quindi è quella del timer
        // di prima, partita mentre il timer nuovo le aveva già cambiato i dati (per Android è la stessa sveglia) e
        // non l'aveva ancora riprogrammata. Quella vera arriva alla sua ora.
        if (!sua || System.currentTimeMillis() < timer.fine - ANTICIPO_MS) return null
        memoria.corrente = null
        Avvisi.togliContinua(app)
        return timer
    }

    private fun aVoce(contesto: Context, timer: DatiTimer, frase: String) {
        // La sveglia tiene sveglio il telefono solo finché dura onReceive: alla frase servono alcuni secondi in più.
        try {
            contesto.getSystemService(PowerManager::class.java)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ironhorse:voce").acquire(SVEGLIO_MS)
        } catch (e: Exception) {
            Log.w(TAG, "sveglia, telefono sveglio: " + e.javaClass.simpleName)
        }
        try {
            ContextCompat.startForegroundService(contesto, ServizioVoce.intent(contesto, timer))
        } catch (e: Exception) {
            // Da Android 12 un servizio parte dal background solo dopo una sveglia esatta: se quella non era
            // permessa si parla da qui, per il poco tempo che Android lascia a un receiver.
            Log.w(TAG, "sveglia, servizio: " + e.javaClass.simpleName)
            val attesa: PendingResult? = goAsync()
            MotoreVoce.parla(contesto, frase, timer.volume, timer.velocita, TETTO_RECEIVER_MS) { attesa?.finish() }
        }
    }

    private companion object {
        /** Quanto prima della fine una sveglia vale ancora come «arrivata alla sua ora». */
        const val ANTICIPO_MS = 1_000L
        const val SVEGLIO_MS = 20_000L
        const val TETTO_RECEIVER_MS = 8_000L
    }
}
