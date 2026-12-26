package it.ironhorse.gym.ponte.gestori

import android.content.pm.PackageManager
import android.print.PrintManager
import it.ironhorse.gym.file.FileUtente
import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.ponte.testo
import org.json.JSONObject

/**
 * stampa {nome:string}: stampa la pagina corrente, o la salva in PDF, con la finestra di stampa di Android.
 * [nome] è il nome del lavoro di stampa, cioè quello proposto per il PDF. Errore "senza-stampa" sui telefoni che
 * non hanno il servizio di stampa.
 */
object Stampa : Gestore {
    override val tipo = "stampa"
    override val capacita = "stampa"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        val nome = FileUtente.nomePulito(dati.testo("nome") ?: return Risposta.errore("parametri"))
        if (!guscio.contesto.packageManager.hasSystemFeature(PackageManager.FEATURE_PRINTING)) {
            return Risposta.errore("senza-stampa")
        }
        guscio.suPrincipale { attivita ->
            val web = attivita.web ?: return@suPrincipale
            // il gestore di stampa va chiesto all'Activity: a un altro contesto Android rifiuta la stampa
            attivita.getSystemService(PrintManager::class.java)?.print(nome, web.createPrintDocumentAdapter(nome), null)
        }
        return Risposta.ok()
    }
}
