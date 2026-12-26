package it.ironhorse.gym

import it.ironhorse.gym.timer.Avvisi
import it.ironhorse.gym.timer.DatiTimer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** I dati delle due notifiche del timer, prima che diventino Notification. Solo dati finti. */
class AvvisiTest {
    private val ora = 1_800_000_000_000L
    private val timer = DatiTimer(
        id = "t1", fine = ora + 90_000, tot = 90,
        titolo = "Recupero", testo = "Poi: panca piana, serie 3 di 4",
        fineTitolo = "Recupero finito", fineTesto = "Tocca a te: panca piana",
    )

    @Test
    fun `la notifica continua conta fino alla fine del timer`() {
        val dati = Avvisi.continua(timer, ora)
        assertEquals(Avvisi.CANALE_RECUPERO, dati.canale)
        assertEquals("Recupero", dati.titolo)
        assertEquals("Poi: panca piana, serie 3 di 4", dati.testo)
        assertEquals(timer.fine, dati.contaFinoA)
    }

    @Test
    fun `la notifica continua va via da sola poco dopo la fine`() {
        assertEquals(90_000 + Avvisi.MARGINE_MS, Avvisi.continua(timer, ora).scadeTraMs)
        assertEquals(1 + Avvisi.MARGINE_MS, Avvisi.continua(timer, timer.fine - 1).scadeTraMs)
        // fine già passata (la pagina l'ha mandata in ritardo): resta solo il margine, mai un tempo negativo
        assertEquals(Avvisi.MARGINE_MS, Avvisi.continua(timer, timer.fine + 5_000).scadeTraMs)
    }

    @Test
    fun `l'avviso di fine usa i suoi testi e non conta niente`() {
        val dati = Avvisi.fine(timer)
        assertEquals(Avvisi.CANALE_FINE, dati.canale)
        assertEquals("Recupero finito", dati.titolo)
        assertEquals("Tocca a te: panca piana", dati.testo)
        assertNull(dati.contaFinoA)
        assertNull(dati.scadeTraMs)
    }
}
