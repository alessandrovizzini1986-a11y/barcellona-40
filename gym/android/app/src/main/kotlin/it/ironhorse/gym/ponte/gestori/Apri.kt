package it.ironhorse.gym.ponte.gestori

import it.ironhorse.gym.apriFuori
import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.ponte.testo
import org.json.JSONObject

/** apri {url:string}: apre nel browser esterno. Solo https. */
object Apri : Gestore {
    override val tipo = "apri"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        val url = dati.testo("url") ?: return Risposta.errore("parametri")
        if (!url.startsWith("https://", ignoreCase = true)) return Risposta.errore("solo-https")
        return if (apriFuori(guscio.contesto, url)) Risposta.ok() else Risposta.errore("nessuna-app")
    }
}
