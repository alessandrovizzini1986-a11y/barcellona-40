package it.ironhorse.gym.ponte.gestori

import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.voce.MotoreVoce
import org.json.JSONObject

/**
 * voce-stato {} → {"ok":true,"pronta":boolean,"italiano":boolean}: il motore c'è, e ha una voce italiana.
 * Risponde subito con lo stato di adesso: il motore parte con l'app e ci mette qualche istante, quindi una pagina
 * che riceve pronta false lo richiede più tardi (la domanda stessa lo fa ripartire, se si era fermato).
 */
object VoceStato : Gestore {
    override val tipo = "voce-stato"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        MotoreVoce.prepara(guscio.contesto)
        return Risposta.ok().put("pronta", MotoreVoce.pronta).put("italiano", MotoreVoce.italiano)
    }
}
