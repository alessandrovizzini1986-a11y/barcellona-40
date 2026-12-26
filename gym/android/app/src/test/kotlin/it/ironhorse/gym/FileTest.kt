package it.ironhorse.gym

import android.content.Intent
import android.net.Uri
import android.os.Looper
import android.provider.MediaStore
import androidx.core.content.FileProvider
import androidx.core.content.IntentCompat
import it.ironhorse.gym.file.Condivisione
import it.ironhorse.gym.ponte.Ponte
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.util.Base64

/** I messaggi file-salva e file-condividi con l'Activity vera: Download, foglio di condivisione, FileProvider. Solo dati finti. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [31, 35])
class FileTest {
    private val contenuto = """{"finto":true,"nota":"però è un backup di prova"}"""

    /**
     * FileProvider ricorda per tutto il processo dove sta la cache dell'app; qui ogni test ha la sua cartella, e
     * senza questo il secondo test cercherebbe i file in quella del primo.
     */
    @Before
    fun fileProviderDaCapo() =
        ReflectionHelpers.getStaticField<MutableMap<String, Any>>(FileProvider::class.java, "sCache").clear()

    private fun avvia(): MainActivity = Robolectric.buildActivity(MainActivity::class.java).setup().get().also {
        shadowOf(it.web).webViewClient.onPageStarted(it.web, BuildConfig.URL_APP, null)
    }

    private fun MainActivity.invia(messaggio: JSONObject): String =
        (shadowOf(web).getJavascriptInterface("IronHorseNativo") as Ponte).invia(messaggio.toString())

    private fun attesa() = shadowOf(Looper.getMainLooper()).idle()

    private fun file(tipo: String, nome: String = "ironhorse-backup.json") = JSONObject()
        .put("tipo", tipo).put("nome", nome).put("mime", "application/json")
        .put("base64", Base64.getEncoder().encodeToString(contenuto.toByteArray()))

    /** Il foglio di condivisione aperto dall'Activity, smontato: (foglio, ciò che si invia, indirizzo del file). */
    private fun foglioAperto(a: MainActivity): Triple<Intent, Intent, Uri> {
        val foglio = shadowOf(a).nextStartedActivity
        assertEquals(Intent.ACTION_CHOOSER, foglio.action)
        val invio = IntentCompat.getParcelableExtra(foglio, Intent.EXTRA_INTENT, Intent::class.java)!!
        return Triple(foglio, invio, IntentCompat.getParcelableExtra(invio, Intent.EXTRA_STREAM, Uri::class.java)!!)
    }

    @Test
    @Config(sdk = [26, 31, 35])
    fun `file-condividi apre il foglio col file, leggibile solo in lettura`() {
        val a = avvia()
        assertEquals("""{"ok":true}""", a.invia(file("file-condividi").put("titolo", "Backup di prova")))
        assertNull("il foglio si apre dal thread principale", shadowOf(a).nextStartedActivity)
        attesa()
        val (foglio, invio, uri) = foglioAperto(a)
        assertEquals("Backup di prova", foglio.getStringExtra(Intent.EXTRA_TITLE))
        assertEquals(Intent.ACTION_SEND, invio.action)
        assertEquals("application/json", invio.type)
        assertEquals("Backup di prova", invio.getStringExtra(Intent.EXTRA_SUBJECT))
        assertTrue(invio.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION != 0)
        assertEquals(0, invio.flags and Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        assertEquals("content://${a.packageName}.file/condivisi/ironhorse-backup.json", uri.toString())
        assertEquals("il permesso viaggia con ClipData", uri, invio.clipData!!.getItemAt(0).uri)
        // chi riceve legge il file dal FileProvider vero del manifest
        assertEquals(contenuto, a.contentResolver.openInputStream(uri)!!.use { it.readBytes() }.decodeToString())
    }

    @Test
    fun `il nome del file condiviso e ripulito e resta nella sua cartella`() {
        val a = avvia()
        assertEquals("""{"ok":true}""", a.invia(file("file-condividi", nome = "../../shared_prefs/timer.xml")))
        attesa()
        val (foglio, _, uri) = foglioAperto(a)
        assertNull("senza titolo decide Android", foglio.getStringExtra(Intent.EXTRA_TITLE))
        assertEquals("content://${a.packageName}.file/condivisi/timer.xml", uri.toString())
        assertEquals(listOf("timer.xml"), File(a.cacheDir, Condivisione.CARTELLA).list()!!.toList())
        assertFalse(File(a.cacheDir.parentFile, "shared_prefs/timer.xml").exists())
    }

    @Test
    fun `il FileProvider mostra solo la cartella delle condivisioni`() {
        val a = avvia()
        val autorita = a.packageName + ".file"
        val segreto = File(a.filesDir, "segreto.txt").apply { writeText("x") }
        assertThrows(IllegalArgumentException::class.java) { FileProvider.getUriForFile(a, autorita, segreto) }
        assertThrows(IllegalArgumentException::class.java) {
            FileProvider.getUriForFile(a, autorita, File(a.cacheDir, "altro.txt").apply { writeText("x") })
        }
        // nemmeno risalendo dall'indirizzo di un file condiviso
        val fuori = Uri.parse("content://$autorita/condivisi/../altro.txt")
        assertThrows(Exception::class.java) { a.contentResolver.openInputStream(fuori)!!.close() }
        val fornitore = a.packageManager.resolveContentProvider(autorita, 0)!!
        assertFalse(fornitore.exported)
        assertTrue(fornitore.grantUriPermissions)
    }

    @Test
    fun `i file condivisi da piu di un'ora si tolgono alla condivisione dopo`() {
        val a = avvia()
        val cartella = File(a.cacheDir, Condivisione.CARTELLA).apply { mkdirs() }
        val vecchio = File(cartella, "vecchio.json").apply { writeText("x"); setLastModified(System.currentTimeMillis() - 2 * 3_600_000) }
        val recente = File(cartella, "recente.json").apply { writeText("x"); setLastModified(System.currentTimeMillis() - 60_000) }
        a.invia(file("file-condividi"))
        assertFalse(vecchio.exists())
        assertTrue(recente.exists())
        assertTrue(File(cartella, "ironhorse-backup.json").exists())
    }

    @Test
    fun `file-salva scrive in Download con MediaStore`() {
        val a = avvia()
        val archivio = shadowOf(a.applicationContext.contentResolver)
        val download = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        val scritto = ByteArrayOutputStream()
        archivio.setNextDatabaseIdForInserts(41)
        archivio.registerOutputStream(Uri.parse("$download/42"), scritto)

        assertEquals("""{"ok":true,"dove":"Download"}""", a.invia(file("file-salva", nome = "cartella/ironhorse backup?.json")))
        val nuovo = archivio.insertStatements.single()
        assertEquals(download, nuovo.uri)
        assertEquals("ironhorse backup_.json", nuovo.contentValues.getAsString(MediaStore.Downloads.DISPLAY_NAME))
        assertEquals("application/json", nuovo.contentValues.getAsString(MediaStore.Downloads.MIME_TYPE))
        assertEquals("Download", nuovo.contentValues.getAsString(MediaStore.Downloads.RELATIVE_PATH))
        assertEquals("in sospeso finché non è scritto", 1, nuovo.contentValues.getAsInteger(MediaStore.Downloads.IS_PENDING))
        assertEquals(contenuto, scritto.toString(Charsets.UTF_8.name()))
        val fatto = archivio.updateStatements.single()
        assertEquals("$download/42", fatto.uri.toString())
        assertEquals(0, fatto.contentValues.getAsInteger(MediaStore.Downloads.IS_PENDING))
        assertTrue(archivio.deletedUris.isEmpty())
        attesa()
        assertNull("nessun foglio di condivisione", shadowOf(a).nextStartedActivity)
    }

    @Test
    fun `una scrittura che si rompe non lascia un mezzo file`() {
        val a = avvia()
        val archivio = shadowOf(a.applicationContext.contentResolver)
        val download = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        archivio.setNextDatabaseIdForInserts(6)
        archivio.registerOutputStream(Uri.parse("$download/7"), object : OutputStream() {
            override fun write(b: Int) = throw IOException("memoria piena")
        })
        assertEquals("""{"ok":false,"errore":"scrittura"}""", a.invia(file("file-salva")))
        assertEquals(listOf(Uri.parse("$download/7")), archivio.deletedUris)
        assertTrue(archivio.updateStatements.isEmpty())
    }

    @Test
    @Config(sdk = [26])
    fun `prima di Android 10 file-salva ripiega sul foglio di condivisione e lo dice`() {
        val a = avvia()
        assertEquals("""{"ok":true,"dove":"condivisione"}""", a.invia(file("file-salva")))
        assertTrue(shadowOf(a.applicationContext.contentResolver).insertStatements.isEmpty())
        attesa()
        val (_, invio, uri) = foglioAperto(a)
        assertEquals(Intent.ACTION_SEND, invio.action)
        assertEquals(contenuto, a.contentResolver.openInputStream(uri)!!.use { it.readBytes() }.decodeToString())
    }

    @Test
    @Config(sdk = [26, 35])
    fun `un messaggio sbagliato non scrive e non apre niente`() {
        val a = avvia()
        for (tipo in listOf("file-salva", "file-condividi")) {
            assertEquals("""{"ok":false,"errore":"parametri"}""", a.invia(JSONObject().put("tipo", tipo)))
            assertEquals("""{"ok":false,"errore":"parametri"}""", a.invia(file(tipo).put("nome", 7)))
            assertEquals("""{"ok":false,"errore":"parametri"}""", a.invia(file(tipo).put("mime", JSONObject.NULL)))
            assertEquals("""{"ok":false,"errore":"parametri"}""", a.invia(file(tipo).put("base64", 12)))
            assertEquals("""{"ok":false,"errore":"base64"}""", a.invia(file(tipo).put("base64", "questo non è base64!")))
        }
        assertEquals("""{"ok":false,"errore":"parametri"}""", a.invia(file("file-condividi").put("titolo", 3)))
        attesa()
        assertNull(shadowOf(a).nextStartedActivity)
        assertTrue(shadowOf(a.applicationContext.contentResolver).insertStatements.isEmpty())
        assertFalse(File(a.cacheDir, Condivisione.CARTELLA).exists())
    }
}
