package it.ironhorse.gym.ponte.gestori

import android.util.Log
import it.ironhorse.gym.TAG
import it.ironhorse.gym.file.Condivisione
import it.ironhorse.gym.file.FileUtente
import it.ironhorse.gym.file.conFile
import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.ponte.testo
import org.json.JSONObject

/**
 * file-condividi {nome, mime, base64, titolo?}: apre il foglio di condivisione di Android con il file. La risposta
 * arriva quando il foglio sta per aprirsi, non quando il file è arrivato da qualche parte. Errori: "parametri",
 * "base64", "scrittura" (il file non si è potuto preparare).
 */
object FileCondividi : Gestore {
    override val tipo = "file-condividi"
    override val capacita = "file"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        val titolo = if (dati.isNull("titolo")) null else dati.testo("titolo") ?: return Risposta.errore("parametri")
        return conFile(dati) { apri(guscio, it, titolo?.ifBlank { null }) }
    }

    /** Prepara il file qui, sul thread del ponte, e apre il foglio dall'Activity. */
    fun apri(guscio: Guscio, file: FileUtente, titolo: String?): JSONObject = try {
        val foglio = Condivisione.foglio(guscio.contesto, file, titolo)
        guscio.suPrincipale { it.startActivity(foglio) }
        Risposta.ok()
    } catch (e: Exception) {
        Log.w(TAG, "file-condividi: " + e.javaClass.simpleName)
        Risposta.errore("scrittura")
    }
}
