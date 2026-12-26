package it.ironhorse.gym

import android.content.ContentProvider
import android.content.ContentUris
import android.content.ContentValues
import android.content.Intent
import android.content.pm.ProviderInfo
import android.net.Uri
import android.os.Build
import android.os.Looper
import android.provider.MediaStore
import androidx.core.content.FileProvider
import androidx.core.content.IntentCompat
import it.ironhorse.gym.file.Condivisione
import it.ironhorse.gym.file.FileCondivisi
import it.ironhorse.gym.file.Scaricati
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
import org.robolectric.shadows.ShadowContentResolver
import org.robolectric.util.ReflectionHelpers
import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.time.LocalDateTime
import java.util.Base64

/** I messaggi file-salva e file-condividi con l'Activity vera: Download, foglio di condivisione, FileProvider. Solo dati finti. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [31, 35])
class FileTest {
    private val contenuto = """{"finto":true,"nota":"però è un backup di prova"}"""
    private val download: Uri get() = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)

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
        // la sottoclasse dell'app, come vuole la documentazione di FileProvider: la classe usata direttamente
        // «is not reliable and will causes crashes on some devices»
        assertEquals(FileCondivisi::class.java.name, fornitore.name)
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
        assertEquals("""{"ok":true,"dove":"Download"}""", a.invia(file("file-salva", nome = "cartella/ironhorse backup?.json")))
        val colonne = arrayOf(
            MediaStore.Downloads._ID, MediaStore.Downloads.DISPLAY_NAME, MediaStore.Downloads.MIME_TYPE,
            MediaStore.Downloads.RELATIVE_PATH, MediaStore.Downloads.IS_PENDING,
        )
        a.contentResolver.query(download, colonne, null, null, null)!!.use { voci ->
            assertEquals(1, voci.count)
            voci.moveToFirst()
            assertEquals("ironhorse backup_.json", voci.getString(1))
            assertEquals("application/json", voci.getString(2))
            assertEquals("Download", voci.getString(3).trimEnd('/'))
            assertEquals("scritto tutto: non è più in sospeso", 0, voci.getInt(4))
            val uri = ContentUris.withAppendedId(download, voci.getLong(0))
            assertEquals(contenuto, a.contentResolver.openInputStream(uri)!!.use { it.readBytes() }.decodeToString())
        }
        attesa()
        assertNull("nessun foglio di condivisione", shadowOf(a).nextStartedActivity)
    }

    /** Da qui in poi Download rifiuta di creare un file che si chiama [pieno]; per il resto è quello di prima. */
    private fun downloadCheRifiuta(a: MainActivity, pieno: String) {
        val vero = ShadowContentResolver.getProvider(download)
        val finto = object : ContentProvider() {
            override fun onCreate() = true
            override fun getType(uri: Uri) = vero.getType(uri)
            override fun insert(uri: Uri, values: ContentValues?): Uri? {
                // MediaStore numera i doppioni solo fino a «nome (31)»: al trentatreesimo file uguale lancia così
                check(values?.getAsString(MediaStore.Downloads.DISPLAY_NAME) != pieno) { "Failed to build unique file" }
                return vero.insert(uri, values)
            }
            override fun query(uri: Uri, p: Array<String>?, s: String?, a: Array<String>?, o: String?) = vero.query(uri, p, s, a, o)
            override fun update(uri: Uri, values: ContentValues?, s: String?, a: Array<String>?) = vero.update(uri, values, s, a)
            override fun delete(uri: Uri, s: String?, a: Array<String>?) = vero.delete(uri, s, a)
            override fun openFile(uri: Uri, mode: String) = vero.openFile(uri, mode)
        }
        finto.attachInfo(a, ProviderInfo().apply { authority = MediaStore.AUTHORITY })
        ShadowContentResolver.registerProviderInternal(MediaStore.AUTHORITY, finto)
    }

    @Test
    fun `se Download non accetta piu quel nome il file si salva col nome con data e ora`() {
        val a = avvia()
        downloadCheRifiuta(a, "storico.enc.json")
        assertEquals("""{"ok":true,"dove":"Download"}""", a.invia(file("file-salva", nome = "storico.enc.json")))
        val colonne = arrayOf(MediaStore.Downloads._ID, MediaStore.Downloads.DISPLAY_NAME, MediaStore.Downloads.IS_PENDING)
        a.contentResolver.query(download, colonne, null, null, null)!!.use { voci ->
            assertEquals(1, voci.count)
            voci.moveToFirst()
            assertTrue(voci.getString(1), Regex("""storico\.enc-\d{8}-\d{6}\.json""").matches(voci.getString(1)))
            assertEquals(0, voci.getInt(2))
            val uri = ContentUris.withAppendedId(download, voci.getLong(0))
            assertEquals(contenuto, a.contentResolver.openInputStream(uri)!!.use { it.readBytes() }.decodeToString())
        }
        // data e ora vanno prima dell'ultima estensione; senza estensione, in coda
        val quando = LocalDateTime.of(2026, 12, 26, 18, 30, 12)
        assertEquals("storico.enc-20261226-183012.json", Scaricati.conDataEOra("storico.enc.json", quando))
        assertEquals("appunti-20261226-183012", Scaricati.conDataEOra("appunti", quando))
        assertEquals(".nascosto-20261226-183012", Scaricati.conDataEOra(".nascosto", quando))
    }

    @Test
    fun `una scrittura che si rompe non lascia un mezzo file`() {
        val a = avvia()
        val archivio = a.contentResolver
        // l'indirizzo che avrà il file: quello dopo una voce messa qui apposta
        val altro = archivio.insert(download, ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, "altro.json")
            put(MediaStore.Downloads.MIME_TYPE, "application/json")
        })!!
        val prossimo = ContentUris.withAppendedId(download, ContentUris.parseId(altro) + 1)
        var inSospeso: Int? = null
        shadowOf(archivio).registerOutputStream(prossimo, object : OutputStream() {
            override fun write(b: Int) {
                inSospeso = archivio.query(prossimo, arrayOf(MediaStore.Downloads.IS_PENDING), null, null, null)!!
                    .use { if (it.moveToFirst()) it.getInt(0) else null }
                throw IOException("memoria piena")
            }
        })
        assertEquals("""{"ok":false,"errore":"scrittura"}""", a.invia(file("file-salva")))
        assertEquals("finché si scrive resta in sospeso: le altre app non lo vedono", 1, inSospeso)
        archivio.query(download, arrayOf(MediaStore.Downloads.DISPLAY_NAME), null, null, null)!!.use { voci ->
            assertEquals("la voce a metà è stata tolta", 1, voci.count)
            voci.moveToFirst()
            assertEquals("altro.json", voci.getString(0))
        }
    }

    @Test
    @Config(sdk = [26])
    fun `prima di Android 10 file-salva ripiega sul foglio di condivisione e lo dice`() {
        val a = avvia()
        assertEquals("""{"ok":true,"dove":"condivisione"}""", a.invia(file("file-salva")))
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
        if (Build.VERSION.SDK_INT >= 29) {
            assertEquals(0, a.contentResolver.query(download, null, null, null, null)!!.use { it.count })
        }
        assertFalse(File(a.cacheDir, Condivisione.CARTELLA).exists())
    }
}
