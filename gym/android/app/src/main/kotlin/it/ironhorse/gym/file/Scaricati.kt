package it.ironhorse.gym.file

import android.content.ContentValues
import android.content.Context
import android.os.Environment
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import java.io.IOException

/** La cartella Download del telefono, da Android 10: ci si scrive attraverso MediaStore, senza chiedere permessi. */
object Scaricati {

    /**
     * Salva [file] in Download. Finché non è scritto tutto resta «in sospeso» (le altre app non lo vedono), e se
     * la scrittura si rompe sparisce: mai un mezzo file. Se il nome c'è già, Android ne aggiunge uno numerato.
     * Lancia se non riesce.
     */
    @RequiresApi(29)
    fun salva(contesto: Context, file: FileUtente) {
        val archivio = contesto.contentResolver
        val nuovo = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, file.nome)
            put(MediaStore.Downloads.MIME_TYPE, file.mime)
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val uri = archivio.insert(MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), nuovo)
            ?: throw IOException("Download non disponibile")
        try {
            (archivio.openOutputStream(uri) ?: throw IOException("Download non scrivibile")).use { it.write(file.byte) }
            archivio.update(uri, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
        } catch (e: Exception) {
            archivio.delete(uri, null, null)
            throw e
        }
    }
}
