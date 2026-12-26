package it.ironhorse.gym

import it.ironhorse.gym.file.FileUtente
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Nome, tipo e contenuto di un file che arriva dalla pagina: funzioni pure. */
class FileUtenteTest {
    @Test
    fun `un nome normale resta com'e`() {
        assertEquals("ironhorse-backup-2026-01-07.json", FileUtente.nomePulito("ironhorse-backup-2026-01-07.json"))
        assertEquals("Report di gennaio (1).pdf", FileUtente.nomePulito("Report di gennaio (1).pdf"))
        assertEquals("perché così.txt", FileUtente.nomePulito("perché così.txt"))
    }

    @Test
    fun `mai una cartella, mai un file nascosto, mai un nome vuoto`() {
        assertEquals("passwd", FileUtente.nomePulito("../../etc/passwd"))
        assertEquals("x.json", FileUtente.nomePulito("C:\\Users\\ale\\x.json"))
        assertEquals("x.json", FileUtente.nomePulito("/sdcard/Download/../x.json"))
        assertEquals("nascosto", FileUtente.nomePulito(".nascosto"))
        assertEquals("x.json", FileUtente.nomePulito("  x.json. "))
        for (vuoto in listOf("", "   ", ".", "..", "../", "a/", "\u0000", "___", ". . .")) {
            assertEquals("«$vuoto»", FileUtente.SENZA_NOME, FileUtente.nomePulito(vuoto))
        }
    }

    @Test
    fun `i caratteri vietati e quelli invisibili spariscono`() {
        assertEquals("a_b_c_d_e_f_g.txt", FileUtente.nomePulito("a\"b*c:d<e>f?g.txt"))
        assertEquals("a_b.txt", FileUtente.nomePulito("a|b.txt"))
        assertEquals("riga_uno due.txt", FileUtente.nomePulito("riga\tuno    due.txt"))
        assertEquals("a_b.txt", FileUtente.nomePulito("a\u0007b.txt"))
        // il carattere che rovescia il verso del testo farebbe leggere «…gpj.exe» come «…exe.jpg»
        assertEquals("foto_gpj.exe", FileUtente.nomePulito("foto\u202Egpj.exe"))
    }

    @Test
    fun `un nome troppo lungo si accorcia salvando l'estensione`() {
        val lungo = FileUtente.nomePulito("a".repeat(300) + ".json")
        assertEquals(100, lungo.length)
        assertTrue(lungo, lungo.endsWith("aaa.json"))
        assertEquals(100, FileUtente.nomePulito("b".repeat(300)).length)
        // ciò che segue l'ultimo punto, se è lungo, non è un'estensione
        assertEquals(100, FileUtente.nomePulito("c".repeat(50) + "." + "d".repeat(200)).length)
    }

    @Test
    fun `il tipo si ripulisce o diventa generico`() {
        assertEquals("application/json", FileUtente.tipoPulito("application/json"))
        assertEquals("text/csv", FileUtente.tipoPulito(" Text/CSV; charset=utf-8 "))
        assertEquals("application/vnd.ms-excel", FileUtente.tipoPulito("application/vnd.ms-excel"))
        for (strano in listOf("", "json", "text/", "/json", "text/pla in", "*/*", "text/html\nX: y", "a/b/c")) {
            assertEquals("«$strano»", FileUtente.TIPO_QUALSIASI, FileUtente.tipoPulito(strano))
        }
    }

    @Test
    fun `il base64 buono si decodifica, quello rotto no`() {
        assertArrayEquals("ciao".toByteArray(), FileUtente.decodifica("Y2lhbw=="))
        assertArrayEquals("ciao".toByteArray(), FileUtente.decodifica("Y2lhbw"))
        assertArrayEquals(byteArrayOf(), FileUtente.decodifica(""))
        assertArrayEquals(byteArrayOf(0, -1, 127, -128), FileUtente.decodifica("AP9/gA=="))
        for (rotto in listOf("Y2lhbw==!", "non è base64", "Y2lh\nbw==", "data:text/plain;base64,Y2lhbw==", "Y", "Y2lhbw=x")) {
            assertNull("«$rotto»", FileUtente.decodifica(rotto))
        }
    }
}
