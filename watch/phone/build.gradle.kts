import java.util.Properties

plugins {
    id("com.android.application")
    kotlin("android")
}

/** Stessa chiave dell'orologio, fuori dal repository: vedi README. */
val signingFile = (findProperty("firma") as String?)?.let(::file)

android {
    namespace = "it.gestionestipendio.telefono"
    compileSdk = 36

    defaultConfig {
        // Google riconosce l'app da questo nome e dalla chiave di firma: non cambiarli
        applicationId = "it.gestionestipendio.telefono"
        minSdk = 26
        targetSdk = 36
        versionCode = 2
        versionName = "1.1"
    }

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
        release {
            // Senza R8 finché non è stata provata su un telefono vero: gira lo stesso codice dei test
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    testOptions.unitTests.isIncludeAndroidResources = true
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

dependencies {
    implementation(project(":core"))
    implementation("androidx.activity:activity-ktx:1.11.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.9.4")
    implementation("androidx.work:work-runtime-ktx:2.10.5")
    implementation("com.google.android.gms:play-services-auth:22.0.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.10.2")

    testImplementation("androidx.test:core:1.7.0")
    testImplementation("androidx.work:work-testing:2.10.5")
    testImplementation("com.squareup.okhttp3:mockwebserver:4.12.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.16")
}
