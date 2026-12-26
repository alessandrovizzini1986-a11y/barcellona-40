package it.ironhorse.gym.ponte.gestori

import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.voce.MotoreVoce
import org.json.JSONObject

/** voce-zitta {}: ferma la frase in corso e ridà l'audio alle altre app. */
object VoceZitta : Gestore {
    override val tipo = "voce-zitta"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        MotoreVoce.zitta()
        return Risposta.ok()
    }
}
