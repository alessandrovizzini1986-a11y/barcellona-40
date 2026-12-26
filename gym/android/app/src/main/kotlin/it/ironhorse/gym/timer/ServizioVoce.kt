package it.ironhorse.gym.timer

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.ServiceCompat
import it.ironhorse.gym.Processo
import it.ironhorse.gym.R
import it.ironhorse.gym.TAG
import it.ironhorse.gym.voce.MotoreVoce

/**
 * Dice la frase di fine timer quando l'app non è in primo piano. È un servizio in primo piano di tipo «riproduzione
 * audio» che dura quanto la frase: tiene vivo il processo finché il motore della voce parte e finisce, e da
 * Android 15 è la condizione per poter abbassare la musica delle altre app senza essere l'app aperta. Lo avvia
 * [RicevitoreSveglia]; la sua notifica è l'avviso di fine già mostrato, che alla fine resta dov'è.
 */
class ServizioVoce : Service() {

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val timer = DatiTimer.daTesto(intent?.getStringExtra(EXTRA_TIMER))
        // Chi parte con startForegroundService deve chiamare startForeground entro pochi secondi, qualunque cosa
        // succeda dopo: altrimenti Android chiude l'app.
        try {
            val dati = timer?.let { Avvisi.fine(it) }
                ?: Avvisi.Dati(Avvisi.CANALE_FINE, getString(R.string.app_nome), "")
            val tipo = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0
            ServiceCompat.startForeground(this, Avvisi.ID_FINE, Avvisi.notifica(this, dati), tipo)
        } catch (e: Exception) {
            // primo piano negato: finché il servizio vive la frase si dice lo stesso
            Log.w(TAG, "servizio voce: " + e.javaClass.simpleName)
        }
        val frase = timer?.frase
        if (timer != null && frase != null) {
            MotoreVoce.parla(this, frase, timer.volume, timer.velocita) { chiudi(startId, lasciaAvviso = true) }
        } else {
            chiudi(startId, lasciaAvviso = false)
        }
        return START_NOT_STICKY
    }

    /** L'avviso resta finché l'utente non torna nell'app; se c'è già tornato va via col servizio. */
    private fun chiudi(startId: Int, lasciaAvviso: Boolean) {
        try {
            val resta = lasciaAvviso && !Processo.inPrimoPiano
            ServiceCompat.stopForeground(
                this, if (resta) ServiceCompat.STOP_FOREGROUND_DETACH else ServiceCompat.STOP_FOREGROUND_REMOVE,
            )
        } catch (e: Exception) {
            Log.w(TAG, "servizio voce, fine: " + e.javaClass.simpleName)
        }
        stopSelf(startId)
    }

    companion object {
        private const val EXTRA_TIMER = "timer"

        fun intent(contesto: Context, timer: DatiTimer): Intent =
            Intent(contesto, ServizioVoce::class.java).putExtra(EXTRA_TIMER, timer.comeTesto())
    }
}
