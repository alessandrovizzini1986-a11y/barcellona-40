package it.ironhorse.gym.ponte.gestori

import android.os.Build
import android.util.Log
import it.ironhorse.gym.TAG
import it.ironhorse.gym.file.Scaricati
import it.ironhorse.gym.file.conFile
import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import org.json.JSONObject

/**
 * file-salva {nome, mime, base64} → {"ok":true,"dove":"Download"}: salva nella cartella Download del telefono.
 * Su Android 8 e 9 scrivere lì vorrebbe il permesso su tutta la memoria: si apre invece il foglio di condivisione,
 * e la risposta lo dice con "dove":"condivisione". Errori: "parametri", "base64", "scrittura".
 */
object FileSalva : Gestore {
    override val tipo = "file-salva"
    override val capacita = "file"

    const val DOWNLOAD = "Download"
    const val CONDIVISIONE = "condivisione"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject = conFile(dati) { file ->
        if (Build.VERSION.SDK_INT >= 29) {
            try {
                Scaricati.salva(guscio.contesto, file)
                Risposta.ok().put("dove", DOWNLOAD)
            } catch (e: Exception) {
                Log.w(TAG, "file-salva: " + e.javaClass.simpleName)
                Risposta.errore("scrittura")
            }
        } else {
            FileCondividi.apri(guscio, file, null).also { if (it.optBoolean("ok")) it.put("dove", CONDIVISIONE) }
        }
    }
}
