plugins { id("com.android.application") }

android {
    namespace = "net.riostore.scanner"
    compileSdk = 34
    defaultConfig {
        applicationId = "net.riostore.scanner"
        minSdk = 24
        targetSdk = 34
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "1." + (System.getenv("GITHUB_RUN_NUMBER") ?: "0")
    }
    signingConfigs {
        create("release") {
            // The CI keeps one keystore (cached) so every new APK installs over the old one.
            storeFile = file(System.getenv("RIO_KS_PATH") ?: "debug.keystore")
            storePassword = System.getenv("RIO_KS_PASS") ?: "android"
            keyAlias = System.getenv("RIO_KS_ALIAS") ?: "androiddebugkey"
            keyPassword = System.getenv("RIO_KS_PASS") ?: "android"
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
