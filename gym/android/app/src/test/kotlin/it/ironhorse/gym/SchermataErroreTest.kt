package it.ironhorse.gym

import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.View
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Disegna davvero la schermata «Serve la rete la prima volta» (grafica nativa di Robolectric) e la salva in
 * build/anteprime/schermata-errore.png: senza un telefono, è il modo di guardarla con gli occhi.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xxhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SchermataErroreTest {
    @Test
    fun `la schermata senza rete si disegna`() {
        val a = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        val principale = object : WebResourceRequest {
            override fun getUrl() = android.net.Uri.parse(BuildConfig.URL_APP)
            override fun isForMainFrame() = true
            override fun isRedirect() = false
            override fun hasGesture() = false
            override fun getMethod() = "GET"
            override fun getRequestHeaders() = emptyMap<String, String>()
        }
        shadowOf(a.web).webViewClient.onReceivedHttpError(a.web, principale, WebResourceResponse("", "", null))

        val vista = a.findViewById<View>(R.id.contenitore)
        val largo = 411 * 3
        val alto = 891 * 3
        vista.measure(
            View.MeasureSpec.makeMeasureSpec(largo, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(alto, View.MeasureSpec.EXACTLY),
        )
        vista.layout(0, 0, largo, alto)
        val foto = Bitmap.createBitmap(largo, alto, Bitmap.Config.ARGB_8888)
        vista.draw(Canvas(foto))

        val file = File("build/anteprime/schermata-errore.png")
        file.parentFile!!.mkdirs()
        file.outputStream().use { foto.compress(Bitmap.CompressFormat.PNG, 100, it) }

        assertEquals("il fondo dell'app negli angoli", 0xFF0B0E13.toInt(), foto.getPixel(4, 4))
        val tasto = a.findViewById<View>(R.id.riprova)
        assertEquals("il tasto chiaro", 0xFFF1F5F9.toInt(), foto.getPixel(tasto.left + 40, tasto.top + tasto.height / 2))
    }
}
