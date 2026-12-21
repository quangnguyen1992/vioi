package app.vioi.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import app.vioi.design.VioiSemanticDark
import app.vioi.design.VioiSemanticLight

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { WelcomeScreen() }
    }
}

/** Colours the welcome screen uses, resolved from the shared brand tokens. */
data class WelcomeColors(val bg: androidx.compose.ui.graphics.Color, val strong: androidx.compose.ui.graphics.Color, val muted: androidx.compose.ui.graphics.Color)

fun welcomeColors(dark: Boolean): WelcomeColors =
    if (dark) WelcomeColors(VioiSemanticDark.bg, VioiSemanticDark.textStrong, VioiSemanticDark.textMuted)
    else WelcomeColors(VioiSemanticLight.bg, VioiSemanticLight.textStrong, VioiSemanticLight.textMuted)

@Composable
fun WelcomeScreen() {
    val c = welcomeColors(isSystemInDarkTheme())
    Column(
        Modifier.fillMaxSize().background(c.bg).safeDrawingPadding().padding(horizontal = 24.dp, vertical = 24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Spacer(Modifier.weight(1f))
        Text("Vioi", color = c.strong, fontFamily = FontFamily.Serif, fontWeight = FontWeight.Bold, fontSize = 56.sp)
        Spacer(Modifier.height(16.dp))
        Text(stringResource(R.string.welcome_slogan), color = c.strong, fontFamily = FontFamily.Serif, fontSize = 24.sp)
        Spacer(Modifier.height(16.dp))
        Text(stringResource(R.string.welcome_body), color = c.muted, fontSize = 17.sp, lineHeight = 24.sp)
        Spacer(Modifier.weight(1f))
        Text(stringResource(R.string.welcome_legal), color = c.muted, fontSize = 13.sp, lineHeight = 18.sp)
    }
}
