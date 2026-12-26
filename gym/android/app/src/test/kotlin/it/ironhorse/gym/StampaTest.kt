package it.ironhorse.gym

import android.content.Context
import android.content.pm.PackageManager
import android.os.Looper
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintJob
import android.print.PrintManager
import it.ironhorse.gym.ponte.Ponte
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.annotation.RealObject
import org.robolectric.shadow.api.Shadow
import org.robolectric.shadows.ShadowContextImpl

/** Il messaggio stampa: la finestra di stampa di Android, chiesta dall'Activity sul thread principale. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], shadows = [StampaTest.StampanteFinta::class])
class StampaTest {

    /** Al posto del gestore di stampa: si segna a quale gestore è stato chiesto di stampare, con che nome e su quale thread. */
    @Implements(PrintManager::class)
    class StampanteFinta {
        @RealObject
        lateinit var vero: PrintManager

        @Suppress("unused", "UNUSED_PARAMETER")
        @Implementation
        fun print(nome: String, adattatore: PrintDocumentAdapter?, attributi: PrintAttributes?): PrintJob? {
            lavori += Lavoro(nome, vero, Looper.myLooper() == Looper.getMainLooper())
            return null
        }

        data class Lavoro(val nome: String, val gestore: PrintManager, val sulPrincipale: Boolean)

        companion object {
            val lavori = mutableListOf<Lavoro>()
        }
    }

    /**
     * Sotto Robolectric l'Activity di norma prende in prestito il contesto dell'applicazione; qui ha il suo, come
     * su un telefono, così il suo gestore di stampa si distingue da quello dell'applicazione.
     */
    @Before
    fun prepara() {
        StampanteFinta.lavori.clear()
        System.setProperty(CONTESTO_PROPRIO, "true")
    }

    @After
    fun ripristina() {
        System.clearProperty(CONTESTO_PROPRIO)
    }

    /** Il gestore di stampa dell'Activity: distinto da quello dell'applicazione, a cui Android rifiuta la stampa. */
    private val dellActivity: PrintManager = Shadow.newInstanceOf(PrintManager::class.java)

    /** L'Activity con la pagina dell'app dentro, il suo gestore di stampa e, se [conStampa], il servizio di stampa. */
    private fun avvia(conStampa: Boolean = true): MainActivity =
        Robolectric.buildActivity(MainActivity::class.java).setup().get().also {
            shadowOf(it.web).webViewClient.onPageStarted(it.web, BuildConfig.URL_APP, null)
            Shadow.extract<ShadowContextImpl>(it.baseContext).setSystemService(Context.PRINT_SERVICE, dellActivity)
            shadowOf(it.packageManager).setSystemFeature(PackageManager.FEATURE_PRINTING, conStampa)
        }

    private companion object {
        const val CONTESTO_PROPRIO = "robolectric.createActivityContexts"
    }

    private fun MainActivity.invia(json: String): String =
        (shadowOf(web).getJavascriptInterface("IronHorseNativo") as Ponte).invia(json)

    @Test
    fun `stampa apre la finestra di stampa dall'Activity, sul thread principale`() {
        val a = avvia()
        assertEquals("""{"ok":true}""", a.invia("""{"tipo":"stampa","nome":"ironhorse-report-2026-01-07"}"""))
        assertTrue("non dal thread del ponte", StampanteFinta.lavori.isEmpty())
        shadowOf(Looper.getMainLooper()).idle()
        val lavoro = StampanteFinta.lavori.single()
        assertEquals("ironhorse-report-2026-01-07", lavoro.nome)
        assertSame("Android stampa solo per un'Activity", dellActivity, lavoro.gestore)
        assertNotSame(dellActivity, a.applicationContext.getSystemService(PrintManager::class.java))
        assertTrue(lavoro.sulPrincipale)
    }

    @Test
    fun `il nome del lavoro e sempre un nome di file valido`() {
        val a = avvia()
        a.invia("""{"tipo":"stampa","nome":"report/di: gennaio?"}""")
        a.invia("""{"tipo":"stampa","nome":""}""")
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals(listOf("di_ gennaio", "ironhorse"), StampanteFinta.lavori.map { it.nome })
    }

    @Test
    fun `senza servizio di stampa o senza nome risponde con un errore e non stampa`() {
        val senza = avvia(conStampa = false)
        assertEquals("""{"ok":false,"errore":"senza-stampa"}""", senza.invia("""{"tipo":"stampa","nome":"report"}"""))
        val a = avvia()
        assertEquals("""{"ok":false,"errore":"parametri"}""", a.invia("""{"tipo":"stampa"}"""))
        assertEquals("""{"ok":false,"errore":"parametri"}""", a.invia("""{"tipo":"stampa","nome":7}"""))
        shadowOf(Looper.getMainLooper()).idle()
        assertTrue(StampanteFinta.lavori.isEmpty())
    }
}
