package it.ironhorse.gym

import it.ironhorse.gym.Indirizzi.Destino
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class IndirizziTest {
    private val base = "https://esempio.github.io/barcellona-40/gym/"
    private fun destino(url: String?, debug: Boolean = false) = Indirizzi.destino(url, base, debug)

    @Test
    fun `resta nell'app solo cio che comincia con la base`() {
        assertEquals(Destino.APP, destino(base))
        assertEquals(Destino.APP, destino(base + "trainer.html#k=abc"))
        assertEquals(Destino.APP, destino(base + "?v=3#/storico"))
        // stesso sito ma fuori dalla cartella dell'app, e la base senza barra finale
        assertEquals(Destino.FUORI, destino("https://esempio.github.io/barcellona-40/"))
        assertEquals(Destino.FUORI, destino("https://esempio.github.io/barcellona-40/gym"))
        assertEquals(Destino.FUORI, destino("https://esempio.github.io/barcellona-40/gymnasium/"))
    }

    @Test
    fun `un host che somiglia al nostro va fuori`() {
        assertEquals(Destino.FUORI, destino("https://esempio.github.io.evil.example/barcellona-40/gym/"))
        assertEquals(Destino.FUORI, destino("https://evil.example/?u=$base"))
        assertEquals(Destino.FUORI, destino("https://esempio.github.io@evil.example/barcellona-40/gym/"))
        assertFalse(Indirizzi.dentro("http://esempio.github.io/barcellona-40/gym/", base))
        assertFalse(Indirizzi.dentro(null, base))
    }

    @Test
    fun `fuori passano solo https mailto e tel`() {
        assertEquals(Destino.FUORI, destino("https://github.com/settings/tokens"))
        assertEquals(Destino.FUORI, destino("mailto:stefano@example.com"))
        assertEquals(Destino.FUORI, destino("tel:+390000000"))
        assertEquals(Destino.FUORI, destino("HTTPS://github.com/"))
        for (vietato in listOf(
            "http://example.com/", "intent://scan/#Intent;scheme=zxing;end", "file:///sdcard/x.html",
            "javascript:alert(1)", "data:text/html,ciao", "content://media/1", "blob:$base" + "123",
            "about:blank", "market://details?id=x", "", "   ", "senza-schema",
        )) {
            assertEquals(vietato, Destino.VIETATO, destino(vietato))
        }
        assertEquals(Destino.VIETATO, destino(null))
    }

    @Test
    fun `http verso localhost solo in debug`() {
        assertEquals(Destino.VIETATO, destino("http://localhost:5173/x"))
        assertEquals(Destino.FUORI, destino("http://localhost:5173/x", debug = true))
        assertEquals(Destino.FUORI, destino("http://127.0.0.1/", debug = true))
        assertEquals(Destino.FUORI, destino("http://localhost", debug = true))
        assertEquals(Destino.VIETATO, destino("http://localhost.evil.example/", debug = true))
        assertEquals(Destino.VIETATO, destino("http://localhost:80@evil.example/", debug = true))
        assertEquals(Destino.VIETATO, destino("http://example.com/", debug = true))
    }

    @Test
    fun `la base di prova in http resta nell'app`() {
        val locale = "http://localhost:4173/barcellona-40/gym/"
        assertEquals(Destino.APP, Indirizzi.destino(locale + "index.html", locale, true))
        assertEquals(Destino.FUORI, Indirizzi.destino("http://localhost:4173/altro/", locale, true))
    }

    @Test
    fun `un pacchetto apk non resta mai nella WebView, nemmeno se sta dentro l'app`() {
        assertEquals(Destino.FUORI, destino(base + "app/ironhorse.apk"))
        assertEquals(Destino.FUORI, destino(base + "app/IronHorse.APK"))
        assertEquals(Destino.FUORI, destino(base + "app/ironhorse.apk?v=7#giu"))
        assertEquals(Destino.FUORI, destino("https://example.com/altra.apk"))
        // conta la fine del percorso, non la parola
        assertEquals(Destino.APP, destino(base + "app/versione.json"))
        assertEquals(Destino.APP, destino(base + "?file=ironhorse.apk"))
        assertEquals(Destino.APP, destino(base + "#ironhorse.apk"))
        assertEquals(Destino.APP, destino(base + "ironhorse.apk/"))
        // dal server di prova si apre fuori solo in debug, come ogni http
        val locale = "http://localhost:4173/barcellona-40/gym/"
        assertEquals(Destino.FUORI, Indirizzi.destino(locale + "app/ironhorse.apk", locale, true))
        assertEquals(Destino.VIETATO, Indirizzi.destino(locale + "app/ironhorse.apk", locale, false))
    }

    @Test
    fun `la pagina di download e il suo apk stanno accanto all'app e vanno al browser`() {
        // …/barcellona-40/ironhorse/ è fuori da /gym/: fuori dal service worker del sito, e fuori dalla WebView
        val scarica = "https://esempio.github.io/barcellona-40/ironhorse/"
        for (url in listOf(scarica, scarica + "index.html", scarica + "ironhorse.apk", scarica + "versione.json", scarica.trimEnd('/'))) {
            assertEquals(url, Destino.FUORI, destino(url))
            assertFalse(url, Indirizzi.dentro(url, base))
        }
    }

    @Test
    fun `la posizione solo alla nostra origine`() {
        assertTrue(Indirizzi.stessaOrigine("https://esempio.github.io", base))
        assertTrue(Indirizzi.stessaOrigine("https://esempio.github.io/", base))
        assertTrue(Indirizzi.stessaOrigine("https://ESEMPIO.github.io/altro", base))
        assertFalse(Indirizzi.stessaOrigine("http://esempio.github.io", base))
        assertFalse(Indirizzi.stessaOrigine("https://esempio.github.io:8443", base))
        assertFalse(Indirizzi.stessaOrigine("https://evil.example", base))
        assertFalse(Indirizzi.stessaOrigine("https://esempio.github.io@evil.example/", base))
        assertFalse(Indirizzi.stessaOrigine(null, base))
        assertFalse(Indirizzi.stessaOrigine("", base))
    }
}
