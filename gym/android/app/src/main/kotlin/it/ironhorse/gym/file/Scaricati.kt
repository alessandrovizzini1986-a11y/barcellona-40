package it.ironhorse.gym.file

import android.content.ContentValues
import android.content.Context
import android.os.Environment
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import java.io.IOException
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/** La cartella Download del telefono, da Android 10: ci si scrive attraverso MediaStore, senza chiedere permessi. */
object Scaricati {

    /**
     * Salva [file] in Download. Finché non è scritto tutto resta «in sospeso» (le altre app non lo vedono), e se
     * la scrittura si rompe sparisce: mai un mezzo file. Se il nome c'è già, Android ne aggiunge uno numerato, ma
     * solo fino a 32 file con lo stesso nome: oltre rifiuta, e allora il file prende nel nome data e ora.
     * Lancia se non riesce.
     */
    @RequiresApi(29)
    fun salva(contesto: Context, file: FileUtente) {
        val archivio = contesto.contentResolver
        val download = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        val nuovo = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, file.nome)
            put(MediaStore.Downloads.MIME_TYPE, file.mime)
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val colNome = try {
            archivio.insert(download, nuovo)
        } catch (e: Exception) {
            null   // IllegalStateException al trentatreesimo file con lo stesso nome
        }
        val uri = colNome
            ?: archivio.insert(download, nuovo.apply { put(MediaStore.Downloads.DISPLAY_NAME, conDataEOra(file.nome)) })
            ?: throw IOException("Download non disponibile")
        try {
            (archivio.openOutputStream(uri) ?: throw IOException("Download non scrivibile")).use { it.write(file.byte) }
            archivio.update(uri, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
        } catch (e: Exception) {
            archivio.delete(uri, null, null)
            throw e
        }
    }

    /** [nome] con data e ora locali prima dell'estensione: storico.enc.json → storico.enc-20261226-183012.json. Pura. */
    fun conDataEOra(nome: String, adesso: LocalDateTime = LocalDateTime.now()): String {
        val quando = adesso.format(DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss", Locale.ROOT))
        val punto = nome.lastIndexOf('.')
        return if (punto <= 0) "$nome-$quando" else nome.substring(0, punto) + "-" + quando + nome.substring(punto)
    }
}
