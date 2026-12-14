# Einreichung Deutsch

## Projekttitel

un4scene – Browserbasierte 3D-Previsualisierung

## Kurzbeschreibung

un4scene macht Szenen bereits vor dem Dreh als veränderbare 3D-Probe im Browser erlebbar. Regie und Team können Figuren positionieren, Bewegungen und Reaktionen zeitlich abstimmen, Kameraperspektiven prüfen und Inszenierungsvarianten vergleichen. Ein optionaler KI-Director schlägt Änderungen vor, die erst nach Prüfung und Bestätigung übernommen werden.

## Welches Problem lösen wir?

Ein Drehbuch beschreibt eine Szene in Worten. Wie sich Bewegungen, Reaktionen und Kameraperspektiven räumlich und zeitlich zueinander verhalten, lässt sich daraus jedoch nur begrenzt gemeinsam beurteilen. Missverständnisse werden häufig erst bei der Probe sichtbar. Für frühe Entscheidungen brauchen Filmteams eine Möglichkeit, Varianten anschaulich auszuprobieren und zu besprechen.

## Unsere Lösung

un4scene ist ein browserbasierter Prototyp für die 3D-Previsualisierung. Ein Drehbuch kann importiert, in einer Szenenaufgliederung vorbereitet und als Ausgangspunkt für die Inszenierung verwendet werden. Figuren, Bewegungen, Reaktionen und Kameras lassen sich anschließend direkt bearbeiten.

Reaktionen können an konkrete Ereignisse einer Aktion gekoppelt werden. Wird die auslösende Aktion zeitlich verschoben, folgen die verknüpften Reaktionen. Dieselbe Szene lässt sich abspielen oder an einen beliebigen Zeitpunkt setzen. Mit Takes können unterschiedliche Inszenierungen getrennt erprobt werden. Kameraeinstellungen und Shotlisten helfen, die Planung weiterzugeben.

Der optionale KI-Director übersetzt Regieanweisungen in strukturierte Änderungsvorschläge. Die Anwendung prüft diese gegen die Szene und die vorhandenen Animationen und zeigt eine Vorschau. Die Entscheidung über die Übernahme bleibt beim Menschen.

## Was funktioniert bereits?

- Eine interaktive 3D-Bühne mit mehreren Figuren und einer Bibliothek vorhandener Animationen.
- Bearbeiten von Positionen, Aktionen und ereignisabhängigen Reaktionen; Abspielen und Scrubbing über eine gemeinsame Timeline.
- Kameraeinstellungen mit veränderbarer Brennweite und synchronen Ansichten.
- Getrennte Takes zum Erproben und Vergleichen von Varianten.
- Validierung und Vorschau von Regievorschlägen; vorbereitete Beispiele funktionieren auch ohne API-Schlüssel.
- Import und Export von Projekten sowie Shotlisten und Storyboard-Export.

Die beigefügten Medien zeigen diese Arbeitsweise anhand einer neutralen Gruppendemo. Die dort verwendeten Regiebeispiele sind vorbereitet und benötigen keinen Live-KI-Aufruf.

## Was funktioniert noch nicht oder ist begrenzt?

Der Prototyp verwendet vereinfachte Mannequins und vorhandene Animationsclips. Beliebige Schauspielaktionen entstehen nicht automatisch aus einem Drehbuch oder einer Regieanweisung. Nicht vorhandene Bewegungen müssen durch passende vorhandene Clips, prozedurale Ergänzungen oder zusätzliche Motion-Daten gelöst werden.

Kameraeinstellungen sind statisch; Kamerafahrten, automatischer Schnitt und ein integrierter Videoexport sind noch nicht umgesetzt. Die optionale iPhone-Anbindung und Webcam-Bewegungserfassung benötigen weitere Tests mit echter Hardware. Die KI-Ergebnisse hängen vom verwendeten Modell ab. OpenAI- und OpenRouter-Chatprofile sind laut Projektdokumentation bisher mit simulierten Antworten, nicht mit echten Schlüsseln geprüft.

## Modelle, Tools und Bibliotheken

JavaScript, HTML und CSS; Three.js r187 für die 3D-Darstellung; Quaternius Universal Animation Library 1 und 2, jeweils die freie Standard-Ausgabe, für Mannequins und Animationen; Playwright und Node.js für Tests. Optional sind KI-Anbieter über eine gemeinsame Schnittstelle angebunden. Weitere Komponenten für Sprache und Bewegungserfassung sind in der beigefügten Technikliste aufgeführt.

## Team und Rollen

**Teamname: un4scene**

- Henrike Wiemann – AI Expert
- Omio Horo – Software Developer
- Peer – Director

## Links und Medien

Die fünf Screenshots liegen im Unterordner `screenshots`; Bildunterschriften stehen in dessen README. Der Demo-Ablauf und der Sprechertext liegen in `05-demo-ablauf.md`.

**Intern vor dem Einfügen in das Formular ergänzen:** Video hochladen und gegebenenfalls Video-URL einsetzen. Peers Nachnamen sowie das tatsächlich eingesetzte KI-Modell bestätigen. Repository- und Prototyp-Link erst nach der Prüfung in `06-pruefung-und-offene-punkte.md` übernehmen.
