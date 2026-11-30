package app.vioi.android

import app.vioi.design.VioiColor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

class WelcomeTest {
    @Test fun applicationIdMatchesStoreRecord() {
        assertEquals("app.vioi.android", BuildConfig.APPLICATION_ID)
    }

    @Test fun noServerIsConfiguredBeforeTheApiExists() {
        assertEquals("", BuildConfig.API_BASE_URL)
    }

    @Test fun lightAndDarkUseDifferentGrounds() {
        assertNotEquals(welcomeColors(false).bg, welcomeColors(true).bg)
        assertEquals(VioiColor.forest800, welcomeColors(false).strong)
    }
}
