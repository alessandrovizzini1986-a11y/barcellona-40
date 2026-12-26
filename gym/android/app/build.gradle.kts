import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Il sito che la WebView carica. Per provare contro un server locale:
//   -PurlApp=http://localhost:PORTA/barcellona-40/gym/   (solo debug: il traffico in chiaro è permesso solo lì)
val urlApp = providers.gradleProperty("urlApp")
    .orElse("https://alessandrovizzini1986-a11y.github.io/barcellona-40/gym/").get()
require(Regex("""https?://[^\s"\\?#]+/""").matches(urlApp)) {
    "urlApp deve essere un indirizzo http(s) che finisce con «/», senza query né frammento: $urlApp"
}

android {
    namespace = "it.ironhorse.gym"
    // 36 lo chiedono androidx.core 1.17 e activity 1.12; il comportamento sul telefono lo decide targetSdk.
    compileSdk = 36

    defaultConfig {
        applicationId = "it.ironhorse.gym"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "3.0.0"
        buildConfigField("String", "URL_APP", "\"$urlApp\"")
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
        }
        release {
            // Niente firma qui: l'APK esce «unsigned» e si firma dopo con firma/firma.sh (vedi firma/LEGGIMI.md).
            isMinifyEnabled = false
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    testOptions {
        unitTests.isIncludeAndroidResources = true   // serve a Robolectric
    }

    lint {
        // Scelte fatte apposta: targetSdk 35 è quello richiesto, e le librerie sono le ultime versioni collaudate
        // che reggono Gradle 8.14.3 (le più nuove vogliono AGP 9).
        disable += setOf("OldTargetApi", "GradleDependency", "AndroidGradlePluginVersion")
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_17
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.activity:activity-ktx:1.12.4")
    implementation("androidx.webkit:webkit:1.15.0")
    implementation("androidx.core:core-splashscreen:1.2.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.16.1")
}
