package it.ironhorse.gym

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.xmlpull.v1.XmlPullParser
import java.io.File

/** Le scorciatoie dell'icona: ciò che Android legge dal file, e l'Activity di passaggio che riceve il tocco. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ScorciatoieTest {
    private val app: Context get() = RuntimeEnvironment.getApplication()
    private val spazio = "http://schemas.android.com/apk/res/android"

    @Test
    fun `le scorciatoie puntano all'Activity di passaggio di questa app, con la loro azione`() {
        // (id, pacchetto, classe, nome dell'extra, valore) di ogni scorciatoia, nell'ordine del file
        val trovate = mutableListOf<List<String?>>()
        val xml = app.resources.getXml(R.xml.scorciatoie)
        var id: String? = null
        var bersaglio: Pair<String?, String?>? = null
        while (xml.next() != XmlPullParser.END_DOCUMENT) {
            if (xml.eventType != XmlPullParser.START_TAG) continue
            when (xml.name) {
                "shortcut" -> {
                    id = xml.getAttributeValue(spazio, "shortcutId")
                    assertTrue("etichetta breve", xml.getAttributeResourceValue(spazio, "shortcutShortLabel", 0) != 0)
                    assertTrue("etichetta lunga", xml.getAttributeResourceValue(spazio, "shortcutLongLabel", 0) != 0)
                    assertTrue("icona", xml.getAttributeResourceValue(spazio, "icon", 0) != 0)
                }
                "intent" -> {
                    assertEquals(Intent.ACTION_VIEW, xml.getAttributeValue(spazio, "action"))
                    bersaglio = xml.getAttributeValue(spazio, "targetPackage") to xml.getAttributeValue(spazio, "targetClass")
                }
                "extra" -> trovate += listOf(
                    id, bersaglio?.first, bersaglio?.second,
                    xml.getAttributeValue(spazio, "name"), xml.getAttributeValue(spazio, "value"),
                )
            }
        }
        val passaggio = Scorciatoia::class.java.name
        assertEquals(
            listOf(
                listOf("oggi", app.packageName, passaggio, MainActivity.EXTRA_AZIONE, "oggi"),
                listOf("storico", app.packageName, passaggio, MainActivity.EXTRA_AZIONE, "storico"),
            ),
            trovate,
        )
        assertEquals("Oggi", app.getString(R.string.scorciatoia_oggi))
        assertEquals("Storico", app.getString(R.string.scorciatoia_storico))
    }

    @Test
    fun `la copia della variante debug cambia solo nel pacchetto`() {
        val release = File("src/main/res/xml/scorciatoie.xml").readText()
        val debug = File("src/debug/res/xml/scorciatoie.xml").readText()
        val pacchetto = Scorciatoia::class.java.`package`!!.name
        assertTrue(release.contains("android:targetPackage=\"$pacchetto\""))
        assertEquals(release.replace("android:targetPackage=\"$pacchetto\"", "android:targetPackage=\"$pacchetto.debug\""), debug)
    }

    @Test
    fun `il manifest aggancia le scorciatoie all'icona e tiene l'Activity di passaggio fuori dal task dell'app`() {
        val gestore = app.packageManager
        val principale = gestore.getActivityInfo(ComponentName(app, MainActivity::class.java), PackageManager.GET_META_DATA)
        assertEquals(R.xml.scorciatoie, principale.metaData.getInt("android.app.shortcuts"))
        val passaggio = gestore.getActivityInfo(ComponentName(app, Scorciatoia::class.java), 0)
        assertFalse(passaggio.exported)
        assertNull("affinità vuota: un task a parte", passaggio.taskAffinity)
        assertEquals(android.R.style.Theme_NoDisplay, passaggio.theme)
    }

    @Test
    fun `l'Activity di passaggio manda l'azione a MainActivity e si chiude`() {
        for (azione in listOf("oggi", "storico")) {
            val a = Robolectric.buildActivity(Scorciatoia::class.java, Intent(Intent.ACTION_VIEW).putExtra("azione", azione))
                .create().get()
            assertTrue(a.isFinishing)
            val avvio = shadowOf(a).nextStartedActivity
            assertEquals(ComponentName(app, MainActivity::class.java), avvio.component)
            assertEquals(azione, avvio.getStringExtra(MainActivity.EXTRA_AZIONE))
            assertTrue(avvio.flags and Intent.FLAG_ACTIVITY_NEW_TASK != 0)
            assertEquals("niente che svuoti il task dell'app", 0, avvio.flags and Intent.FLAG_ACTIVITY_CLEAR_TASK)
        }
        // senza azione apre l'app e basta
        val a = Robolectric.buildActivity(Scorciatoia::class.java).create().get()
        assertTrue(a.isFinishing)
        assertNull(shadowOf(a).nextStartedActivity.getStringExtra(MainActivity.EXTRA_AZIONE))
    }
}
