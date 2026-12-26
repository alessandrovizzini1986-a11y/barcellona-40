package it.ironhorse.gym.ponte.gestori

import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.ponte.numero
import it.ironhorse.gym.ponte.testo
import it.ironhorse.gym.voce.MotoreVoce
import org.json.JSONObject

/**
 * voce {testo:string, volume:number 0..1, velocita:number}: dice la frase in italiano abbassando la musica delle
 * altre app. Una frase nuova interrompe la precedente. Errore "voce-non-pronta" se il motore non c'è (o non ha
 * ancora finito di avviarsi: in quel caso lo si avvia per la frase dopo).
 */
object Voce : Gestore {
    override val tipo = "voce"
    override val capacita = "voce"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        val testo = dati.testo("testo")?.takeIf { it.isNotBlank() } ?: return Risposta.errore("parametri")
        val volume = dati.numero("volume") ?: return Risposta.errore("parametri")
        val velocita = dati.numero("velocita") ?: return Risposta.errore("parametri")
        if (!MotoreVoce.pronta) {
            MotoreVoce.prepara(guscio.contesto)
            return Risposta.errore("voce-non-pronta")
        }
        MotoreVoce.parla(guscio.contesto, testo, volume.toFloat(), velocita.toFloat())
        return Risposta.ok()
    }
}
