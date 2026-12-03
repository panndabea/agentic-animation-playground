# Demo-Video

`demo-un4scene.webm` ist eine **1:27,84 Minuten lange stumme Bildschirmaufnahme** der echten Anwendung in 1440 × 900 Pixeln (WebM/VP9, 25 Bilder pro Sekunde, etwa 16,3 MB). Sie zeigt die neutrale Gruppendemo: Wiedergabe, Timeline, Kameraansichten, einen neuen Take und die Vorschau sowie Übernahme eines vorbereiteten Regiebeispiels. Das Beispiel benötigt keinen Live-KI-Aufruf. Die Aufnahme bleibt unter der erlaubten Länge von drei Minuten.

`demo-un4scene.de.vtt` enthält kurze deutsche Erläuterungen als zuschaltbare Untertitel. Es gibt keine Tonspur. Ein deutscher Sprechertext für eine eigene vertonte Fassung steht in `../05-demo-ablauf.md`.

## Ansehen

Die WebM-Datei kann in einem kompatiblen Browser oder Videoplayer geöffnet werden. Für die Vorschau mit Untertiteln bei laufendem Projektserver diese Adresse verwenden:

http://localhost:8080/submission-un4scene/video/ansehen.html

Die Vorschau lädt ausschließlich Dateien aus diesem Verzeichnis. Sie benötigt keinen Internetzugriff. Beim Öffnen der HTML-Datei direkt vom Dateisystem können Browser die separate Untertiteldatei blockieren; über den lokalen Server funktioniert sie.

## Hochladen

Die Plattform wurde nicht geprüft. Vor der Abgabe kontrollieren, dass sie WebM akzeptiert und das hochgeladene Video abspielt. Falls sie ausschließlich MP4 annimmt, die Aufnahme vorher lokal konvertieren. Die separate VTT-Datei wird beim Upload einer WebM-Datei nicht automatisch eingeblendet. Wenn das Portal Untertitel unterstützt, die VTT zusätzlich hinterlegen; andernfalls die verständliche Bildschirmdemo ohne Ton verwenden oder eine vertonte Fassung aufnehmen.

## Neu erstellen

Im Projektstamm den App-Server starten und anschließend ausführen:

```bash
node submission-un4scene/produktion/capture.mjs
```

Das Skript ersetzt ausschließlich die fünf erzeugten Screenshot-Dateien, die WebM-Datei, die Untertitel und das Aufnahmeprotokoll in diesem Paket. Es nutzt einen frischen Browserkontext und sperrt externe Requests. Die installierten Playwright-Entwicklungsabhängigkeiten und Chromium werden benötigt.
