package it.ironhorse.gym

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.view.View
import android.view.View.MeasureSpec
import android.widget.FrameLayout
import android.widget.TextView
import it.ironhorse.gym.widget.DatiWidget.Riga
import it.ironhorse.gym.widget.WidgetProssimo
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
 * Disegna davvero il widget «Prossimo allenamento» (grafica nativa di Robolectric, le stesse RemoteViews che
 * riceve la schermata Home) in più misure e casi, su uno sfondo da schermata Home, e lo salva in
 * build/anteprime/widget.png: senza un telefono, è il modo di guardarlo con gli occhi. In più scrive
 * build/anteprime/widget-anteprima.png, l'immagine per il selettore dei widget: quando il widget cambia aspetto va
 * ricopiata in src/main/res/drawable-nodpi/widget_anteprima.png. Solo dati finti.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "xxhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WidgetAnteprimaTest {
    private val contesto: Context get() = RuntimeEnvironment.getApplication()
    private val densita = 3
    private val oggi = Riga("Oggi · Scheda A", "Petto e tricipiti", "6 esercizi · circa 55 minuti")
    private val lungo = Riga(
        "Domani · Scheda B della settimana di scarico", "Gambe, glutei e addominali con circuito finale",
        "8 esercizi · circa 70 minuti · con riscaldamento lungo",
    )

    /** Il widget come lo monta la schermata Home, largo e alto quanto la cella. */
    private fun vista(largoDp: Int, altoDp: Int, riga: Riga?, stella: String?): View {
        val scala = contesto.resources.configuration.fontScale
        val viste = WidgetProssimo.viste(contesto, riga, stella, WidgetProssimo.righe(altoDp, scala))
        val cella = FrameLayout(contesto)
        cella.addView(viste.apply(contesto, cella))
        cella.measure(
            MeasureSpec.makeMeasureSpec(largoDp * densita, MeasureSpec.EXACTLY),
            MeasureSpec.makeMeasureSpec(altoDp * densita, MeasureSpec.EXACTLY),
        )
        cella.layout(0, 0, largoDp * densita, altoDp * densita)
        return cella
    }

    private fun foto(vista: View): Bitmap =
        Bitmap.createBitmap(vista.width, vista.height, Bitmap.Config.ARGB_8888).also { vista.draw(Canvas(it)) }

    @Test
    fun `il widget si disegna in ogni misura`() {
        val casi = mutableListOf<Pair<String, Bitmap>>()
        fun caso(nome: String, largoDp: Int, altoDp: Int, riga: Riga?, stella: String?) {
            casi += nome to foto(vista(largoDp, altoDp, riga, stella))
        }
        caso("4x1", 328, 92, oggi, "5/8")
        caso("senza dati", 328, 92, null, null)
        caso("4x1 su Android 8-11 (cella meno i margini): 312 x 84", 312, 84, oggi, "5/8")
        caso("cella bassa (72): via la riga sotto", 328, 72, oggi, "5/8")
        caso("cella minima (40): solo il titolo", 328, 40, oggi, "5/8")
        caso("testi lunghi", 328, 92, lungo, "12")
        caso("3x1, il più stretto", 240, 92, oggi, "5/8")
        caso("4x2", 328, 200, oggi, null)
        RuntimeEnvironment.setFontScale(1.3f)
        caso("carattere grande (1,3), cella alta 104", 328, 104, oggi, "5/8")
        caso("carattere grande (1,3), cella normale", 328, 92, oggi, "5/8")
        RuntimeEnvironment.setFontScale(1f)

        // il foglio: i casi uno sotto l'altro su uno sfondo da schermata Home
        val margine = 16 * densita
        val etichetta = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xCCFFFFFF.toInt(); textSize = 11f * densita }
        val largo = casi.maxOf { it.second.width } + 2 * margine
        val alto = casi.sumOf { it.second.height + margine + 18 * densita } + margine
        val foglio = Bitmap.createBitmap(largo, alto, Bitmap.Config.ARGB_8888)
        val tela = Canvas(foglio)
        tela.drawPaint(Paint().apply {
            shader = LinearGradient(
                0f, 0f, largo.toFloat(), alto.toFloat(), 0xFF27445C.toInt(), 0xFF6B4A3A.toInt(), Shader.TileMode.CLAMP,
            )
        })
        var y = margine
        for ((nome, immagine) in casi) {
            tela.drawText(nome, margine.toFloat(), y + 12f * densita, etichetta)
            y += 18 * densita
            tela.drawBitmap(immagine, margine.toFloat(), y.toFloat(), null)
            y += immagine.height + margine
        }
        salva(foglio, "widget.png")
        salva(casi.first().second, "widget-anteprima.png")

        // la scheda: angoli vuoti (arrotondati), dentro il colore della superficie che sfuma verso il fondo
        val primo = casi.first().second
        assertEquals("angolo arrotondato", 0, Color.alpha(primo.getPixel(1, 1)))
        assertEquals("opaca al centro", 255, Color.alpha(primo.getPixel(primo.width / 2, primo.height / 2)))
        val inAlto = primo.getPixel(40 * densita, 4 * densita)
        assertTrue("scura: " + Integer.toHexString(inAlto), Color.red(inAlto) < 0x20 && Color.blue(inAlto) < 0x30)
    }

    /** L'altezza in dp che il layout vorrebbe, con le righe date. */
    private fun altezzaVoluta(righe: Int): Int {
        val cella = FrameLayout(contesto)
        cella.addView(WidgetProssimo.viste(contesto, oggi, "5/8", righe).apply(contesto, cella))
        val scheda = cella.getChildAt(0)
        scheda.layoutParams =
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT)
        cella.measure(
            MeasureSpec.makeMeasureSpec(328 * densita, MeasureSpec.EXACTLY),
            MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED),
        )
        return (scheda.measuredHeight + densita - 1) / densita
    }

    @Test
    fun `le righe si tolgono quando non ci stanno, non prima`() {
        for (scala in listOf(1f, 1.15f, 1.3f)) {
            RuntimeEnvironment.setFontScale(scala)
            for (n in listOf(3, 2)) {
                val serve = altezzaVoluta(n)
                println("scala $scala: a $n righe servono $serve dp")
                assertTrue("$n righe solo dove ci stanno (scala $scala)", WidgetProssimo.righe(serve - 1, scala) < n)
                assertTrue("$n righe appena c'è un po' d'aria (scala $scala)", WidgetProssimo.righe(serve + 8, scala) >= n)
            }
        }
        RuntimeEnvironment.setFontScale(1f)
        assertTrue("il titolo da solo sta nella cella più bassa", altezzaVoluta(1) <= 40)
        assertEquals("altezza sconosciuta: si mostra tutto", 3, WidgetProssimo.righe(0, 1f))
    }

    @Test
    fun `in una cella bassa restano la riga piccola e il titolo, nella minima solo il titolo`() {
        fun visibili(altoDp: Int): List<Int> = vista(328, altoDp, oggi, "5/8").let { v ->
            listOf(R.id.widget_sopra, R.id.widget_titolo, R.id.widget_riga).map { v.findViewById<View>(it).visibility }
        }
        assertEquals(listOf(View.VISIBLE, View.VISIBLE, View.VISIBLE), visibili(92))
        assertEquals(listOf(View.VISIBLE, View.VISIBLE, View.GONE), visibili(72))
        assertEquals(listOf(View.GONE, View.VISIBLE, View.GONE), visibili(40))
        // nessuna riga tagliata: ogni testo visibile ha tutta la sua altezza
        for (alto in listOf(92, 80, 72, 60, 40)) {
            val v = vista(328, alto, oggi, "5/8")
            for (id in listOf(R.id.widget_sopra, R.id.widget_titolo, R.id.widget_riga)) {
                val testo = v.findViewById<TextView>(id)
                if (testo.visibility == View.VISIBLE) assertTrue("alto $alto", testo.height >= testo.lineHeight)
            }
        }
    }

    private fun salva(immagine: Bitmap, nome: String) {
        val file = File("build/anteprime/$nome")
        file.parentFile!!.mkdirs()
        file.outputStream().use { immagine.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}
