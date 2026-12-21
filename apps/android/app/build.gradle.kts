import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

// Upload key for Play App Signing (same layout as Nominute). The properties file lives outside
// the repository: ~/.vioi-android/keystore.properties by default, or the path in
// VIOI_KEYSTORE_PROPERTIES, or apps/android/keystore.properties (gitignored).
val keystoreProperties: Properties? = run {
    val candidates = listOfNotNull(
        System.getenv("VIOI_KEYSTORE_PROPERTIES"),
        rootProject.file("keystore.properties").path,
        "${System.getProperty("user.home")}/.vioi-android/keystore.properties",
    )
    candidates.map(::File).firstOrNull { it.isFile }?.let { file ->
        Properties().apply { file.inputStream().use { load(it) } }
    }
}

android {
    namespace = "app.vioi.android"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.vioi.android"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        // Empty until the production API exists (M1). The app must not call any server before then.
        buildConfigField("String", "API_BASE_URL", "\"\"")
    }

    signingConfigs {
        if (keystoreProperties != null) {
            create("release") {
                storeFile = file(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }

    // Brand tokens are generated once in brand/dist and shared with iOS and the web.
    sourceSets["main"].java.srcDir("../../../brand/dist")

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    androidResources { generateLocaleConfig = true }
    bundle { language { enableSplit = false } }
    packaging { resources { excludes += "/META-INF/{AL2.0,LGPL2.1}" } }
    testOptions { unitTests.isReturnDefaultValues = true }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.foundation)
    implementation(libs.androidx.compose.material3)
    debugImplementation(libs.androidx.compose.ui.tooling)
    testImplementation(libs.junit)
}
