package it.ironhorse.gym

import it.ironhorse.gym.timer.Sveglia
import it.ironhorse.gym.timer.Sveglia.Modo
import org.junit.Assert.assertEquals
import org.junit.Test

class SvegliaTest {
    @Test
    fun `fino ad Android 11 la sveglia e sempre esatta`() {
        for (sdk in 26..30) {
            assertEquals(Modo.ESATTA, Sveglia.modo(sdk, permessa = false))
            assertEquals(Modo.ESATTA, Sveglia.modo(sdk, permessa = true))
        }
    }

    @Test
    fun `da Android 12 e esatta solo col permesso, altrimenti elastica`() {
        for (sdk in 31..36) {
            assertEquals(Modo.ESATTA, Sveglia.modo(sdk, permessa = true))
            assertEquals(Modo.ELASTICA, Sveglia.modo(sdk, permessa = false))
        }
    }
}
