package it.ironhorse.gym

import it.ironhorse.gym.ponte.gestori.Vibra
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class VibraTest {
    @Test
    fun `lo schema del web diventa tempi che cominciano da spento`() {
        assertArrayEquals(longArrayOf(0, 200), Vibra.tempi(listOf(200.0)))
        assertArrayEquals(longArrayOf(0, 200, 100, 300), Vibra.tempi(listOf(200.0, 100.0, 300.0)))
        assertArrayEquals(longArrayOf(0, 0, 50, 80), Vibra.tempi(listOf(0.0, 50.0, 80.9)))
    }

    @Test
    fun `niente da vibrare ferma la vibrazione`() {
        assertNull(Vibra.tempi(emptyList()))
        assertNull(Vibra.tempi(listOf(0.0)))
        assertNull(Vibra.tempi(listOf(0.0, 500.0)))      // solo una pausa
        assertNull(Vibra.tempi(listOf(-5.0, 100.0, -1.0)))
    }

    @Test
    fun `tetti come navigator vibrate`() {
        assertArrayEquals(longArrayOf(0, 10_000, 0, 1), Vibra.tempi(listOf(60_000.0, -3.0, 1.0)))
        assertEquals(100, Vibra.tempi(List(500) { 10.0 })!!.size)   // lo zero iniziale più 99 passi
    }
}
