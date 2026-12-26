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
            val timer = memoria.corrente ?: return
            // una sveglia già partita quando arriva un timer nuovo, o timer-ferma, non conta più
            val sua = timer.id == intent.getStringExtra(Sveglia.EXTRA_ID) &&
                timer.fine == intent.getLongExtra(Sveglia.EXTRA_FINE, 0)
            if (!sua) return
            memoria.corrente = null
            Avvisi.togliContinua(app)
            if (Processo.inPrimoPiano) return

            val mostrata = Avvisi.mostraFine(app, timer)
            if (mostrata || timer.frase != null) memoria.registraAvviso(timer.id, System.currentTimeMillis())
            if (timer.frase != null) aVoce(app, timer, timer.frase)
        } catch (e: Exception) {
            Log.w(TAG, "sveglia: " + e.javaClass.simpleName)
        }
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
        const val SVEGLIO_MS = 20_000L
        const val TETTO_RECEIVER_MS = 8_000L
    }
}
