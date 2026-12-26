package it.ironhorse.gym.ponte.gestori

import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.timer.Avvisi
import it.ironhorse.gym.timer.MemoriaTimer
import it.ironhorse.gym.timer.Sveglia
import org.json.JSONObject

/** timer-ferma {}: annulla la sveglia e toglie la notifica continua. */
object TimerFerma : Gestore {
    override val tipo = "timer-ferma"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        val contesto = guscio.contesto
        MemoriaTimer.unoAllaVolta {
            MemoriaTimer(contesto).corrente = null
            Sveglia.annulla(contesto)
            Avvisi.togliContinua(contesto)
        }
        return Risposta.ok()
    }
}
