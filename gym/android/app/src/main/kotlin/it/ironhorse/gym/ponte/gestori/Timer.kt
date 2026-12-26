package it.ironhorse.gym.ponte.gestori

import android.util.Log
import it.ironhorse.gym.TAG
import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.timer.Avvisi
import it.ironhorse.gym.timer.DatiTimer
import it.ironhorse.gym.timer.MemoriaTimer
import it.ironhorse.gym.timer.Sveglia
import org.json.JSONObject

/**
 * timer {id, fine, tot, titolo, testo, fineTitolo, fineTesto, frase?, volume?, velocita?}: sostituisce il timer
 * precedente. Mostra la notifica continua col conto alla rovescia e programma la sveglia di fine; al resto pensa
 * [it.ironhorse.gym.timer.RicevitoreSveglia]. Senza il permesso delle notifiche la sveglia resta comunque.
 */
object Timer : Gestore {
    override val tipo = "timer"
    override val capacita = "timer"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        val timer = DatiTimer.da(dati) ?: return Risposta.errore("parametri")
        val contesto = guscio.contesto
        val memoria = MemoriaTimer(contesto)
        memoria.corrente = timer   // prima della sveglia: se la fine è già passata suona subito, e lo cerca qui
        try {
            Sveglia.programma(contesto, timer)
        } catch (e: Exception) {
            Log.w(TAG, "timer, sveglia: " + e.javaClass.simpleName)
            memoria.corrente = null
            return Risposta.errore("sveglia")
        }
        Avvisi.mostraContinua(contesto, timer)
        return Risposta.ok()
    }
}
