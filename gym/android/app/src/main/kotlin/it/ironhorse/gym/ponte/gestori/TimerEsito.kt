package it.ironhorse.gym.ponte.gestori

import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.ponte.testo
import it.ironhorse.gym.timer.MemoriaTimer
import org.json.JSONObject

/**
 * timer-esito {id} → {"ok":true,"avvisato":boolean,"alle":number}: avvisato è true se il nativo ha già avvisato
 * la fine di quel timer mentre l'app non era in primo piano; alle è il momento dell'avviso (epoch ms), 0 se non c'è
 * stato.
 */
object TimerEsito : Gestore {
    override val tipo = "timer-esito"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        val id = dati.testo("id") ?: return Risposta.errore("parametri")
        val alle = MemoriaTimer(guscio.contesto).avvisoDi(id)
        return Risposta.ok().put("avvisato", alle != null).put("alle", alle ?: 0L)
    }
}
