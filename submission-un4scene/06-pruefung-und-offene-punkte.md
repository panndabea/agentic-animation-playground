# Prüfung und offene Punkte

Stand: 3. Dezember 2026. Dieses Paket ist ein lokaler Entwurf. Es wurde keine Plattform-Einreichung vorgenommen.

## Anforderungen und Status

| Gefordert | Material | Noch offen |
|---|---|---|
| Titel und 2–3 Sätze | Deutsche und englische Kurzbeschreibung, jeweils drei Sätze | Vorgeschlagenen Projekttitel bei Bedarf anpassen |
| Problem, Lösung, Funktionsstand, Grenzen | Deutsche und englische Einreichungstexte | Inhaltlich vom Team gegenlesen |
| Demo-Video, höchstens 3 Minuten | Stumme Bildschirmdemo als WebM und deutsche Untertitel; zusätzlich Plan und Sprechertext | Video im Zielportal hochladen und abspielen; Formatunterstützung dort prüfen |
| 3–5 Screenshots | Fünf PNG-Aufnahmen der neutralen Gruppendemo | Vom Team für die Abgabe auswählen |
| Modelle, Tools, Bibliotheken | Technikliste | Tatsächlich verwendetes Regiemodell bestätigen |
| Team und Rollen | In den Texten und als CSV | Peers Nachname |
| Repository oder Prototyp, falls vorhanden | Vorhandene Links unten | Bereinigten Zugang prüfen, dann ins Formular übernehmen |
| Keine Challenge-Daten oder -Assets | Keine entsprechenden Quelldateien im Paket | Externe Links gesondert prüfen |

## Link-Vorschläge zur Prüfung

- Repository: https://github.com/panndabea/agentic-animation-playground
- Bestehender Prototyp: https://panndabea.github.io/agentic-animation-playground/
- Direkte neutrale Startansicht für einen frischen Browser: https://panndabea.github.io/agentic-animation-playground/?landing=0

Die Links stammen aus dem Repository. Ihre aktuelle externe Erreichbarkeit wurde für dieses Paket nicht verifiziert. Der Standardstart des vorhandenen Prototyps bietet die Challenge-Beispielszene an; das Repository enthält zugehörige Inhalte. Auch der direkte neutrale Einstieg entfernt diese Inhalte nicht aus der Anwendung. Deshalb sind diese Links noch keine freigegebene, bereinigte Abgabe. Falls solche Inhalte nicht zugänglich gemacht werden dürfen, einen bereinigten Prototyp beziehungsweise ein bereinigtes Repository verwenden oder den optionalen Link weglassen. Ein privates Repository allein entfernt die Daten nicht.

## Daten und Medien

Die Bilder und eine etwaige Aufnahme dieses Pakets sollen ausschließlich die mitgelieferte Gruppendemo zeigen. Es werden weder das Challenge-Drehbuch noch die Beispielszene mit ihren Figuren und Dialogen als Abgabemedium übernommen. Die Mannequins und Animationen der neutralen Demo stammen von Quaternius unter CC0; die Anwendung stellt sie dar, Rohdateien werden nicht in dieses Paket kopiert.

Keine API-Schlüssel verwenden. Für die vorbereiteten Regiebeispiele ist keine externe KI-Verbindung erforderlich. Die Teamrollen stammen aus den Angaben des Nutzers; zusätzliche Verantwortlichkeiten oder Testergebnisse werden nicht unterstellt.

## Grundlage der Aussagen

- Produktumfang und Grenzen: `README.md`, `docs/known-limitations.md` und Funktionsdokumentation im Projektstamm.
- Technik und Lizenzen: `package.json`, `ASSET_CREDITS.md` und vorhandene Implementierung.
- Neutrale Demo: `js/core/scene.js`, Gruppendemo mit Lena, Tom und Mara.
- Frist und Pflichtfelder: im Chat bereitgestellter Anforderungstext; keine zusätzliche offizielle Plattformprüfung.

Die Texte behaupten keine erfolgreiche Hardwareprüfung und keine Live-KI-Generierung in den Medien. Angaben über ältere Tests sind als Aussagen der Projektdokumentation gekennzeichnet.

## Aktuelle Prüfungen

- `npm test`: 184 Tests bestanden, keine Fehler und keine übersprungenen Tests.
- `npm run docs:check`: 78 Dokumentationsdateien erfolgreich geprüft. Die neuen lokalen Abgabetexte liegen außerhalb des von diesem Befehl geprüften Doku-Verzeichnisses; ihre Dateilinks werden separat geprüft.
- `npm run docs:build`: erfolgreich.
- Relevante vorhandene Playwright-Tests: drei bestanden. Geprüft wurden die vorbereiteten Regiebeispiele und die Übereinstimmung von direktem Seeking und Wiedergabe einschließlich Knochenposen.
- Medienaufnahme mit Playwright gegen die echte lokale Anwendung: nur die Gruppendemo, keine Dialogdaten, keine externen Requests; keine JavaScript-Laufzeitfehler oder fehlgeschlagenen Requests.
- Die fünf PNGs sind visuell geprüft und haben jeweils 1440 × 900 Pixel. Die WebM-Aufnahme wurde anhand ihrer Metadaten und repräsentativer Videoframes geprüft: 1:27,84 Minuten, 1440 × 900 Pixel, VP9, 25 Bilder pro Sekunde, keine Tonspur. Die Untertitel sind kurze deutsche Erläuterungen zur stummen Demo, keine Transkription einer Tonspur. Die komplette Aufnahme wurde nicht in Echtzeit durchgesehen; das Abspielen auf der Zielplattform ist noch offen.

Kein App-Code und keine öffentliche Schnittstelle wurden geändert. Eine erneute vollständige Browser-Suite sowie reale iPhone-, Webcam- oder Live-Provider-Tests gehören nicht zu dieser Dokumenten- und Medienvorbereitung.
