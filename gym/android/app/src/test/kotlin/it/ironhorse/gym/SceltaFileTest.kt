package it.ironhorse.gym

import org.junit.Assert.assertEquals
import org.junit.Test

class SceltaFileTest {
    private val tutto = listOf(SceltaFile.TUTTO)

    @Test
    fun `il backup json si sceglie tra tutti i file`() {
        // accept="application/json,.json" come arriva dalla WebView: già diviso, oppure in una stringa sola
        assertEquals(tutto, SceltaFile.tipi(arrayOf("application/json", ".json")))
        assertEquals(tutto, SceltaFile.tipi(arrayOf("application/json,.json")))
        assertEquals(tutto, SceltaFile.tipi(arrayOf("application/json")))
        assertEquals(tutto, SceltaFile.tipi(arrayOf("Application/LD+JSON")))
    }

    @Test
    fun `senza accept o con un'estensione non si filtra`() {
        assertEquals(tutto, SceltaFile.tipi(null))
        assertEquals(tutto, SceltaFile.tipi(emptyArray()))
        assertEquals(tutto, SceltaFile.tipi(arrayOf("", " ")))
        assertEquals(tutto, SceltaFile.tipi(arrayOf(".csv")))
        assertEquals(tutto, SceltaFile.tipi(arrayOf("image/png", ".md")))
    }

    @Test
    fun `i tipi veri restano`() {
        assertEquals(listOf("image/*"), SceltaFile.tipi(arrayOf("image/*")))
        assertEquals(listOf("image/png", "application/pdf"), SceltaFile.tipi(arrayOf(" Image/PNG ", "application/pdf", "image/png")))
    }
}
