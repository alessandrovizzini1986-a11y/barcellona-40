package it.ironhorse.gym

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.Drawable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Disegna davvero l'icona piccola delle notifiche (grafica nativa di Robolectric) e la salva in
 * build/anteprime/icona-notifica.png, grande e alla misura della barra di stato: è il modo di guardarla con gli
 * occhi senza un telefono.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class IconaNotificaTest {
    private fun icona(): Drawable = RuntimeEnvironment.getApplication().getDrawable(R.drawable.ic_notifica)!!.mutate()

    private fun disegnata(lato: Int, tinta: Int? = null): Bitmap {
        val foto = Bitmap.createBitmap(lato, lato, Bitmap.Config.ARGB_8888)
        icona().apply {
            setBounds(0, 0, lato, lato)
            if (tinta != null) setTint(tinta)
            draw(Canvas(foto))
        }
        return foto
    }

    @Test
    fun `l'icona delle notifiche e di un colore solo, dentro il margine, con l'occhio vuoto`() {
        val lato = 480
        val dp = lato / 24f
        val foto = disegnata(lato)
        var pieni = 0
        for (y in 0 until lato) for (x in 0 until lato) {
            val p = foto.getPixel(x, y)
            if (Color.alpha(p) == 0) continue
            // la forma la fa solo la trasparenza: Android la tinge di un colore unico
            assertEquals("bianco in $x,$y", 0xFFFFFF, p and 0xFFFFFF)
            val nelMargine = x < 2 * dp - 1 || y < 2 * dp - 1 || x > lato - 2 * dp || y > lato - 2 * dp
            assertTrue("fuori dal margine di 2 dp in $x,$y", !nelMargine)
            if (Color.alpha(p) == 255) pieni++
        }
        val copertura = pieni.toFloat() / (lato * lato)
        assertTrue("una sagoma piena, non un filo né un quadrato: $copertura", copertura in 0.25f..0.5f)
        assertEquals("l'occhio è un vuoto", 0, Color.alpha(foto.getPixel((9.9f * dp).toInt(), (9.6f * dp).toInt())))
        assertEquals("il collo è pieno", 255, Color.alpha(foto.getPixel((15 * dp).toInt(), (17 * dp).toInt())))

        // anteprima: grande su fondo dell'app; poi a 24 dp (3x) in barra di stato, tinta d'ambra, e su chiaro
        val ambra = RuntimeEnvironment.getApplication().getColor(R.color.ambra)
        val anteprima = Bitmap.createBitmap(lato + 40 + 3 * 112, lato + 40, Bitmap.Config.ARGB_8888)
        val tela = Canvas(anteprima)
        tela.drawColor(0xFF0B0E13.toInt())
        tela.drawBitmap(foto, 20f, 20f, null)
        val riquadro = Paint()
        listOf(Triple(Color.BLACK, Color.WHITE, 72), Triple(0xFF1B1F27.toInt(), ambra, 72), Triple(0xFFF1F3F4.toInt(), 0xFF202124.toInt(), 72),
            Triple(Color.BLACK, Color.WHITE, 48), Triple(0xFF1B1F27.toInt(), ambra, 48), Triple(Color.BLACK, Color.WHITE, 24),
        ).forEachIndexed { i, (fondo, tinta, misura) ->
            val x = lato + 40f + (i % 3) * 112
            val y = 20f + (i / 3) * 112
            riquadro.color = fondo
            tela.drawRect(x, y, x + 96, y + 96, riquadro)
            tela.drawBitmap(disegnata(misura, tinta), x + (96 - misura) / 2, y + (96 - misura) / 2, null)
        }
        val file = File("build/anteprime/icona-notifica.png")
        file.parentFile!!.mkdirs()
        file.outputStream().use { anteprima.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}
