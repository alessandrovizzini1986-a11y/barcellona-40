package it.ironhorse.gym.file

import android.content.ClipData
import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import java.io.File

/**
 * Il foglio di condivisione di Android con un file dell'app. Il file sta nella cartella «condivisi» della cache,
 * l'unica che il FileProvider del manifest lascia vedere (res/xml/percorsi_file.xml), e chi lo riceve può solo
 * leggerlo, per il tempo della condivisione.
 */
object Condivisione {
    const val CARTELLA = "condivisi"
    private const val AUTORITA = ".file"

    /** Un file condiviso da più di così non serve più a nessuno: si toglie alla condivisione dopo. */
    private const val VECCHIO_MS = 60 * 60 * 1000L

    /** Scrive [file] nella cache e prepara il foglio di condivisione. Lancia se il file non si può scrivere. */
    fun foglio(contesto: Context, file: FileUtente, titolo: String?): Intent {
        val cartella = File(contesto.cacheDir, CARTELLA)
        cartella.mkdirs()
        val adesso = System.currentTimeMillis()
        cartella.listFiles()?.forEach { if (adesso - it.lastModified() > VECCHIO_MS) it.delete() }
        val copia = File(cartella, file.nome)
        copia.writeBytes(file.byte)

        val uri = FileProvider.getUriForFile(contesto, contesto.packageName + AUTORITA, copia)
        val invio = Intent(Intent.ACTION_SEND)
            .setType(file.mime)
            .putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        // il permesso di lettura viaggia con ClipData: è così che arriva, attraverso il foglio, all'app scelta
        invio.clipData = ClipData.newRawUri(file.nome, uri)
        if (titolo != null) invio.putExtra(Intent.EXTRA_TITLE, titolo).putExtra(Intent.EXTRA_SUBJECT, titolo)
        return Intent.createChooser(invio, titolo)
    }
}
