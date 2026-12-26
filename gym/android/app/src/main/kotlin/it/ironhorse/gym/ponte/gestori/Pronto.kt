package it.ironhorse.gym.ponte.gestori

import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import org.json.JSONObject

/** pronto {}: l'app web ha finito l'avvio. Via lo splash, e parte l'azione rimasta in attesa. */
object Pronto : Gestore {
    override val tipo = "pronto"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        guscio.suPrincipale { it.webPronta() }
        return Risposta.ok()
    }
}
