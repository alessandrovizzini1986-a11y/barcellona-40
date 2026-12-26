// Solo per le reti dove Maven Central risponde «429 Too Many Requests» (indirizzo condiviso da troppi): manda le
// richieste per Maven Central al suo specchio ufficiale su Google Cloud. Il progetto resta su mavenCentral().
//   SPECCHIO_MAVEN=1 ./costruisci.sh …        oppure        ./gradlew --init-script gradle/specchio-maven.init.gradle.kts …
val specchio = "https://maven-central.storage-download.googleapis.com/maven2/"

fun RepositoryHandler.suSpecchio() = withType<MavenArtifactRepository>().all {
    if (url.toString().startsWith("https://repo.maven.apache.org/maven2")) setUrl(specchio)
}

beforeSettings {
    pluginManagement.repositories.suSpecchio()
    dependencyResolutionManagement.repositories.suSpecchio()
}

// Anche Robolectric scarica da Maven Central (l'Android su cui girano i test), al primo avvio.
allprojects {
    tasks.withType<Test>().configureEach { systemProperty("robolectric.dependency.repo.url", specchio) }
}
