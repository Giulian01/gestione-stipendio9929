import java.util.Properties

plugins {
    id("com.android.application")
    kotlin("android")
    kotlin("plugin.compose")
}

/**
 * La chiave di firma sta fuori dal repository. Il percorso del file keystore.properties
 * (storeFile, storePassword, keyAlias, keyPassword) si passa con -Pfirma=/percorso/keystore.properties.
 */
val signingFile = (findProperty("firma") as String?)?.let(::file)

android {
    namespace = "it.gestionestipendio.watch"
    compileSdk = 36

    defaultConfig {
        applicationId = "it.gestionestipendio.watch"
        minSdk = 30
        targetSdk = 35
        versionCode = 3
        versionName = "0.3"
        buildConfigField("String", "GOOGLE_AUTH_URL", "\"https://oauth2.googleapis.com\"")
        buildConfigField("String", "GOOGLE_API_URL", "\"https://www.googleapis.com\"")
    }

    // Icone delle curiosità e carattere, gli stessi del widget per il telefono
    sourceSets["main"].res.srcDir("../comuni/res")

    signingConfigs {
        if (signingFile != null) create("release") {
            val props = Properties().apply { signingFile.inputStream().use(::load) }
            storeFile = signingFile.resolveSibling(props.getProperty("storeFile"))
            storePassword = props.getProperty("storePassword")
            keyAlias = props.getProperty("keyAlias")
            keyPassword = props.getProperty("keyPassword")
        }
    }

    buildTypes {
        debug {
            // -PgoogleFinto=http://10.0.2.2:8099 per provare sull'emulatore senza un account vero
            (findProperty("googleFinto") as String?)?.let {
                buildConfigField("String", "GOOGLE_AUTH_URL", "\"$it\"")
                buildConfigField("String", "GOOGLE_API_URL", "\"$it\"")
            }
        }
        release {
            // Senza R8 finché l'app non è stata provata su un orologio vero: gira lo stesso codice dei test
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    testOptions.unitTests {
        isIncludeAndroidResources = true
        // Robolectric legge l'indirizzo dei buffer per disegnare il testo curvo dell'orologio
        all {
            it.jvmArgs("--add-opens=java.base/java.nio=ALL-UNNAMED")
            it.systemProperty("robolectric.pixelCopyRenderMode", "hardware")
            it.systemProperty("roborazzi.test.record", "true")
        }
    }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

dependencies {
    implementation(project(":core"))
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.4")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.4")
    implementation("androidx.wear.compose:compose-material3:1.6.2")
    implementation("androidx.wear.compose:compose-foundation:1.6.2")
    implementation("androidx.wear:wear-remote-interactions:1.1.0")
    implementation("androidx.work:work-runtime-ktx:2.10.5")
    implementation("androidx.concurrent:concurrent-futures:1.3.0")
    implementation("androidx.wear.tiles:tiles:1.6.2")
    implementation("androidx.wear.protolayout:protolayout:1.4.2")
    implementation("androidx.wear.protolayout:protolayout-material3:1.4.2")
    implementation("androidx.wear.watchface:watchface-complications-data-source-ktx:1.2.1")

    testImplementation("androidx.work:work-testing:2.10.5")
    testImplementation("androidx.test:core:1.7.0")
    testImplementation("com.squareup.okhttp3:mockwebserver:4.12.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.16")
    testImplementation("io.github.takahirom.roborazzi:roborazzi:1.50.0")
    testImplementation("io.github.takahirom.roborazzi:roborazzi-compose:1.50.0")
    testImplementation("androidx.compose.ui:ui-test-junit4:1.9.4")
    // Disegna i riquadri nei test: le sue risorse devono stare nell'app di prova
    debugImplementation("androidx.wear.tiles:tiles-renderer:1.6.2")
    debugImplementation("androidx.compose.ui:ui-test-manifest:1.9.4")
}
