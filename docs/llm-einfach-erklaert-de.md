---
status: verified
verified: 2026-12-04
---

# Der LLM-Teil von Agentic Previs – von null verstehen und selbst nachbauen

Du brauchst für diese Anleitung kein Vorwissen über künstliche Intelligenz. Wir beginnen bei der Frage, was ein Sprachmodell überhaupt macht, und arbeiten uns bis zu einem kleinen lauffähigen Nachbau vor. Programmierbegriffe werden dort erklärt, wo wir sie zum ersten Mal brauchen.

**Unser Thema ist ausschließlich der LLM-Teil dieses Projekts:** Wie wird aus Drehbuchtext oder einer Regieanweisung eine brauchbare Antwort? Welche Informationen bekommt das Modell? Was prüft das Programm? Wann verändert sich die Szene? Wie baut man diese Verbindung selbst?

Die vollständige 3D-Anwendung nachzubauen wäre ein eigenes Thema. Hier brauchst du weder 3D-Modelle noch Kameratracking oder Bewegungserfassung. Wir erklären die Animation nur so weit, wie sie zum Verständnis der LLM-Anbindung nötig ist.

**Stand dieser Erklärung:** der Quellcode im lokalen Arbeitsstand am 4. Dezember 2026. Die Beispiele mit kleinen eigenen Szenen sind Lernbeispiele. Sie sind ausdrücklich keine zusätzlichen Datenformate für die bestehende Anwendung. Es werden keine echten API-Schlüssel benötigt, um den ersten Nachbau auszuprobieren.

## Inhalt

1. [Die Grundidee in einem Satz](#die-grundidee-in-einem-satz)
2. [Was ein LLM ist und wie es antwortet](#was-ein-llm-ist-und-wie-es-antwortet)
3. [Die drei LLM-Aufgaben im Projekt](#die-drei-llm-aufgaben-im-projekt)
4. [Die wichtigsten Bausteine und Begriffe](#die-wichtigsten-bausteine-und-begriffe)
5. [Der ganze Weg einer Regieanweisung](#der-ganze-weg-einer-regieanweisung)
6. [Was genau im Prompt steht](#was-genau-im-prompt-steht)
7. [Welche Änderungen der Director vorschlagen darf](#welche-aenderungen-der-director-vorschlagen-darf)
8. [Warum Ereignisse wichtiger sind als geratene Sekunden](#warum-ereignisse-wichtiger-sind-als-geratene-sekunden)
9. [Wie die Verbindung zum Modell funktioniert](#wie-die-verbindung-zum-modell-funktioniert)
10. [Wie die Antwort geprüft wird](#wie-die-antwort-geprueft-wird)
11. [Wie Reparaturen funktionieren](#wie-reparaturen-funktionieren)
12. [Wie die Drehbuchanalyse funktioniert](#wie-die-drehbuchanalyse-funktioniert)
13. [Wie Fragen an eine Figur funktionieren](#wie-fragen-an-eine-figur-funktionieren)
14. [Was die KI hier nicht übernimmt](#was-die-ki-hier-nicht-uebernimmt)
15. [Ein vollständiger kleiner Nachbau ohne API-Schlüssel](#ein-vollstaendiger-kleiner-nachbau-ohne-api-schluessel)
16. [Den Nachbau Schritt für Schritt verstehen](#den-nachbau-schritt-fuer-schritt-verstehen)
17. [Ein echtes Modell anschließen](#ein-echtes-modell-anschliessen)
18. [So prüfst du, ob dein eigener Nachbau richtig arbeitet](#so-pruefst-du-ob-dein-eigener-nachbau-richtig-arbeitet)
19. [Typische Probleme und ihre Ursachen](#typische-probleme-und-ihre-ursachen)
20. [Wo du alles im Projekt wiederfindest](#wo-du-alles-im-projekt-wiederfindest)
21. [Kleines Wörterbuch zum Nachschlagen](#kleines-woerterbuch-zum-nachschlagen)
22. [Eine sinnvolle Reihenfolge für deinen eigenen Aufbau](#eine-sinnvolle-reihenfolge-fuer-deinen-eigenen-aufbau)

<a id="die-grundidee-in-einem-satz"></a>
## 1. Die Grundidee in einem Satz

**Das Sprachmodell übersetzt einen menschlichen Wunsch in einen strukturierten Vorschlag; das Programm prüft diesen Vorschlag, und ein Mensch entscheidet, ob er übernommen wird.**

Zum Beispiel:

> „Wenn Lackner auf den Tisch schlägt, soll Rothier für zwei Sekunden erstarren.“

Das Modell soll daraus etwa diese Information machen:

> „Es gibt eine Regel: Beim Aufprall von Lackners Tischschlag bekommt Rothier eine Erstarrung von 2.000 Millisekunden.“

Der Computer bekommt diese Information als Daten mit festgelegten Feldnamen. Wie solche Daten aussehen, sehen wir gleich.

Danach berechnet das Programm, wann der Aufprall stattfindet und welche Körperhaltung Rothier zu welchem Zeitpunkt hat. Die sichtbaren Bilder entstehen in der 3D-Anwendung.

Man kann sich die Rollen wie bei einem Theater vorstellen:

| Wer? | Aufgabe |
|---|---|
| Du | Sagst, was passieren soll. |
| Sprachmodell | Schreibt einen Vorschlag in die vereinbarte Form. |
| Prüfprogramm | Prüft, ob Figuren, Bewegungen und Zusammenhänge tatsächlich existieren. |
| Vorschau | Zeigt dir die geplanten Änderungen und mögliche Probleme. |
| Du | Bestätigst oder verwirfst den Vorschlag. |
| Ablaufberechnung | Rechnet aus den bestätigten Daten den genauen zeitlichen Ablauf aus. |
| Darstellung | Zeigt die Figuren und Bewegungen. |

Die praktische Reihenfolge lautet:

```text
Dein Text
   ↓
Auftrag + aktuelle Szenendaten + erlaubte Möglichkeiten
   ↓
Sprachmodell beim ausgewählten Anbieter
   ↓
Antworttext
   ↓
Als Daten lesen und inhaltlich prüfen
   ↓
Vorschau der Änderungen
   ↓
Deine ausdrückliche Bestätigung
   ↓
Bestätigte Szene → berechneter Ablauf → sichtbare Bewegung
```

Für einen brauchbaren Nachbau brauchst du diese Verbindung einschließlich Prüfung und Bestätigung. Nur einen Text an ein Modell zu schicken reicht dafür noch nicht.

<a id="was-ein-llm-ist-und-wie-es-antwortet"></a>
## 2. Was ein LLM ist und wie es antwortet

### 2.1 Die Abkürzung

**LLM** steht für **Large Language Model**, auf Deutsch ungefähr „großes Sprachmodell“.

Ein solches Modell wurde mit vielen Beispielen trainiert. Dabei wurden seine internen Zahlenwerte angepasst. Diese Zahlenwerte nennt man **Gewichte**. Sie beeinflussen, welche Textfortsetzung das Modell für passend hält.

Wenn wir im Projekt einen Auftrag senden, trainieren wir das Modell nicht neu. Wir benutzen ein bereits trainiertes Modell. Dieses Benutzen nennt man auch **Inferenz**.

### 2.2 Aus Text werden kleine Einheiten

Ein Modell verarbeitet Text in kleinen Einheiten, den **Tokens**. Ein Token kann ein Wortteil, ein kurzes Wort, ein Satzzeichen oder ein anderer Textbaustein sein. Ein Token entspricht also nicht immer genau einem Wort.

Aus diesen Einheiten berechnet das Modell schrittweise eine Antwort. Vereinfacht gefragt:

> „Welche nächste Texteinheit passt zu dem Auftrag und zu dem bisher vorhandenen Text?“

Das passiert wiederholt, bis die Antwort fertig ist oder eine Grenze erreicht wird.

Die Mathematik des Modelltrainings bauen wir hier nicht nach. Das Projekt verwendet ein fertiges Modell über eine Schnittstelle. Für den Nachbau dieses Projektteils brauchst du die Verarbeitung der Ein- und Ausgabe, keinen eigenen Trainingsrechner.

### 2.3 Warum das für unsere Anwendung nützlich ist

Menschen können denselben Wunsch sehr unterschiedlich ausdrücken:

- „Rothier soll beim Schlag einfrieren.“
- „Sobald die Hand auf dem Tisch landet, hält Rothier mitten in der Bewegung an.“
- „Beim Aufprall: Rothier zwei Sekunden stillhalten.“

Ein Modell kann diese Formulierungen oft auf dieselbe gewünschte Änderung zurückführen. Es kann dabei auch Namen, Satzbezüge und Reihenfolgen berücksichtigen.

Eine selbst geschriebene Liste mit Suchwörtern müsste viele Formulierungen einzeln abdecken. Das LLM übernimmt hier die sprachliche Übersetzungsarbeit.

### 2.4 Warum wir der Antwort trotzdem nicht blind vertrauen

Ein Modell kann einen plausiblen Text erzeugen, der sachlich falsch ist. Es könnte zum Beispiel eine Animation namens `Startle_Backwards` erfinden, obwohl die Anwendung diese Animation gar nicht geladen hat.

Oder es verwechselt zwei Figuren. Oder es liefert eine korrekt geschriebene Datenstruktur, die eine unmögliche Ereigniskette enthält.

Eine erfundene oder unbelegte Behauptung wird bei Sprachmodellen oft **Halluzination** genannt. Für unseren Aufbau bedeutet das ganz praktisch: Das Programm muss selbst nachprüfen, was nachprüfbar ist.

### 2.5 Was „wie und warum“ hier bedeutet

Wir können genau erklären:

- welchen Auftrag das Programm an das Modell schickt;
- welche Szenendaten es mitschickt;
- welche Antwortform verlangt wird;
- welche Prüfung einen Vorschlag akzeptiert oder ablehnt;
- warum der bestätigte Ablauf zu einer bestimmten Reaktion führt.

Wir können aus dem Antworttext nicht zuverlässig die vollständigen internen Überlegungen des Modells rekonstruieren. Auch ein vom Modell formulierter Begründungssatz ist zunächst eine weitere Modellantwort. Die belastbare technische Erklärung entsteht aus den tatsächlichen Eingaben, Regeln, Prüfergebnissen und berechneten Ereignissen.

### 2.6 Zufall, Temperatur und Wiederholbarkeit

Bei einer Anfrage kann die Anwendung einen Wert namens **Temperatur** übergeben. Er beeinflusst die Auswahl der Antwortfortsetzung, soweit das Modell diesen Parameter unterstützt.

Der Director verwendet im aktuellen Code `temperature: 0`. Die Drehbuchanalyse verwendet `0.1`, die Figurenfragen `0.4`. Lehnt der Anbieter den Parameter ab, kann der Dienst ihn beim nächsten Versuch weglassen.

Auch Temperatur 0 garantiert weder eine korrekte noch bei jeder Anfrage identische Antwort. Verlässlich wiederholbar ist anschließend das Abspielen derselben bestätigten Szene mit demselben berechneten Ablauf und denselben zugrunde liegenden Daten.

<a id="die-drei-llm-aufgaben-im-projekt"></a>
## 3. Die drei LLM-Aufgaben im Projekt

Der gemeinsame KI-Dienst kennt Aufgabenkennungen. Das sind kurze technische Namen, damit das Programm Anfragen unterscheiden kann.

| Aufgabe | Kennung im Code | Eingabe | Gewünschte Ausgabe |
|---|---|---|---|
| Drehbuchanalyse | `screenplay_breakdown` | Der Text einer ausgewählten Szene | Strukturierte Listen mit Figuren, Requisiten, Handlungen und Unklarheiten |
| Regie | `director_direction` | Regieanweisung plus aktueller Szenenkontext | Strukturierte Änderungsvorschläge |
| Fragen an Figuren | `actor_qa` | Frage plus relevante Daten einer Figur | Kurzer Antworttext |

Die Regieaufgabe umfasst mehrere Bedienoberflächen. Ein Wunsch aus Blocking, Requisitensteuerung oder bestimmten Korrekturhilfen kann in dieselbe Director-Vorschau münden. Dafür braucht nicht jede Oberfläche ihre eigene LLM-Anbindung.

**Wichtig für Vorführungen:** Das Projekt hat auch vorbereitete Beispiele. Ein vorbereiteter Regievorschlag oder ein kuratierter Drehbuch-Breakdown kann ohne neue Modellanfrage geladen werden. Die sichtbare Vorschau allein beweist daher nicht, dass gerade ein LLM aufgerufen wurde.

<a id="die-wichtigsten-bausteine-und-begriffe"></a>
## 4. Die wichtigsten Bausteine und Begriffe

### 4.1 Browser, JavaScript und Oberfläche

Der **Browser** ist das Programm, in dem du die Website öffnest.

**JavaScript** ist die Programmiersprache, mit der diese Anwendung Eingaben verarbeitet, Daten prüft und die Szene steuert.

Die **Oberfläche** sind die sichtbaren Schaltflächen, Textfelder und Fenster. Im Code wird sie häufig **UI** genannt, kurz für „User Interface“.

Das Projekt läuft als statische Browseranwendung. „Statisch“ bedeutet hier: Die Website besteht aus auslieferbaren Dateien. Die Anwendung selbst kann trotzdem interaktiv sein und Netzwerkverbindungen aufbauen.

### 4.2 Anbieter und Modell

Der **Anbieter**, auch **Provider**, betreibt die Schnittstelle, an die die Anwendung ihre Anfrage schickt.

Das **Modell** ist das konkret ausgewählte Sprachmodell hinter dieser Schnittstelle.

Ein Anbieter kann mehrere Modelle anbieten. Ein anderer Anbieter kann dieselbe Modellfamilie anbieten. Deshalb speichert das Projekt Anbieter und Modell getrennt.

Die vorhandenen Anbieter-Voreinstellungen stehen in `js/core/ai.js`. Sie umfassen Nebius, OpenAI, OpenRouter und einen benutzerdefinierten kompatiblen Endpunkt. Das sind die im Projekt hinterlegten Möglichkeiten; eine Voreinstellung garantiert noch keinen funktionierenden Zugang.

### 4.3 API, URL und Endpunkt

Eine **API** ist eine Schnittstelle, über die Programme miteinander sprechen. Du kannst sie dir wie einen vereinbarten Bestellschalter vorstellen: Eine Anfrage muss die erwartete Form haben, und die Antwort kommt ebenfalls in einer bestimmten Form zurück.

Eine **URL** ist eine Adresse. Die **Basis-URL** benennt den gemeinsamen Anfang der Anbieteradresse. Ein **Endpunkt** ist eine bestimmte Funktion unter dieser Adresse.

Bei einem kompatiblen Chat-Protokoll hängt der Dienst beispielsweise `chat/completions` an die Basis-URL. Die konkrete Zusammensetzung erledigt der zentrale Dienst.

### 4.4 API-Schlüssel

Ein **API-Schlüssel** weist die Anfrage einem Anbieterzugang zu. Über diesen Zugang können auch Kosten entstehen.

Er gehört zum Verbindungsaufbau. Er ist kein Bestandteil des Szenentexts und wird nicht in den Prompt eingebaut.

Das ist eine wichtige Unterscheidung: Der HTTP-Dienst des Anbieters erhält den Schlüssel zur Authentifizierung. Der Modellauftrag besteht aus den Nachrichten und den darin enthaltenen Daten.

### 4.5 Szene, ID und kanonische Daten

Eine **Szene** enthält die Daten, mit denen die Anwendung arbeitet: Figuren, Dialogzeilen, Handlungen, Requisiten, Kameras und Regeln.

Jedes wichtige Element hat eine **ID**, eine eindeutige Kennung. Beispiel:

```json
{
  "id": "rothier",
  "name": "Rothier"
}
```

`name` ist der Anzeigename. `id` ist die Kennung, auf die andere Daten verweisen.

**Kanonisch** bedeutet hier: Es gibt eine verbindliche Szenendarstellung. Der Director liefert einen Änderungsvorschlag für diese Daten. Er pflegt keine eigene zweite Szene mit abweichender Wahrheit.

### 4.6 JSON – ein ausgefülltes Formular für Programme

**JSON** ist eine Schreibweise für Daten. Zum Beispiel:

```json
{
  "actorId": "rothier",
  "durationMs": 2000,
  "enabled": true
}
```

Das liest du so:

| Schreibweise | Bedeutung |
|---|---|
| `{ ... }` | Ein Objekt, also eine Sammlung benannter Angaben |
| `"actorId"` | Ein Feldname |
| `:` | Trennt Feldname und Wert |
| `"rothier"` | Ein Textwert; Text steht in doppelten Anführungszeichen |
| `2000` | Eine Zahl |
| `true` | Wahr; der Gegenwert heißt `false` |
| `,` | Trennt die Angaben |
| `[ ... ]` | Eine Liste; sie kann mehrere Objekte oder andere Werte enthalten |
| `null` | Ein ausdrücklich leerer Wert |

Eine **Millisekunde** ist eine Tausendstelsekunde. Daher sind `2000` Millisekunden genau zwei Sekunden.

JSON kann keine Kommentare enthalten. Hinter dem letzten Feld steht kein zusätzliches Komma. Ein Text in einfachen Anführungszeichen ist kein gültiger JSON-Text.

**JSON ist eine Datenform, keine Erlaubnis zur Ausführung.** Die Anwendung führt den Modelltext nicht als JavaScript aus. Insbesondere braucht sie kein `eval()`, das Text als Programm ausführen würde.

<a id="der-ganze-weg-einer-regieanweisung"></a>
## 5. Der ganze Weg einer Regieanweisung

Wir bleiben bei diesem Wunsch:

> „Wenn Lackner auf den Tisch schlägt, soll Rothier für zwei Sekunden erstarren.“

### Schritt 1: Du gibst den Wunsch ein

Die Director-Oberfläche nimmt den Text entgegen. Wenn der Bezug auf die ausgewählte Figur aktiviert ist, ergänzt sie eine Beschreibung der aktuell ausgewählten Figur. So kann etwa „Er soll später reagieren“ einen Bezug erhalten.

Eine eingesprochene Anweisung wird zuerst in Text umgewandelt. Erst dieser Text kann anschließend zur Regieanfrage werden. Spracherkennung und Regieübersetzung sind getrennte Schritte.

### Schritt 2: Das Programm merkt sich den Ausgangsstand

Vor dem Warten auf die Antwort liest der Director die aktuelle **Revision** der Szene. Eine Revision ist eine Versionsnummer für den Szenenstand.

Warum? Während die Anfrage unterwegs ist, könnte die Szene verändert werden. Ein Vorschlag für die alte Szene soll dann nicht unbemerkt auf einen anderen Stand angewendet werden.

### Schritt 3: Das Programm baut die Nachrichten

`buildMessages(...)` in `js/core/director.js` stellt den Auftrag zusammen:

- allgemeine Regeln für den Director;
- die erlaubte Antwortform;
- relevante Daten der aktuellen Szene;
- verfügbare Animationen und Ereignisse;
- deine konkrete Anweisung;
- Informationen zum aktiven Take, wenn vorhanden.

Ein **Take** ist eine Variante einer Szene. Du kannst zum Beispiel in Take B eine spätere Reaktion ausprobieren und Take A zum Vergleich behalten.

### Schritt 4: Ein gemeinsamer Dienst verschickt die Anfrage

Die Oberfläche ruft `aiService.generate(...)` auf. Dieser Dienst wählt das Anbieterprofil und das Modell und passt den technischen Anfrageaufbau an.

Die Regieoberfläche muss dadurch nicht für jeden Anbieter einen eigenen Versandmechanismus besitzen.

### Schritt 5: Der Anbieter liefert eine Antwort

Der Anbieter antwortet mit einem technischen Antwortobjekt. Darin steckt der eigentliche Modelltext. Der Dienst liest diesen Text heraus und vereinheitlicht zusätzlich vorhandene Verbrauchsdaten.

**Zwei Hüllen sind zu unterscheiden:** Die HTTP-Antwort kann gültiges JSON sein, während der darin enthaltene Modelltext trotzdem kein gültiger Regievorschlag ist.

### Schritt 6: Modelltext wird als Daten gelesen

`parseModelJson(...)` versucht, ein JSON-Objekt aus dem Modelltext zu lesen.

Im echten Projekt kann diese Funktion unter anderem eine Markdown-Codeumrandung entfernen. Sie entfernt außerdem bestimmte `<think>...</think>`-Blöcke, falls sie vorkommen. Das ist Textbereinigung, keine Überprüfung einer Modellbegründung.

Falls der Text nicht als JSON gelesen werden kann, wird er abgelehnt. Die Szene bleibt unverändert.

### Schritt 7: Das Programm ergänzt verlässliche Verwaltungsdaten

Im Director wird die vor der Anfrage gemerkte Revision als `baseRevision` eingesetzt. Die Anwendung verlässt sich an dieser Stelle also nicht darauf, dass das Modell die richtige Revisionsnummer liefert.

Fehlt die Regienotiz, ergänzt die Oberfläche außerdem eine Notiz mit dem eingegebenen Anweisungstext.

### Schritt 8: Der Vorschlag wird inhaltlich geprüft

`validateDirection(...)` prüft unter anderem die Kennungen, erlaubte Änderungstypen, Clips und Ereignisbezüge. Es arbeitet mit einer Kopie der Szene.

Aus dieser Kopie wird ein Ablauf berechnet. Dabei können weitere Probleme sichtbar werden, zum Beispiel zyklische Abhängigkeiten oder ein nicht auflösbares Ereignis.

### Schritt 9: Du siehst eine Vorschau

Eine gültige Antwort führt zu einem überprüften Änderungsvorschlag. Die Oberfläche zeigt geplante Änderungen, Hinweise und gegebenenfalls Probleme an.

„Vorschau“ bedeutet hier zunächst eine Prüfung und Darstellung des vorgeschlagenen Ergebnisses. Die vorhandene Szene wird durch das Erzeugen dieser Vorschau noch nicht übernommen.

Die erste Schaltfläche heißt im aktuellen Director bei freien Eingaben **Apply direction**. Dieser Klick fordert zunächst einen Vorschlag an. Für die tatsächliche Übernahme gibt es anschließend **Apply & replay** in der Vorschau.

### Schritt 10: Du bestätigst ausdrücklich

Erst die Bestätigung übernimmt die Änderungen im ausgewählten Geltungsbereich: aktiver Take, neuer Take oder Basisszene.

Bei Szenenänderungen wird die Vorschau erneut geprüft. Die Übernahmeschaltfläche kontrolliert zusätzlich, ob der aktive Take noch zum Vorschlag passt. Bei Erfolg erfolgt die Änderung über die Bearbeitungsfunktionen der Anwendung und lässt sich rückgängig machen. Danach startet die Wiedergabe bei null.

### Schritt 11: Der bestätigte Ablauf läuft ohne weitere Modellanfrage

Das Programm berechnet aus der bestätigten Szene den Ablauf. Beim Abspielen oder Springen auf eine Zeitposition braucht es keine erneute sprachliche Interpretation.

Ein neuer LLM-Aufruf entsteht erst durch einen neuen entsprechenden Auftrag, zum Beispiel eine weitere Regieanweisung oder eine angeforderte Reparatur.

<a id="was-genau-im-prompt-steht"></a>
## 6. Was genau im Prompt steht

Ein **Prompt** ist der zusammengestellte Auftrag an das Modell. Im Projekt besteht er aus Nachrichten mit Rollen.

### 6.1 Die Rollen

| Rolle im Datenfeld `role` | Funktion in dieser Anwendung |
|---|---|
| `system` | Grundauftrag, Regeln und gewünschte Antwortform |
| `user` | Aktueller Szenenkontext und konkrete Regieanweisung |
| `assistant` | Bei einer Reparatur die vorherige, abgelehnte Modellantwort |

Die Rollennamen stehen auf Englisch, weil die verwendeten Schnittstellen diese Bezeichnungen erwarten. Der Inhalt einer Nutzeranweisung kann trotzdem Deutsch sein.

### 6.2 Was der Systemauftrag erklärt

Der Director-Auftrag sagt dem Modell sinngemäß:

> Du bist die Regiehilfe einer 3D-Anwendung. Übersetze den Wunsch in ein einzelnes JSON-Objekt. Verwende existierende Kennungen und Animationen. Nutze Ereignisse für Reaktionen. Erfinde keine Fähigkeiten. Erkläre Einschränkungen in den vorgesehenen Hinweisfeldern.

Der echte Prompt ist wesentlich ausführlicher. Er enthält auch Beispiele und Regeln für Bewegungsfolgen, Requisiten, Takes, Kameras, Notizen und Zeitänderungen.

**Warum so ausführlich?** Das Modell kennt die spezielle Szenensprache dieser Anwendung nicht automatisch. Die Nachricht beschreibt, welche Form von Antwort das Programm verarbeiten kann.

### 6.3 Welche Szenendaten mitgeschickt werden

Der Director sendet eine gezielt zusammengestellte Beschreibung, kein vollständiges Bild der Anwendung.

| Information | Warum das Modell sie braucht |
|---|---|
| Revision | Bezug auf den Szenenstand |
| Figuren mit IDs und Namen | Namen aus deinem Satz den richtigen Kennungen zuordnen |
| Persönlichkeit, Emotionslabel und Ruheanimation | Vorhandene Charakterisierung berücksichtigen |
| Handlungen und ihre Marker | Vorhandene Aktionen erkennen und Reaktionen an passende Momente hängen |
| Bestehende Regeln | Bestehende Reaktionen ändern oder beachten |
| Dialogkennungen und Textanfänge | An Sätze anknüpfen; der Director kürzt Dialogtext auf bis zu 90 Zeichen je Zeile |
| Gruppen | Wünsche wie „alle“ oder eine benannte Gruppe auflösen |
| Requisiten und Fähigkeiten | Nur vorhandene und erlaubte Objektaktionen vorschlagen |
| Regienotizen und deren Aktivierung | Bestehende Anweisungen berücksichtigen |
| Orte, benannte Ziele und Stühle | Begehbare Ziele korrekt benennen |
| Semantische Markerereignisse | Verfügbare Auslöser erkennen; die Liste ist im Prompt begrenzt |
| Kameras | Vorhandene Kameraeinstellungen berücksichtigen |
| Cliplisten und Dauern | Exakte Animationsnamen auswählen |
| Standardmarker der Clips | Bekannte Bewegungsmomente verwenden |
| Informationen über aufgenommene Bewegungen | Die tatsächlich vorhandene Aufnahme auswählen |
| Aktiver Take | Eine Änderung der gewünschten Variante zuordnen |

Die Begrenzungen sind wichtig: Das Modell kann etwas übersehen, was im gekürzten Kontext fehlt. Mehr Text hilft auch nicht unbegrenzt, denn jedes Modell hat eine maximale Eingabegröße.

### 6.4 Was in dieser Regieanfrage nicht mitgeschickt wird

Die Regieanfrage enthält keine 3D-Geometriedateien, keine laufenden Kamerabilder und keine Webcamframes. Sie enthält strukturierte Textinformationen.

Der API-Schlüssel wird separat für die Verbindung eingesetzt. Er gehört nicht in `messages`.

Bei der Drehbuchanalyse wird dagegen der ausgewählte Szenentext übertragen. Bei Figurenfragen wird eine andere, auf die Figur zugeschnittene Datenauswahl verwendet. „Was bekommt das Modell?“ muss man deshalb pro Aufgabe beantworten.

### 6.5 Was das Modell nicht automatisch weiß

Es sieht nicht von selbst deinen Browserzustand. Es weiß nicht automatisch, welche Figur du angeklickt hast. Es kann nicht einfach alle Projektdateien lesen. Es muss die relevanten Informationen über die Anfrage erhalten.

Auch ein Gedächtnis über frühere Anfragen entsteht nicht von selbst. Die Anwendung muss Nachrichten oder gespeicherte Ergebnisse erneut mitgeben, wenn sie bei der nächsten Anfrage berücksichtigt werden sollen.

### 6.6 Woher die Regeln wirklich kommen

Die Regeln kommen aus dem Anwendungscode und dem tatsächlichen Funktionsumfang. Der Prompt erklärt sie dem Modell. Die lokalen Prüfungen setzen die technisch prüfbaren Teile durch.

Eine Aufforderung wie „Erfinde keine Animation“ ist hilfreich. Der zusätzliche Abgleich mit der geladenen Clipliste ist die technische Sicherung.

<a id="welche-aenderungen-der-director-vorschlagen-darf"></a>
## 7. Welche Änderungen der Director vorschlagen darf

Das Modell bekommt ein Antwortformat vorgegeben. Nicht jedes Feld muss in jeder Antwort vorkommen.

| Feld | Einfach erklärt | Wann es gebraucht wird |
|---|---|---|
| `summary` | Kurze Zusammenfassung | Damit du den Vorschlag schnell einordnen kannst |
| `actions` | Neue oder aktualisierte Handlungen | Zum Beispiel eine vorhandene Animation als auslösende Handlung |
| `rules` | Wenn-dann-Regeln | Für eine Reaktion auf ein Ereignis |
| `blocking` | Geordnete Folge von Schritten einer Figur | Aufstehen, gehen, warten, wieder hinsetzen |
| `patches` | Gezielte Änderungen an vorhandenen Angaben | Etwa eine bestehende Reaktion später einsetzen lassen |
| `emotions` | Emotionskennzeichnungen | Vorhandene Körperausdruck-Presets auswählen |
| `cameras` | Kameraoperationen | Kameras hinzufügen, ändern oder entfernen |
| `removeRules` | Liste zu entfernender Regeln | Vorhandene Reaktionen aufheben |
| `constraints` | Zusätzliche Einschränkungen | Zum Beispiel einer anderen Figur Platz lassen |
| `note` | Gespeicherte Regieanweisung | Die zugehörigen Änderungen später gemeinsam verwalten |
| `notes` | Hinweise zur Antwort | Fehlende Möglichkeiten, Ersatzlösungen oder Rückfragen erklären |
| `baseRevision` | Szenenstand, auf den sich der Vorschlag bezieht | Veraltete Vorschläge erkennen |
| `scope` | Geltungsbereich | Aktiver Take oder Basisszene |
| `newTake` | Wunsch nach einer neuen Variante | Nur wenn eine neue Variante verlangt wird |

`note` und `notes` sind unterschiedliche Felder. `note` ist die gespeicherte Regieanweisung. `notes` enthält erläuternde Hinweise zum Vorschlag.

### 7.1 Ein konkreter Regievorschlag

**Voraussetzung für dieses Beispiel:** Die Szene enthält die Figuren `lackner` und `rothier`, die Handlung `lackner_table_slam` und deren Marker `impact`. Sonst muss der echte Validator den Bezug ablehnen.

```json
{
  "summary": "Rothier erstarrt beim Aufprall für zwei Sekunden.",
  "rules": [
    {
      "id": "rothier_freeze_on_impact",
      "trigger": {
        "actorId": "lackner",
        "actionId": "lackner_table_slam",
        "event": "impact"
      },
      "targetActorId": "rothier",
      "reaction": {
        "type": "freeze",
        "durationMs": 2000
      },
      "delayMs": 0
    }
  ]
}
```

Das bedeutet Feld für Feld:

1. `summary` beschreibt den Vorschlag für den Menschen.
2. `rules` ist eine Liste von Reaktionsregeln. Hier enthält sie eine Regel.
3. `id` gibt dieser Regel eine Kennung.
4. `trigger` beschreibt den Auslöser.
5. Der Auslöser gehört zur Figur `lackner` und zur Handlung `lackner_table_slam`.
6. `event: "impact"` meint den markierten Aufprall innerhalb dieser Handlung.
7. `targetActorId` ist die Figur, die reagieren soll.
8. `reaction.type: "freeze"` fordert eine Erstarrung an.
9. `durationMs: 2000` begrenzt sie auf zwei Sekunden.
10. `delayMs: 0` bedeutet, dass die Reaktion ohne zusätzliche Verzögerung beginnt.

Die Szene selbst muss dabei nicht vom Modell neu geschrieben werden. Das Modell liefert eine begrenzte Änderung.

### 7.2 Bewegungsfolge und Reaktionsregel unterscheiden

Dieser Wunsch beschreibt eine Folge:

> „Wenn Zeile L beginnt, steht Rothier auf, geht zu M, wartet drei Sekunden und setzt sich auf Stuhl C.“

Dafür ist ein `blocking`-Plan vorgesehen. `L`, `M` und `C` wären im echten Vorschlag durch existierende Kennungen zu ersetzen:

```json
{
  "blocking": [
    {
      "actorId": "rothier",
      "anchor": { "lineId": "L", "edge": "start" },
      "steps": [
        { "type": "standUp" },
        { "type": "moveTo", "target": "M" },
        { "type": "wait", "durationMs": 3000 },
        { "type": "sitDown", "target": "C" }
      ]
    }
  ]
}
```

`anchor` heißt „Anker“: Hier beginnt die Folge am Anfang einer Dialogzeile. Die Schritte danach hängen jeweils am Ende des vorigen Schritts.

Die Software zerlegt den Plan in normale Szenenhandlungen. Der Plan ist eine Eingabehilfe, keine zweite dauerhafte Szenenwahrheit.

Dabei gibt es leicht verwechselbare Namen:

- Ein Gehschritt im Blocking heißt `moveTo`.
- Eine isolierte Gehreaktion kann `walk` heißen.
- `wait`, `standUp` und `sitDown` sind Blocking-Schritte, keine Reaktionstypen.
- `sitDown` enthält in dieser Anwendung bereits den Rückweg zum Zielstuhl.

Wenn dieselbe Folge zusätzlich als `rules` und `actions` vorgeschlagen wird, können doppelte oder widersprüchliche Abläufe entstehen. Der Prompt fordert deshalb genau eine passende Darstellung für dieselbe angeforderte Darbietung.

### 7.3 Was eine erlaubte Bewegung tatsächlich leistet

Ein verfügbarer Schrittname bedeutet nicht automatisch eine speziell dafür aufgenommene Animation.

Zum Beispiel:

- `moveTo` verwendet einen vorhandenen Gehzyklus und einen berechneten Weg.
- `lookAt` kann Kopf und Oberkörper zusätzlich zur Körperbewegung ausrichten.
- `pickUp` verbindet Annäherung und programmatisch berechnetes Greifen.
- Ein Stil wie `nervously` ist laut aktuellem Code eine Geschwindigkeitsannäherung; es gibt dafür keinen eigenen nervösen Gehzyklus.
- Ein Emotionslabel erzeugt keine beliebige neue Schauspielbewegung.

**Prozedural** bedeutet hier „durch Programmregeln berechnet“. Ein **Clip** ist dagegen eine vorhandene Bewegungssequenz.

Das Modell soll diese Grenzen im Vorschlag berücksichtigen und fehlende Fähigkeiten in den Hinweisen benennen.

<a id="warum-ereignisse-wichtiger-sind-als-geratene-sekunden"></a>
## 8. Warum Ereignisse wichtiger sind als geratene Sekunden

### 8.1 Die fragile Lösung

Angenommen, der Schlag findet gerade bei Sekunde 10 statt. Das Modell schreibt:

> „Rothier erstarrt bei Sekunde 10.“

Später verlängerst du den Dialog davor. Jetzt landet der Schlag bei Sekunde 12. Rothier würde immer noch bei Sekunde 10 erstarren.

Die ursprüngliche Absicht geht verloren, weil nur eine zufällig passende Uhrzeit gespeichert wurde.

### 8.2 Die ereignisbezogene Lösung

Stattdessen speichern wir:

> „Rothier erstarrt beim Ereignis `impact` der Handlung `lackner_table_slam`.“

Verschiebt sich die Handlung, verschiebt sich ihr Aufprall. Die Reaktion folgt.

Ein **semantisches Ereignis** ist ein benannter, inhaltlich bedeutsamer Moment. „Hand trifft Tisch“ ist so ein Moment. Eine beliebige Bildschirmaktualisierung ist es nicht.

### 8.3 Was ein Marker ist

Ein **Marker** markiert einen Moment innerhalb einer Handlung.

Bei einem einfachen Animationsclip kann er als normalisierte Zeit beschrieben sein:

```json
{
  "id": "impact",
  "normalizedTime": 0.5
}
```

`normalizedTime` liegt zwischen 0 und 1:

- 0 = Anfang;
- 0,5 = Mitte;
- 1 = Ende.

Beginnt ein solcher Clip bei Sekunde 4 und dauert 2 Sekunden, liegt dieser Marker bei:

```text
4 Sekunden + 0,5 × 2 Sekunden = 5 Sekunden
```

Die echte Anwendung hat zusätzlich prozedurale Handlungen mit **Phasen**, zum Beispiel Anheben, Zuschlagen und Nachschwingen. Dort wird der Kontakt aus den Phasendauern abgeleitet. Man darf deshalb nicht jeden echten Aufprall pauschal bei 50 Prozent der Gesamtdauer annehmen.

### 8.4 Was der Compiler macht

Ein **Compiler** übersetzt hier die bestätigte Szenenbeschreibung in einen konkret berechneten Ablauf.

Die Funktion heißt:

```js
compileSchedule(scene, clipDuration, clipMarkers)
```

Ihre Eingaben sind die Szene, eine Auskunft über Clipdauern und die Clipmarker. Das Ergebnis heißt **Schedule**, also Ablaufplan. Es enthält unter anderem Zeitabschnitte und Ereignisse.

Berechnete Zeiten gehören in diesen abgeleiteten Plan. Sie werden nicht zurück in die ursprünglichen Szenenangaben geschrieben.

### 8.5 Warum Vorwärts- und Rückwärtsspringen gleich funktionieren

Die Auswertung heißt:

```js
evaluateSceneAt(schedule, scene, t)
```

`t` ist der Zeitpunkt in Sekunden, den wir gerade sehen wollen.

Die Funktion soll den Zustand für diesen Zeitpunkt aus Szene und Ablauf berechnen. Sie darf nicht davon abhängen, ob du vorher schon alle früheren Bilder abgespielt hast.

Das nennt man **deterministisch** und hier zusätzlich **unabhängig vom Weg zur Zeitposition**: Bei gleichen Eingaben entsteht für dieselbe Zeit derselbe Zustand.

Im echten System umfasst das auch die gehaltene Körperpose beim Erstarren und den Besitzer einer Requisite. Eine Requisite wechselt ihren Besitzer beim dafür vorgesehenen Ereignis, beispielsweise `secured` beim sicheren Aufnehmen.

### 8.6 Warum das LLM beim Abspielen Pause hat

Würde das Modell bei jedem Bild neu entscheiden, könnte dieselbe Stelle nach einem Rücksprung anders aussehen. Außerdem müsste jedes Bild auf eine Netzwerkantwort warten.

Das Projekt trennt daher die sprachliche Vorbereitung von der laufenden Auswertung. Der bestätigte Datenstand ist die Grundlage für die Wiedergabe.

<a id="wie-die-verbindung-zum-modell-funktioniert"></a>
## 9. Wie die Verbindung zum Modell funktioniert

### 9.1 Ein gemeinsamer Eingang

Die drei LLM-Funktionen benutzen `aiService.generate(...)` in `js/core/ai.js`.

Ein Aufruf der Regieoberfläche sieht im Wesentlichen so aus:

```js
const r = await aiService.generate({
  task: 'director_direction',
  model,
  messages,
  schema: SCHEMAS.direction,
  temperature: 0
});
```

Das ist ein Ausschnitt zur Erklärung, kein allein lauffähiges Programm. `model` und `messages` müssen vorher festgelegt sein; `aiService` und `SCHEMAS` werden aus der Dienstdatei importiert.

`await` bedeutet: „Warte an dieser Stelle auf das Ergebnis der Anfrage, bevor es hier weitergeht.“ Währenddessen kann die Oberfläche einen laufenden Auftrag anzeigen.

### 9.2 Was ein Anbieterprofil enthält

Ein Profil enthält unter anderem:

- eine Profilkennung und einen Anzeigenamen;
- den Anbieter;
- die Basis-URL;
- die Modellkennung;
- das verwendete Protokoll;
- die gewünschte Art strukturierter Ausgabe;
- gegebenenfalls zusätzliche HTTP-Header;
- Informationen über bekannte Modellfähigkeiten und einen Verbindungstest.

Ein **HTTP-Header** ist eine Zusatzangabe der Netzwerkanfrage. Die Zugangsdaten kommen über einen solchen Header, `Authorization`, zum Anbieter. Geheime zusätzliche Headerwerte werden getrennt von normalen Profileinstellungen behandelt.

Ein **Protokoll** ist die vereinbarte Form des Austauschs. Das Projekt unterstützt hier kompatible Chat-Completions-Anfragen und das Responses-Protokoll.

### 9.3 Warum es Adapter gibt

Ein **Adapter** passt eine gemeinsame interne Anfrage an eine konkrete äußere Form an.

Der Anwendungsteil sagt zum Beispiel immer:

> „Hier sind Nachrichten, ein Modell und das gewünschte Datenformat.“

Der Adapter entscheidet, ob diese Nachrichten beim Anbieter unter `messages` oder `input` stehen und wie die Begrenzung der Ausgabetokens heißen muss.

So bleiben Prompt, lokale Prüfung und Bestätigung dieselben, auch wenn du den Anbieter wechselst.

### 9.4 Die drei Stufen strukturierter Ausgabe

| Stufe | Was angefordert wird | Was trotzdem geprüft werden muss |
|---|---|---|
| `json_schema` | JSON nach einer beschriebenen Struktur | Fachliche Richtigkeit, Kennungen, Fähigkeiten und Abhängigkeiten |
| `json_object` | Ein JSON-Objekt | Konkrete Felder und sämtliche fachlichen Regeln |
| `text` | Text, aus dem das Programm JSON zu lesen versucht | Lesbarkeit und sämtliche fachlichen Regeln |

Ein **Schema** ist eine Beschreibung der erlaubten Datenform. Beispiel: „`rules` ist eine Liste; jede Regel hat einen Auslöser und eine Reaktion.“

Das Anbieterschema im Projekt ist bewusst keine vollständige Abbildung aller lokalen Prüfregeln. Es schränkt unter anderem erlaubte Schritt- und Reaktionstypen ein. Die eigentliche Prüfung bleibt lokal.

Im Modus `auto` verwendet der Dienst Schemaausgabe, wenn ein Schema vorliegt und die gespeicherten Anbieterangaben diese Unterstützung für das Modell ausweisen. Sonst beginnt er mit JSON-Modus.

Bei passenden HTTP-400-Ablehnungen kann der Dienst die Anfrage anpassen: zum Beispiel Temperatur weglassen, den Namen der Tokenbegrenzung wechseln oder von Schema zu JSON-Modus und danach zu Text wechseln. Die Anpassungsschleife hat insgesamt höchstens fünf Versuche.

Das bedeutet keine automatische fachliche Reparatur einer falschen Regieantwort. Diese Anpassungen betreffen den technischen Anfrageaufbau.

### 9.5 Was nach der Anfrage zurückkommt

Der gemeinsame Dienst liefert diese drei Bereiche:

```text
text        = der eigentliche Antworttext
usage       = gemeldeter Verbrauch, soweit vorhanden
provenance  = Anbieter, Profil, Modell, Aufgabe, Zeitpunkt und Status
```

**Provenance** bedeutet Herkunftsinformation. Sie erklärt, woher ein Vorschlag stammt. Sie ist kein Beweis dafür, dass der Vorschlag inhaltlich richtig ist.

Fehlende Verbrauchswerte oder Kosten werden nicht erfunden. Eine verlässliche Zahl kann die Oberfläche nur anzeigen, wenn der Anbieter sie tatsächlich gemeldet hat.

### 9.6 Warum der Browser eine Anfrage blockieren kann

**CORS** ist eine Browserregel für Zugriffe auf andere Webadressen. Der Anbieter muss erlauben, dass eine Website seine Antwort aus dem Browser lesen darf.

Ein gültiger Schlüssel löst kein CORS-Problem. Die technische Verbindung kann trotzdem scheitern.

Das Projekt hat bewusst keinen eigenen vermittelnden Server. Für einen fremden Endpunkt musst du daher tatsächlich prüfen, ob der direkte Browserzugriff funktioniert. Die bereits dokumentierten Testgrenzen stehen auf der Seite [AI Providers](./ai-providers.md).

### 9.7 Wo der Schlüssel bleibt

Standardmäßig hält das Projekt Schlüssel im Arbeitsspeicher. Nach einem Neuladen sind sie weg. Nur nach ausdrücklicher Auswahl von „Remember on this device“ werden sie unverschlüsselt im Browserspeicher `localStorage` gehalten.

Der Code bindet einen Schlüssel an sein Anbieterprofil. Er verweigert Anfragen, die dessen Basisadresse verlassen würden. Bei Änderung der Basis-URL wird der bisherige Schlüssel des Profils vergessen. Automatischen Weiterleitungen folgt die Anfrage nicht.

Fehlermeldungen werden bereinigt, um bekannte Geheimnisse zu entfernen. Exporte, Herkunftsdaten und Szenen enthalten keine Schlüssel.

Für einen Nachbau bedeutet das: Schlüssel und Szenendaten getrennt halten. Ein Browser kann einen Schlüssel nicht vor allen Skripten derselben Seite oder Personen mit Zugriff auf das Browserprofil verstecken. Ein gemeinsam genutzter Anbieterschlüssel in öffentlich ausgeliefertem JavaScript wäre deshalb keine geeignete Lösung.

### 9.8 Welche Inhalte den Rechner verlassen

Bei einer echten Anfrage verlassen die zusammengestellten Nachrichten den Browser und gehen zum ausgewählten Anbieter. Dazu können Drehbuchtext und Regieanweisungen gehören.

Die Anwendung wechselt nach einem Fehler nicht selbstständig zu einem anderen Anbieter. So wird ein Drehbuch nicht unbemerkt an einen zusätzlichen Dienst geschickt.

Ob und wie ein Anbieter Anfragen speichert, ergibt sich nicht aus diesem Repository. Das muss am konkreten Dienst geprüft werden, bevor man vertrauliche Produktionsdaten dorthin sendet.

<a id="wie-die-antwort-geprueft-wird"></a>
## 10. Wie die Antwort geprüft wird

Es hilft, die Prüfung als mehrere Türen hintereinander zu sehen.

### Tür 1: War die Verbindung erfolgreich?

Ein fehlgeschlagener Netzwerkaustausch liefert noch keinen brauchbaren Vorschlag. Der Dienst unterscheidet beispielsweise Zugangsdatenprobleme, Kontingentprobleme, Zeitüberschreitungen und nicht unterstützte Endpunkte.

### Tür 2: Kann man die Modellantwort als JSON lesen?

Dieser Text ist lesbares JSON:

```json
{ "rules": [] }
```

Dieser Text ist kein JSON:

```text
Ich würde Rothier jetzt einfach erstarren lassen.
```

Ein lesbares JSON-Objekt ist aber nur die erste Datenprüfung. Eine leere Regelliste erfüllt beispielsweise noch keinen bestimmten Nutzerwunsch.

### Tür 3: Hat das Objekt eine zulässige Form?

Der Validator prüft erlaubte Felder und Typen. Zum Beispiel muss `newTake`, wenn es vorhanden ist, ein passendes Objekt sein. `newTake: false` ist dafür keine gültige Alternative.

Unbekannte Felder auf der obersten Director-Ebene werden abgelehnt. Auch verschachtelte Angaben haben Prüfregeln; diese sind im echten Validator und den Blocking-Hilfen implementiert.

### Tür 4: Existieren die genannten Dinge?

Das Programm gleicht Kennungen und Fähigkeiten mit den tatsächlichen Daten ab:

- Gibt es die Figur?
- Ist der Clip geladen und hat er eine bekannte Dauer?
- Existiert die auslösende Handlung?
- Gibt es ihren angegebenen Marker?
- Ist ein Dialogbezug auflösbar?
- Ist das Ziel ein passender Ort, Stuhl, Darsteller oder Gegenstand?
- Unterstützt die Requisite die verlangte Handlung?

Die Behandlung ist je nach Feld unterschiedlich. Einige Probleme führen zur Ablehnung, andere werden als Warnung gemeldet oder gezielt ignoriert. Beispielsweise werden unbekannte Emotionslabels mit einer Warnung ignoriert. Deshalb muss auch bei einem gültigen Vorschlag auf die Hinweise geschaut werden.

### Tür 5: Passt der Vorschlag zum aktuellen Szenenstand?

Die gespeicherte `baseRevision` wird mit der aktuellen Revision verglichen.

Beispiel:

```text
Anfrage startete bei Revision 7.
Du bearbeitest inzwischen die Szene → Revision 8.
Antwort für Revision 7 kommt an.
Ergebnis: veralteter Vorschlag; keine Übernahme.
```

Im Director wird eine bestehende Vorschau bei Szenenänderungen erneut geprüft. Ein abgelehnter Vorschlag hat keine aktive Übernahmeschaltfläche. Ein Take-Wechsel wird auch beim Übernahmeklick ausdrücklich abgefangen.

### Tür 6: Lässt sich daraus ein Ablauf berechnen?

Ein formal zulässiger Verweis kann trotzdem eine unlösbare Abhängigkeit schaffen:

```text
A startet nach B.
B startet nach A.
```

Das ist ein **Zyklus**, eine Schleife von gegenseitigen Voraussetzungen. Ohne weiteren Ausgangspunkt kann keine Handlung anfangen.

Die Ablaufberechnung deckt solche Fälle auf. Außerdem können Überlappungen oder neue Scene-Health-Befunde entstehen. **Scene Health** ist die lokale Prüfung auf Probleme der Szene; eine Warnung darin ist nicht automatisch ein Modellurteil.

### Tür 7: Entspricht es wirklich deinem Wunsch?

Das kann ein Validator nicht vollständig entscheiden.

Ein existierender Clip kann künstlerisch unpassend sein. Eine gültige Regel kann die falsche Figur betreffen. Eine Zweideutigkeit kann sprachlich falsch aufgelöst worden sein.

Die menschliche Vorschauentscheidung bleibt daher ein eigener Schritt.

### Warum eine Kopie wichtig ist

Würde die Prüfung direkt in der echten Szene arbeiten, könnte ein Fehler einen halbfertigen Zustand hinterlassen: Die erste Regel wäre schon eingefügt, die zweite aber abgelehnt.

Der echte Director-Validator erstellt deshalb eine Szenenkopie und gibt bei Erfolg eine mögliche `nextScene` zurück. Bei Ablehnung gibt er keine übernehmbare nächste Szene zurück. Die Originalszene wird durch diese Prüfung nicht verändert.

<a id="wie-reparaturen-funktionieren"></a>
## 11. Wie Reparaturen funktionieren

Bei einem abgelehnten KI-Vorschlag kann der Director **Ask model to fix** anbieten.

Dieser Klick stellt einen neuen Auftrag zusammen. Er enthält:

1. erneut den vollständigen Systemauftrag;
2. den aktuellen Szenenkontext;
3. den aktuellen Take;
4. die ursprüngliche Regieanweisung;
5. die zuletzt abgelehnte Modellantwort;
6. alle gemeldeten Validierungsfehler.

Die alte Antwort wird als Nachricht mit der Rolle `assistant` mitgegeben. Danach folgt die Aufforderung, genau diese Fehler zu beheben.

Beispiel:

```text
Dein Wunsch:
„Rothier steht auf, geht zur Tür, wartet und setzt sich wieder.“

Falsche Antwort:
Ein Blocking-Schritt mit type = "walk".

Lokaler Fehler:
Dieser Schritt muss einen unterstützten Blocking-Typ haben.

Reparaturauftrag:
Verwende moveTo für den Gehschritt und wait für die Pause.
Gib die ganze korrigierte Antwort zurück.
```

Währenddessen zeigt die Oberfläche **Fixing proposal…** und sperrt die konkurrierenden Vorschauaktionen. Eine fehlerhafte Korrektur bleibt abgelehnt. Eine gültige Korrektur braucht weiterhin eine ausdrückliche Übernahme.

Die Anwendung erzeugt dabei keine unbegrenzte sich selbst antreibende Reparaturschleife. Jeder Reparaturklick fordert eine neue inhaltliche Antwort an. Die technischen Anpassungsversuche des Anbieterdiensts können innerhalb dieser Anfrage trotzdem vorkommen.

**Warum der aktuelle Kontext wichtig ist:** Eine Korrektur darf nicht nur eine alte Fehlermeldung kennen. Wenn sich die Szene verändert hat, muss das Modell gegen den neuen Stand arbeiten.

<a id="wie-die-drehbuchanalyse-funktioniert"></a>
## 12. Wie die Drehbuchanalyse funktioniert

Die Drehbuchanalyse ist ein eigener Auftrag mit eigenem Antwortformat.

### 12.1 Was reingeht

Die Anwendung nimmt den Text der ausgewählten Szene aus einer bestimmten Drehbuchrevision. `breakdownMessages(...)` baut daraus die Nachrichten.

Der allgemeine Prompt kann zusätzlichen Kontext aufnehmen; der gezeigte Analyseaufruf in der Oberfläche übergibt den ausgewählten Szenentext und seine Überschrift.

### 12.2 Was herauskommen soll

Das Modell soll Listen bilden:

- Figuren und Gruppen;
- Ort;
- Elemente des Sets;
- Requisiten;
- Dialoghinweise;
- Handlungen;
- fehlende Angaben, Mehrdeutigkeiten oder mögliche Widersprüche.

**Breakdown** bedeutet hier „Aufschlüsselung“ oder „Zerlegung“: Aus fortlaufendem Text werden einzeln prüfbare Einträge.

### 12.3 Behauptung und Textbeleg zusammenhalten

Ein Eintrag soll einen kurzen wörtlichen Ausschnitt als Beleg enthalten:

```json
{
  "id": "rothier",
  "name": "Rothier",
  "kind": "individual",
  "classification": "explicit",
  "evidence": [
    { "excerpt": "Rothier greift nach dem Funkgerät." }
  ]
}
```

Dieser Ausschnitt ist ein Lernbeispiel. Er muss im tatsächlich analysierten Text genau so vorkommen, um dort als Fundstelle bestätigt zu werden.

`validateBreakdown(...)` sucht die Textausschnitte lokal im Originaltext der ausgewählten Szene. Wenn ein Ausschnitt fehlt, wird er als nicht gefunden markiert und eine Warnung erzeugt.

Die Analyse wird dabei nicht pauschal als Ganzes verworfen. Fehlende Belege bleiben als Problem sichtbar.

**Wichtig:** Ein gefundener Textausschnitt beweist nur, dass dieser Text vorkommt. Er beweist noch nicht automatisch, dass jede Interpretation des Modells dazu richtig ist.

### 12.4 Drei Kennzeichnungen für die Aussage

| Wert | Deutsche Bedeutung | Beispiel |
|---|---|---|
| `explicit` | Direkt im Text genannt | Eine Figur wird ausdrücklich beim Namen genannt. |
| `inferred` | Aus dem Text erschlossen | Eine Eigenschaft wird aus dem Verhalten abgeleitet. |
| `unresolved` | Nicht ausreichend geklärt | Ein Bezug oder eine Anzahl bleibt unklar. |

Fehlt eine gültige Kennzeichnung, wird der Eintrag als `unresolved` behandelt und eine Warnung ergänzt.

Der Prompt verbietet erfundene Prozentwerte für „Sicherheit“. Ein geratenes „97 % sicher“ wäre kein überprüfter Messwert.

### 12.5 Warum Gruppen Gruppen bleiben

Steht im Text nur „drei Beamte“, soll das Modell daraus keine drei erfundenen Personen mit erfundenen Namen machen.

Der Eintrag kann eine Gruppe mit einer genannten Anzahl beschreiben. Unstimmigkeiten zwischen einer Gesamtzahl und einzeln genannten Rollen gehören in die Befunde.

### 12.6 Wer die 3D-Verfügbarkeit prüft

Ob ein Gegenstand als 3D-Asset existiert, prüft das Programm gegen seine Bibliothek. Ein **Asset** ist eine verwendbare Datei oder Ressource, beispielsweise ein 3D-Modell.

Das LLM soll fehlende 3D-Assets nicht aus dem Drehbuch heraus behaupten. Diese Information stammt aus einer anderen Quelle: der tatsächlichen lokalen Bibliothek.

### 12.7 Wann daraus die Bühne entsteht

Eine geprüfte Analyse kann als Breakdown im Projekt gespeichert werden. Bei einer erneuten Analyse nach einer anderen Drehbuchrevision können Unterschiede zur Auswahl angeboten werden.

Die Bühnenänderung ist ein weiterer Schritt: Zuordnungen prüfen und bewusst **Assemble** ausführen. Die Analyse allein schreibt weder still das Drehbuch um noch übernimmt sie automatisch eine neue Bühnenszene.

Die **Assembly** ist der Zusammenbau der Bühne aus den ausgewählten Informationen und verfügbaren Assets. Dafür ist Anwendungscode zuständig.

<a id="wie-fragen-an-eine-figur-funktionieren"></a>
## 13. Wie Fragen an eine Figur funktionieren

Du kannst etwa fragen:

> „Rothier, warum erstarrst du an dieser Stelle?“

`buildActorQuestion(...)` sammelt dazu Daten der ausgewählten Figur:

- Name, Rolle, Persönlichkeit und Emotionslabel;
- Gruppenzugehörigkeiten;
- eigene Dialogzeilen;
- die berechneten Handlungsabschnitte mit Anfangs- und Endzeiten;
- passende Reaktionsregeln mit Auslösern und Verzögerungen;
- relevante aktive Regienotizen;
- ausgewählte wichtige Ereignisse wie einen Aufprall.

Hier werden also auch bereits berechnete Zeiten als Erklärungskontext mitgegeben. Das ist unproblematisch: Die Figur erklärt einen vorbereiteten Ablauf. Das Modell steuert damit keine laufende Bewegung.

Der Systemauftrag verlangt eine Antwort in der Sprache der Frage, in der Rolle der Figur und in ein bis vier Sätzen. Für fehlende Informationen soll die Figur sagen, dass keine entsprechende Anweisung vorliegt.

Dieser Aufruf verwendet `json: false`. Die Antwort ist normaler Text. Er wird angezeigt, aber nicht an den Szenenvalidator oder die Übernahmefunktion weitergereicht.

Wenn die Frage eigentlich einen Änderungswunsch enthält, soll die Figur auf den Regiemodus verweisen. Die technische Trennung ist entscheidend: Der Fragepfad besitzt keinen Übernahmeschritt für Szenenänderungen.

Auch hier kann der Antworttext falsch oder missverständlich sein. Für die genaue Ursache bleiben die gespeicherte Regel und der berechnete Ablauf die nachprüfbare Grundlage.

<a id="was-die-ki-hier-nicht-uebernimmt"></a>
## 14. Was die KI hier nicht übernimmt

Diese Abgrenzung hilft dir, beim Nachbauen nur den notwendigen Teil zu bauen.

| Bereich | Was tatsächlich zuständig ist |
|---|---|
| Darstellung jedes einzelnen Bildes | Three.js und der Anwendungscode |
| Exakter Zustand zu Zeitpunkt `t` | Ablaufplan und Auswertung |
| Weg um Hindernisse | Lokale Wegplanung |
| Besitzerwechsel einer Requisite | Vorgesehene semantische Ereignisse |
| Geladene Animationen | Assetbibliothek und geladene Clips |
| Automatische neue Bewegungsclips aus Text | Dafür gibt es in diesem Director keinen allgemeinen Generator |
| Kamera-Präzision | Vorhandene Kamerafunktionen und menschliche Kontrolle |
| Scene-Health-Befunde | Lokale Prüfungen |
| Shot Planning | Bestehende Planungsfunktionen; laut aktuellem Projektstand kein eigener LLM-Pfad |
| Gesprochene Eingabe | Separate Spracherkennung |
| Hörbare Figurenstimmen | Separate Sprachwiedergabe oder Sprachsynthese |
| Körperbewegungen aus einer Kameraaufnahme | Separate Bewegungserfassung |

Spracherkennung kann selbst ein KI-Modell verwenden. Sprachsynthese ebenfalls. Sie erfüllen aber andere Aufgaben als das hier beschriebene Sprachmodell für Regie und Analyse.

Für den LLM-Nachbau kannst du zunächst auf all diese Zusatzfunktionen verzichten.

<a id="ein-vollstaendiger-kleiner-nachbau-ohne-api-schluessel"></a>
## 15. Ein vollständiger kleiner Nachbau ohne API-Schlüssel

Jetzt bauen wir eine kleine Lernversion. Sie zeigt den gesamten Weg vom eingegebenen Wunsch bis zur bestätigten Regel. Die Darstellung besteht aus Text, damit du dich auf die LLM-Verbindung konzentrieren kannst.

**Was diese Version kann:**

- eine fest vorbereitete Modellantwort laden;
- eine selbst eingefügte JSON-Antwort prüfen;
- einen Vorschlag anzeigen, ohne die Szene zu verändern;
- die Regel erst nach Bestätigung übernehmen;
- einen Aufprall aus Start, Dauer und Marker berechnen;
- die Reaktion bei beliebigen Zeitpositionen auswerten;
- den Schlag verschieben und dabei den Ereignisbezug erhalten;
- veraltete Vorschläge zurückweisen.

**Die vorbereitete Antwort ist ein Testersatz für das Modell.** Sie liest deinen Wunsch nicht und interpretiert ihn nicht. Sie liefert immer denselben Beispielvorschlag. Abschnitt 17 zeigt, wie du diesen einen Baustein durch eine echte Modellanfrage ersetzt.

Die Lernversion verwendet eine eigene, sehr kleine Datenform. Sie kennt weder echte Körperposen noch Takes, Requisiten oder sämtliche Regeln des Projekts. Kopiere ihren Validator nicht als Ersatz in die echte Anwendung.

### 15.1 Eine Datei anlegen

1. Öffne einen Texteditor, zum Beispiel VS Code oder einen anderen Editor, der reinen Text speichern kann.
2. Lege eine neue Datei namens `mini-director.html` an.
3. Kopiere den vollständigen folgenden Code hinein, von `<!doctype html>` bis `</html>`.
4. Speichere die Datei als reinen Text. Achte darauf, dass der Name nicht versehentlich `mini-director.html.txt` lautet.
5. Für diese erste Version kannst du die Datei per Doppelklick im Browser öffnen. Sie lädt keine Bibliothek und stellt keine Netzwerkanfrage.

**HTML** beschreibt die sichtbaren Elemente einer Webseite. **CSS** bestimmt ihr Aussehen. Im Abschnitt `<script type="module">` steht unser JavaScript-Programm.

### 15.2 Vollständiger Code

```html
<!doctype html>
<html lang="de">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mein kleiner Director</title>
<style>
  body { font: 17px/1.5 system-ui; max-width: 850px; margin: 30px auto; padding: 16px; }
  textarea { width: 100%; box-sizing: border-box; }
  button { margin: 6px 6px 6px 0; padding: 8px; }
  pre { background: #eee; color: #111; padding: 12px; white-space: pre-wrap; }
  input[type="range"] { width: 100%; }
</style>
<h1>Mein kleiner Director</h1>
<p>Die Beispielantwort ist vorbereitet. Sie versteht den eingegebenen Text nicht.</p>
<label for="wunsch">1. Dein Regiewunsch</label>
<textarea id="wunsch" rows="3">Wenn Lackner auf den Tisch schlägt, soll Rothier für zwei Sekunden erstarren.</textarea>
<button id="anfordern">2. Beispielantwort anfordern</button>
<label for="antwort">Modellantwort als JSON; du darfst sie zum Testen verändern</label>
<textarea id="antwort" rows="14"></textarea>
<button id="pruefen">3. Antwort prüfen</button>
<button id="uebernehmen" disabled>4. Vorschlag übernehmen</button>
<button id="verwerfen">Vorschlag verwerfen</button>
<p id="meldung" role="status" aria-live="polite">Noch kein Vorschlag.</p>
<h2>Vorschau</h2>
<pre id="vorschau">Noch keine geprüfte Antwort.</pre>
<h2>Bestätigte Szene</h2>
<pre id="szene"></pre>
<button id="spaeter">Schlag zwei Sekunden später</button>
<label for="zeit">Zeitposition von 0 bis 30 Sekunden</label>
<input id="zeit" type="range" min="0" max="30" step="0.1" value="0">
<pre id="zustand"></pre>
<script type="module">
  // Die verbindlichen Daten unserer kleinen Lernszene.
  let szene = {
    revision: 1,
    actors: [
      { id: 'lackner', name: 'Lackner' },
      { id: 'rothier', name: 'Rothier' }
    ],
    actions: [
      {
        id: 'lackner_table_slam', actorId: 'lackner',
        start: 4, duration: 2,
        markers: [{ id: 'impact', normalizedTime: 0.5 }]
      }
    ],
    rules: []
  };

  let vorschlag = null;
  let antwortRevision = null;
  let beschaeftigt = false;
  const el = (id) => document.getElementById(id);
  const zeigeJson = (wert) => JSON.stringify(wert, null, 2);
  const istObjekt = (wert) => wert !== null && typeof wert === 'object'
    && !Array.isArray(wert);

  // Unerwartete Angaben werden hier ausdrücklich abgelehnt.
  function nurFelder(objekt, erlaubt, ort) {
    if (!istObjekt(objekt)) throw new Error(`${ort} muss ein Objekt sein.`);
    for (const feld of Object.keys(objekt)) {
      if (!erlaubt.includes(feld)) {
        throw new Error(`${ort}: unbekanntes Feld ${feld}.`);
      }
    }
  }

  // Testersatz: kein LLM, keine Textinterpretation, kein Netzwerk.
  async function frageModell(anweisung, kontext) {
    return zeigeJson({
      summary: 'Rothier erstarrt beim Aufprall für zwei Sekunden.',
      rules: [{
        id: 'rothier_freeze',
        trigger: {
          actorId: 'lackner', actionId: 'lackner_table_slam', event: 'impact'
        },
        targetActorId: 'rothier',
        reaction: { type: 'freeze', durationMs: 2000 },
        delayMs: 0
      }]
    });
  }

  // Prüft Daten und erzeugt eine Kopie. Verändert die Szene nicht.
  function pruefe(text, basis, revision) {
    if (revision !== basis.revision) {
      throw new Error('Die Szene hat sich geändert. Neue Antwort anfordern.');
    }
    const daten = JSON.parse(text);
    nurFelder(daten, ['summary', 'rules'], 'Antwort');
    if (typeof daten.summary !== 'string' || !daten.summary.trim()) {
      throw new Error('summary muss ein nicht leerer Text sein.');
    }
    if (!Array.isArray(daten.rules) || daten.rules.length !== 1) {
      throw new Error('Dieses Lernbeispiel erwartet genau eine Regel.');
    }
    const regel = daten.rules[0];
    nurFelder(regel, ['id', 'trigger', 'targetActorId', 'reaction', 'delayMs'], 'Regel');
    if (typeof regel.id !== 'string' || !/^[a-z][a-z0-9_]{0,39}$/.test(regel.id)) {
      throw new Error('Die Regel braucht eine kurze Kennung aus Kleinbuchstaben, Zahlen und _.');
    }
    if (basis.rules.some((r) => r.id === regel.id)) {
      throw new Error('Diese Regelkennung existiert schon.');
    }
    nurFelder(regel.trigger, ['actorId', 'actionId', 'event'], 'Auslöser');
    nurFelder(regel.reaction, ['type', 'durationMs'], 'Reaktion');
    const hatFigur = (id) => basis.actors.some((figur) => figur.id === id);
    if (!hatFigur(regel.targetActorId) || !hatFigur(regel.trigger.actorId)) {
      throw new Error('Eine genannte Figur existiert nicht.');
    }
    const aktion = basis.actions.find((a) => a.id === regel.trigger.actionId);
    if (!aktion || aktion.actorId !== regel.trigger.actorId) {
      throw new Error('Die auslösende Handlung passt nicht zur Figur.');
    }
    if (!aktion.markers.some((m) => m.id === regel.trigger.event)) {
      throw new Error('Der genannte Marker existiert nicht.');
    }
    if (regel.reaction.type !== 'freeze') {
      throw new Error('Dieses Lernbeispiel unterstützt nur freeze.');
    }
    const dauer = regel.reaction.durationMs;
    if (!Number.isFinite(dauer) || dauer <= 0 || dauer > 10000) {
      throw new Error('Die Dauer muss größer als 0 und höchstens 10000 ms sein.');
    }
    if (!Number.isFinite(regel.delayMs) || regel.delayMs < 0 || regel.delayMs > 10000) {
      throw new Error('delayMs muss zwischen 0 und 10000 liegen.');
    }
    const kopie = structuredClone(basis);
    kopie.rules.push(structuredClone(regel));
    return { daten, naechsteSzene: kopie };
  }

  // Berechnet Zeiten aus bestätigten Daten. Keine Modellanfrage.
  function kompiliere(basis) {
    return basis.rules.map((regel) => {
      const aktion = basis.actions.find((a) => a.id === regel.trigger.actionId);
      const marker = aktion.markers.find((m) => m.id === regel.trigger.event);
      const start = aktion.start + aktion.duration * marker.normalizedTime
        + regel.delayMs / 1000;
      return {
        actorId: regel.targetActorId, start,
        end: start + regel.reaction.durationMs / 1000
      };
    });
  }

  // Fragt ausschließlich: Welche Abschnitte gelten zu diesem Zeitpunkt?
  function werteAus(basis, plan, t) {
    return basis.actors.map((figur) => ({
      name: figur.name,
      zustand: plan.some((p) => p.actorId === figur.id && t >= p.start && t < p.end)
        ? 'erstarrt' : 'keine Erstarrung'
    }));
  }

  function zeichne() {
    const plan = kompiliere(szene);
    const t = Number(el('zeit').value);
    el('szene').textContent = zeigeJson(szene);
    el('zustand').textContent = zeigeJson({
      sekunde: t, plan, figuren: werteAus(szene, plan, t)
    });
    el('uebernehmen').disabled = beschaeftigt || !vorschlag;
    el('anfordern').disabled = beschaeftigt;
    el('pruefen').disabled = beschaeftigt;
  }

  function entferneVorschau() {
    vorschlag = null;
    el('vorschau').textContent = 'Noch keine geprüfte Antwort.';
  }

  function pruefeAntwort() {
    entferneVorschau();
    try {
      const ergebnis = pruefe(el('antwort').value, szene, antwortRevision);
      vorschlag = { text: el('antwort').value, revision: antwortRevision };
      el('vorschau').textContent = ergebnis.daten.summary + '\n\n'
        + zeigeJson(kompiliere(ergebnis.naechsteSzene));
      el('meldung').textContent = 'Gültiger Vorschlag. Die Szene ist noch unverändert.';
    } catch (fehler) {
      el('meldung').textContent = 'Abgelehnt: ' + fehler.message;
    }
    zeichne();
  }

  el('anfordern').onclick = async () => {
    const anweisung = el('wunsch').value.trim();
    if (!anweisung) {
      el('meldung').textContent = 'Bitte zuerst einen Wunsch eingeben.';
      return;
    }
    entferneVorschau();
    antwortRevision = szene.revision;
    beschaeftigt = true;
    zeichne();
    el('meldung').textContent = 'Antwort wird angefordert …';
    try {
      el('antwort').value = await frageModell(anweisung, structuredClone(szene));
      pruefeAntwort();
    } catch (fehler) {
      el('meldung').textContent = 'Anfrage fehlgeschlagen: ' + fehler.message;
    } finally {
      beschaeftigt = false;
      zeichne();
    }
  };

  el('pruefen').onclick = pruefeAntwort;
  el('antwort').oninput = () => {
    entferneVorschau();
    if (antwortRevision === null) antwortRevision = szene.revision;
    el('meldung').textContent = 'Antwort verändert. Bitte erneut prüfen.';
    zeichne();
  };
  el('uebernehmen').onclick = () => {
    if (!vorschlag || beschaeftigt) return;
    try {
      const ergebnis = pruefe(vorschlag.text, szene, vorschlag.revision);
      ergebnis.naechsteSzene.revision = szene.revision + 1;
      szene = ergebnis.naechsteSzene;
      entferneVorschau();
      el('meldung').textContent = 'Vorschlag übernommen.';
    } catch (fehler) {
      entferneVorschau();
      el('meldung').textContent = 'Nicht übernommen: ' + fehler.message;
    }
    zeichne();
  };
  el('verwerfen').onclick = () => {
    entferneVorschau();
    el('meldung').textContent = 'Vorschlag verworfen. Bestätigte Szene unverändert.';
    zeichne();
  };
  el('spaeter').onclick = () => {
    szene = structuredClone(szene);
    szene.actions[0].start += 2;
    szene.revision += 1;
    entferneVorschau();
    el('meldung').textContent = 'Schlag verschoben. Alte Antworten müssen neu angefordert werden.';
    zeichne();
  };
  el('zeit').oninput = zeichne;
  zeichne();
</script>
</html>
```

### 15.3 Der erste Versuch

1. Lade die Datei im Browser.
2. Klicke **Beispielantwort anfordern**. Die vorbereitete Antwort erscheint und wird geprüft.
3. Schau unter **Bestätigte Szene**: Die Liste `rules` ist noch leer.
4. Schau in die Vorschau: Rothiers Erstarrung würde von Sekunde 5 bis Sekunde 7 laufen.
5. Klicke **Vorschlag übernehmen**. Jetzt enthält die bestätigte Szene die Regel.
6. Schiebe den Zeitregler auf Sekunde 6. Rothier wird als „erstarrt“ angezeigt.
7. Schiebe auf Sekunde 8. Es steht „keine Erstarrung“.
8. Schiebe direkt zurück auf Sekunde 6. Es steht wieder „erstarrt“.
9. Klicke **Schlag zwei Sekunden später**. Der Aufprall und die Erstarrung verschieben sich: Die Erstarrung gilt jetzt von Sekunde 7 bis Sekunde 9.

Die Lernversion zeigt nur die zeitliche Kennzeichnung. Eine echte eingefrorene Körperpose berechnet sie nicht.

Wenn du von vorn anfangen möchtest, lade die Seite neu. Die Lernversion speichert nichts dauerhaft. Auch der Slider reicht absichtlich nur bis 30 Sekunden; sehr oft wiederholtes Verschieben kann Ereignisse außerhalb dieses sichtbaren Bereichs legen.

<a id="den-nachbau-schritt-fuer-schritt-verstehen"></a>
## 16. Den Nachbau Schritt für Schritt verstehen

### 16.1 Die sichtbare Seite

`<textarea>` erzeugt ein mehrzeiliges Textfeld. `<button>` erzeugt eine Schaltfläche. `<pre>` zeigt Text einschließlich Zeilenumbrüchen an. `<input type="range">` ist der Zeitschieber.

Jedes wichtige Element hat ein `id`-Attribut, zum Beispiel `id="antwort"`. Damit findet JavaScript genau dieses Element wieder.

`document.getElementById('antwort')` bedeutet: „Gib mir das Seitenelement mit der Kennung `antwort`.“ Die kleine Hilfsfunktion `el(...)` spart uns, diesen langen Ausdruck immer wieder zu schreiben.

Das sichtbare Feld `antwort` und die Szenen-ID `rothier` sind zwei unterschiedliche Arten von Kennungen: Die erste gehört zur Webseite, die zweite zu unseren Szenendaten.

### 16.2 Variablen und Funktionen

Eine **Variable** ist ein benannter Platz für einen Wert.

```js
let vorschlag = null;
```

Das heißt: „Es gibt einen veränderbaren Platz namens `vorschlag`. Im Moment ist dort kein Vorschlag.“

`let` erlaubt spätere Zuweisungen. `const` bedeutet, dass der Variablenname nicht auf einen anderen Wert umgebogen wird. Ein unter `const` gespeichertes Objekt kann trotzdem veränderbare Eigenschaften besitzen; `const` friert ein Objekt nicht vollständig ein.

Eine **Funktion** ist ein benannter Ablauf, den wir aufrufen können:

```js
function kompiliere(basis) {
  // Hier wird aus der Eingabe etwas berechnet.
}
```

`basis` heißt **Parameter**: Über diesen Namen bekommt die Funktion ihre Eingabe. `return` liefert ihr Ergebnis zurück.

### 16.3 Die wenigen JavaScript-Zeichen, die du lesen können solltest

| Schreibweise | Was sie hier bedeutet |
|---|---|
| `=` | Einen Wert zuweisen |
| `===` | Prüfen, ob Werte und Typen gleich sind |
| `!==` | Prüfen, ob sie verschieden sind |
| `!wert` | Verneinung; zum Beispiel „kein Vorschlag vorhanden“ |
| `&&` | Beide Bedingungen müssen gelten |
| `||` | Mindestens eine Bedingung muss gelten |
| `objekt.feld` | Ein benanntes Feld lesen |
| `liste[0]` | Erstes Element einer Liste; die Zählung beginnt bei 0 |
| `(x) => ...` | Eine kurze Schreibweise für eine Funktion |
| `bedingung ? a : b` | Wenn die Bedingung gilt, nimm `a`, sonst `b` |
| `// ...` | Kommentar im JavaScript; wird nicht ausgeführt |
| `` `Text ${wert}` `` | Text mit einem eingesetzten Wert |

Die verwendeten Listenfunktionen bedeuten:

- `find(...)`: Suche das erste passende Element.
- `some(...)`: Prüfe, ob mindestens ein Element passt.
- `map(...)`: Berechne aus jedem Element ein neues Element und erzeuge daraus eine Liste.
- `push(...)`: Hänge ein Element an eine Liste an.
- `includes(...)`: Prüfe, ob eine Liste einen bestimmten Wert enthält.

### 16.4 Die verbindliche Szene

`szene` enthält genau den übernommenen Stand der Lernversion.

`actors` enthält zwei Figuren. `actions` enthält einen Tischschlag. `rules` ist am Anfang leer.

Das heißt: Der Tischschlag ist bekannt, aber es gibt noch keine bestätigte Regel für Rothiers Reaktion.

### 16.5 Der Testersatz für das LLM

`frageModell(...)` liefert zunächst einen vorbereiteten Text zurück. Die Parameter heißen `anweisung` und `kontext`, werden in diesem Testersatz aber noch nicht benutzt.

Die Funktion ist trotzdem schon `async`, also für einen zeitversetzten Ablauf ausgelegt. Wenn später eine Netzwerkanfrage dazukommt, kann die aufrufende Oberfläche dieselbe Struktur behalten.

Ein solches austauschbares Teststück heißt oft **Mock** oder **Stub**. Damit kannst du Prüfung und Bedienung untersuchen, ohne für jede Änderung eine externe Anfrage zu benötigen.

### 16.6 Warum die Modellantwort zunächst ein Text ist

`zeigeJson(...)` verwendet:

```js
JSON.stringify(wert, null, 2)
```

Das verwandelt ein JavaScript-Datenobjekt in Text. Die `2` sorgt für eine gut lesbare Einrückung mit zwei Leerzeichen. Das mittlere `null` bedeutet hier, dass keine besondere Ersetzungsfunktion verwendet wird.

Der umgekehrte Weg ist:

```js
JSON.parse(text)
```

Das liest JSON-Text als Daten. Ist der Text fehlerhaft, entsteht ein Fehler. Der Lernvalidator verwendet bewusst dieses strenge Einlesen. Der echte Projektparser toleriert zusätzlich bestimmte Textumrandungen.

### 16.7 Die Prüfung

`pruefe(...)` bekommt drei Informationen:

1. den Antworttext;
2. die aktuelle Szene;
3. die Revision, auf die sich die Antwort bezieht.

Es prüft die Revision, liest JSON, kontrolliert Felder und gleicht die Verweise ab. Die Prüfung umfasst bewusst nur einen Reaktionstyp und eine Regel.

`nurFelder(...)` verhindert, dass zusätzliche Angaben unbeachtet so aussehen, als würden sie verarbeitet. `Number.isFinite(...)` prüft, ob ein Wert eine endliche Zahl ist. Der Test für die Regelkennung ist ein **regulärer Ausdruck**, also ein kleines Textmuster: Hier erlaubt er bestimmte Kleinbuchstaben, Zahlen und Unterstriche mit begrenzter Länge.

Die Prüfung beweist keine sprachlich richtige Interpretation. Auch ein vollkommen gültiger Zweizeiler kann eine andere Absicht ausdrücken als dein Wunsch.

### 16.8 Fehler verständlich anzeigen

`throw new Error(...)` bricht den aktuellen Ablauf mit einer Fehlermeldung ab.

`try { ... } catch (fehler) { ... }` bedeutet: „Versuche diesen Ablauf. Falls dabei ein Fehler entsteht, behandle ihn hier.“

`finally` wird am Ende ausgeführt, auch wenn ein Fehler entstanden ist. Im Beispiel wird damit die Anzeige „beschäftigt“ zuverlässig zurückgesetzt.

### 16.9 Warum wir kopieren

`structuredClone(basis)` erzeugt hier eine unabhängige Kopie unserer Daten.

Erst in dieser Kopie wird die mögliche Regel ergänzt. Das Ergebnis heißt `naechsteSzene`. Solange niemand bestätigt, wird diese Kopie nicht zur verbindlichen Szene.

### 16.10 Warum vor dem Übernehmen noch einmal geprüft wird

Die geprüfte Antwort könnte inzwischen veraltet sein. Deshalb speichert die Vorschau den überprüften Text und seine Revision. Beim Klick auf **Vorschlag übernehmen** ruft sie die Prüfung erneut auf.

Wenn alles passt, wird die Szenenkopie übernommen und die Revision erhöht. Damit können andere alte Antworten nicht so tun, als gehörten sie noch zum aktuellen Stand.

Eine Produktionsanwendung braucht bei komplexeren Varianten zusätzlich eine zuverlässige Zuordnung zum Take und zu weiteren relevanten Eingaben. Die Lernversion besitzt nur eine Szene.

### 16.11 Wie die Zeit berechnet wird

Die Formel lautet:

```text
Reaktionsbeginn = Handlungsbeginn
                + Handlungsdauer × Markerposition
                + zusätzliche Verzögerung
```

Im ersten Beispiel:

```text
4 + 2 × 0,5 + 0 = 5 Sekunden
```

Die Dauer wird von Millisekunden in Sekunden umgerechnet:

```text
2000 / 1000 = 2 Sekunden
```

Damit endet die Erstarrung bei Sekunde 7.

**Diese einfache Markerformel gehört zur Lernversion.** Die echte Anwendung berücksichtigt zusätzlich Clips, Phasen, Anker, Bewegungspläne und andere Zusammenhänge.

### 16.12 Wie der Zeitschieber funktioniert

Bei einer Änderung des Sliders ruft die Seite `zeichne()` auf. Diese Funktion berechnet den Plan und fragt `werteAus(...)` nach dem Zustand zur gewünschten Zeit.

Es wird keine Liste vergangener Sliderbewegungen abgespielt. Entscheidend ist nur, ob die aktuelle Zeit in einen bestätigten Erstarrungsabschnitt fällt.

Der Beginn ist eingeschlossen, das Ende ausgeschlossen: Bei exakt 5 Sekunden beginnt die Erstarrung, bei exakt 7 Sekunden ist sie vorbei.

Die Ausgabe erfolgt über `textContent`. Das zeigt Antwortdaten als Text an, statt sie als HTML in die Seite einzubauen.

### 16.13 Warum doppelte Regeln abgelehnt werden

Nach der Übernahme existiert die Regelkennung bereits. Wenn du denselben Beispielvorschlag noch einmal anforderst, wird er deshalb abgelehnt.

Die Lernversion kennt nur „eine neue Regel hinzufügen“. Sie kennt kein Aktualisieren vorhandener Regeln. Lade zum Neustart die Seite neu oder verwende für ein bewusst neues Experiment eine andere Regelkennung.

Das echte Projekt besitzt wesentlich umfangreichere Änderungsvorgänge und Verwaltungsfunktionen.

<a id="ein-echtes-modell-anschliessen"></a>
## 17. Ein echtes Modell anschließen

Du hast zwei Wege. Für den ersten brauchst du keine eigene API-Anbindung. Der zweite verwendet den vorhandenen Projektdienst.

### 17.1 Weg A: Mit einem Chatmodell und Kopieren/Einfügen

Damit kannst du die Übersetzung testen, ohne den kleinen Nachbau umzuprogrammieren.

1. Lade die Lernseite neu.
2. Kopiere diesen Auftrag in ein Chatmodell deiner Wahl. Beachte, dass du den eingegebenen Inhalt damit an diesen Dienst gibst.
3. Kopiere nur das JSON aus der Antwort.
4. Füge es in das Feld **Modellantwort als JSON** der Lernseite ein.
5. Klicke **Antwort prüfen**.
6. Kontrolliere die Vorschau und bestätige erst dann.

Der Auftrag für die unveränderte Lernszene:

```text
Übersetze meinen Regiewunsch in einen Vorschlag für eine kleine Lernanwendung.
Antworte ausschließlich mit einem JSON-Objekt, ohne Markdown und ohne Erklärung.

Vorhandene Figuren: lackner, rothier.
Vorhandene Handlung: lackner_table_slam von lackner.
Vorhandener Marker dieser Handlung: impact.

Die einzige unterstützte Änderung ist genau eine neue Erstarrungsregel.
Erlaubte oberste Felder: summary, rules.
Erlaubte Regelfelder: id, trigger, targetActorId, reaction, delayMs.
trigger enthält nur actorId, actionId und event.
reaction enthält nur type = "freeze" und durationMs.
durationMs muss größer als 0 und höchstens 10000 sein.
delayMs muss eine Zahl von 0 bis 10000 sein.
Die neue Regelkennung soll rothier_freeze heißen.

Mein Wunsch:
Wenn Lackner auf den Tisch schlägt, soll Rothier für zwei Sekunden erstarren.
```

Das ist bereits derselbe grundlegende Ablauf: Textauftrag, Antwort, Datenprüfung, Vorschau, Bestätigung. Nur der Transport zwischen Oberfläche und Modell erfolgt von Hand.

Auch der echte Director bietet einen solchen Weg über **Copy prompt**, manuelles Einfügen und **Validate & preview**. Dort muss die Antwort zum vollständigen Projektformat passen, nicht zur kleinen Lernanwendung.

### 17.2 Weg B: Den vorhandenen KI-Dienst aus dem Projekt verwenden

Für diesen Weg muss die Lernseite im Hauptordner des Repositorys liegen, auf derselben Ebene wie `index.html`. Der vorhandene Code unter `js/` bleibt unangetastet.

Die Beispiele dieses Abschnitts sind Ergänzungen zur Lernseite. Sie lösen erst nach deinem Klick und mit deinen eingegebenen Zugangsdaten eine echte Anfrage aus. Für diese Anleitung wurde keine echte Modellanfrage ausgeführt.

#### Den lokalen Server starten

Öffne ein Terminal im Projektordner. Ein **Terminal** ist ein Fenster, in das du Befehle eingibst. Starte dort:

```bash
npm run serve
```

Der Befehl startet den bereits im Projekt vorhandenen lokalen Webserver. Öffne anschließend:

```text
http://localhost:8080/mini-director.html
```

`localhost` meint deinen eigenen Rechner. `8080` ist die Nummer des lokalen Netzwerkanschlusses für den Server. Der Terminalprozess muss währenddessen laufen; mit `Strg+C` kannst du ihn beenden.

Die erste Lernversion konnte als Datei geöffnet werden. Für diesen Weg verwenden wir den Webserver, weil jetzt JavaScript-Module über Dateipfade importiert werden.

Falls die Einrichtung des Repositorys noch fehlt, stehen die Voraussetzungen und Installationsschritte im [Entwickler-Quickstart](./developers/quickstart.md).

#### Drei Eingabefelder ergänzen

Füge vor dem vorhandenen `<script type="module">` diesen HTML-Abschnitt ein:

```html
<h2>Verbindung zum echten Modell</h2>
<p>Der nächste Anfrageklick sendet Anweisung und Lernszene an diese Adresse.</p>
<label for="basisurl">Basis-URL eines kompatiblen Chat-Anbieters</label>
<input id="basisurl" type="url" placeholder="https://api.example.invalid/v1">
<label for="modell">Genaue Modellkennung</label>
<input id="modell" type="text" autocomplete="off">
<label for="schluessel">Dein API-Schlüssel, nur für die nächste Anfrage</label>
<input id="schluessel" type="password" autocomplete="off">
```

Die Adresse mit `example.invalid` ist ausdrücklich ein nicht funktionierender Platzhalter. Trage die Basisadresse deines tatsächlichen kompatiblen Anbieters ein. Hänge `chat/completions` nicht selbst an, denn das macht der Dienst.

Die Modellkennung muss zu diesem Anbieter und deinem Zugang passen. Aus dem Namen einer Modellfamilie allein kann die Anwendung keine gültige Kennung ableiten.

Ändere außerdem den sichtbaren Hinweis und den Text der Anfrageschaltfläche von „Beispielantwort“ auf „Echte Modellantwort“. Sonst würde die Oberfläche nach dem Umbau eine echte Anfrage irreführend als vorbereiteten Test bezeichnen.

#### Nur die Funktion `frageModell(...)` ersetzen

Ersetze die gleichnamige Testfunktion aus Abschnitt 15 durch diese Version:

```js
async function frageModell(anweisung, kontext) {
  const { makeService, keys } = await import('./js/core/ai.js');
  const dienst = makeService();
  const profilId = 'lernmodell';
  const basisUrl = el('basisurl').value.trim();
  const modell = el('modell').value.trim();
  const schluessel = el('schluessel').value.trim();
  el('schluessel').value = '';
  if (!modell || !schluessel) {
    throw new Error('Modellkennung und Schlüssel für diese Anfrage eingeben.');
  }

  dienst.upsert({
    id: profilId,
    provider: 'custom',
    label: 'Mein Lernmodell',
    baseUrl: basisUrl,
    model: modell,
    protocol: 'chat',
    structured: 'json_object'
  });
  keys.set(profilId, schluessel, false);

  try {
    const antwort = await dienst.generate({
      profileId: profilId,
      task: 'lern_director',
      model: modell,
      temperature: 0,
      maxTokens: 1000,
      messages: [
        {
          role: 'system',
          content: [
            'Du übersetzt Regiewünsche für eine kleine Lernanwendung.',
            'Antworte nur mit einem JSON-Objekt, ohne Markdown.',
            'Erlaubte oberste Felder: summary (Text), rules (genau eine Regel).',
            'Regelfelder: id, trigger, targetActorId, reaction, delayMs.',
            'id: kurze eindeutige Kennung aus Kleinbuchstaben, Zahlen und _.',
            'trigger enthält nur actorId, actionId und event.',
            'reaction enthält nur type="freeze" und durationMs.',
            'durationMs: Zahl größer 0 und höchstens 10000.',
            'delayMs: Zahl von 0 bis 10000.',
            'Benutze nur existierende Figuren, Handlungen und Marker.',
            'Wähle eine Regelkennung, die noch nicht in rules vorkommt.',
            'Wenn der Wunsch so nicht darstellbar ist, antworte',
            'mit {"summary":"Erklärung der Grenze","rules":[]}.',
            'Die Anwendung wird einen solchen Vorschlag ablehnen.'
          ].join('\n')
        },
        {
          role: 'user',
          content: 'Aktuelle Lernszene:\n' + JSON.stringify(kontext)
            + '\n\nRegiewunsch:\n' + anweisung
        }
      ]
    });
    return antwort.text;
  } finally {
    keys.forget(profilId);
  }
}
```

**Warum bleibt der restliche Code gleich?** Der Transport wurde ausgetauscht. Er liefert weiterhin Text. Die lokale Prüfung, die Vorschau und die bewusste Übernahme funktionieren wie vorher.

`import(...)` lädt vorhandenen JavaScript-Code als Modul. `makeService()` erzeugt einen Dienst. `upsert(...)` legt ein Profil an oder aktualisiert das Profil mit derselben Kennung. `profileId` wählt es gezielt für die Anfrage aus.

Die nicht geheimen Profileinstellungen werden vom vorhandenen Dienst im Browser gespeichert. Für diesen Lernzugang wird der Schlüssel nur im Arbeitsspeicher gesetzt und im `finally`-Block wieder daraus entfernt. Weil auch das Eingabefeld geleert wird, musst du für eine weitere Anfrage einen Schlüssel erneut eingeben. Er gehört niemals als Textkonstante in diese Datei.

Die Basis-URL wird mit den vorhandenen Regeln geprüft. Der Dienst übernimmt außerdem Zeitgrenzen, Fehlerbehandlung und die beschriebenen technischen Anpassungsversuche.

Das Beispiel legt ein eigenes Profil an; es ändert nicht automatisch die aktive Auswahl der Hauptanwendung. Die Lernseite sollte in einem eigenen Tab geöffnet werden, damit du ihre Bedienung getrennt ausprobieren kannst.

#### Was dieses kleine Anschlussbeispiel absichtlich noch nicht kann

Es verwendet ein kompatibles Chat-Protokoll. Es hat keine Modellauswahl aus einer geladenen Liste, keinen eigenen Verbindungstest und keine Reparaturschaltfläche.

Es verwendet einen strengeren JSON-Parser als das Hauptprojekt. Eine Modellantwort mit Markdown-Umrandung kann deshalb abgelehnt werden, obwohl man darin JSON erkennen könnte.

Es verarbeitet nur eine neue Erstarrungsregel. Ein Wunsch nach Aufstehen oder Gehen muss scheitern, statt als erfolgreiche Umsetzung ausgegeben zu werden. Die Vorschau zeigt zudem keine echte Körperpose.

Für einen vollständigen Director verwendest du die echten Szenendaten, `buildMessages(...)` und `validateDirection(...)`. Der kleine Lernvalidator ist für das Mini-Format zuständig und wird dadurch nicht zum Produktionsvalidator.

### 17.3 Wie du die Verbindung unabhängig von der Interpretation prüfst

Die Hauptanwendung besitzt **Test connection**. Dieser Test fragt gegebenenfalls die Modellliste ab und fordert eine winzige Antwort mit `{"ok": true}` an.

So kannst du unterscheiden:

- Verbindung und Zugang funktionieren grundsätzlich;
- die Regieanfrage ist zu lang oder hat ein Formatproblem;
- der Vorschlag ist fachlich falsch, obwohl die Verbindung funktioniert.

Ein erfolgreicher Verbindungstest beweist noch nicht, dass ein bestimmtes Modell jede komplexe Regieanweisung korrekt versteht.

<a id="so-pruefst-du-ob-dein-eigener-nachbau-richtig-arbeitet"></a>
## 18. So prüfst du, ob dein eigener Nachbau richtig arbeitet

Beginne jeden unabhängigen Versuch mit einer neu geladenen Lernseite. Für manuell bearbeitete Antworten kannst du zuerst **Beispielantwort anfordern** verwenden und danach die Antwort verändern.

| Versuch | Durchführung | Erwartetes Ergebnis |
|---|---|---|
| Gültiger Vorschlag | Beispielantwort anfordern | Vorschau vorhanden; bestätigte Regelliste noch leer |
| Bewusste Übernahme | Danach übernehmen | Regel steht in der Szene; Revision steigt |
| Syntaxfehler | Eine schließende Klammer aus der Antwort entfernen, dann prüfen | Ablehnung; keine Regel übernommen |
| Falsche Figur | `targetActorId` auf `unbekannt` setzen | Ablehnung |
| Falscher Marker | `impact` durch `zauber` ersetzen | Ablehnung |
| Falsche Fähigkeit | `freeze` durch `fliegen` ersetzen | Ablehnung |
| Ungültige Dauer | `durationMs` auf `-500` setzen | Ablehnung |
| Zahl als Text | `durationMs` auf `"2000"` setzen | Ablehnung, weil der Typ falsch ist |
| Zusätzliches Feld | Auf oberster Ebene `"geheimaktion": true` ergänzen | Ablehnung des unbekannten Feldes |
| Veraltete Antwort | Antwort anfordern, Schlag verschieben, alte Antwort erneut prüfen | Ablehnung wegen veralteter Revision |
| Ereignisbezug | Regel übernehmen, dann Schlag verschieben | Reaktionsbeginn verschiebt sich mit |
| Unabhängiges Springen | Nach Übernahme auf 6, dann 8, dann wieder 6 Sekunden springen | Bei unveränderter Ausgangsszene ist Sekunde 6 beide Male „erstarrt“ |
| Grenze | Auf exakt 7 Sekunden springen | In der unveränderten Ausgangsszene ist die Erstarrung beendet |
| Wiederholte Regel | Beispielregel übernehmen und erneut dieselbe anfordern | Ablehnung der doppelten Regelkennung |
| Verwerfen | Gültigen Vorschlag verwerfen | Bestätigte Szene bleibt unverändert |

Für den echten Modellanschluss kommt ein weiterer Versuch hinzu: Ein Providerfehler darf weder einen alten Vorschlag aktiv lassen noch eine halbfertige Änderung übernehmen.

**Warum zuerst ohne echtes Modell testen?** Eine vorbereitete Antwort ist wiederholbar. Damit findest du Fehler in deinem Programm, bevor wechselnde Modellantworten und Netzwerkprobleme dazukommen.

Im Repository gibt es bereits Unit- und Browsertests. Ein **Unit-Test** prüft eine Funktion mit festgelegten Eingaben. Ein **Browsertest** bedient die tatsächliche Oberfläche im Browser.

Die einschlägigen Tests sind unter anderem:

- `tests/unit/ai.test.js` für den Dienst und seine Adapter;
- `tests/unit/validate.test.js` für die lokale Prüfung;
- `tests/unit/breakdown.test.js` für die Drehbuchanalyse;
- `tests/unit/scene90.test.js` enthält außerdem Prüfungen des Figurenkontexts;
- `tests/e2e/ai-providers.spec.js` für die Anbieteroberfläche;
- `tests/e2e/director.spec.js` für Vorschau, Reparatur und Bestätigung.

Im geprüften lokalen Arbeitsstand ergänzen zusätzliche, noch unveröffentlichte Unit-Tests die Prüfung der Director-Reparaturen.

Ein Test mit simulierten Anbieterantworten bestätigt den getesteten Programmablauf. Er beweist keinen erfolgreichen Livezugang zu einem echten Anbieter. Auch eine erfolgreiche Anfrage zu einem Anbieter beweist nicht automatisch die Funktionsfähigkeit aller anderen.

<a id="typische-probleme-und-ihre-ursachen"></a>
## 19. Typische Probleme und ihre Ursachen

| Beobachtung | Mögliche Ursache | Sinnvoller nächster Schritt |
|---|---|---|
| „Kein API-Schlüssel“ | Kein Schlüssel für das gewählte Profil vorhanden | Schlüssel im vorgesehenen Feld eingeben |
| HTTP 401 oder 403 | Zugang wird vom Anbieter zurückgewiesen | Zugang und Berechtigungen prüfen |
| HTTP 402 oder Kontingentmeldung | Guthaben oder Kontingent reicht nicht | Anbieterzugang prüfen |
| HTTP 429 | Anfragen werden begrenzt | Warten und erneut versuchen |
| Modell nicht verfügbar | Kennung oder Zugriffsrecht passt nicht | Exakte Modellkennung und Zugang abgleichen |
| HTTP 404 oder 405 | Häufig falscher Endpunkt oder falsches Protokoll; die konkrete Meldung zählt | Basisadresse und Protokoll prüfen |
| Netzwerk-/CORS-Fehler | Browser kann die Antwort nicht erreichen oder lesen | Browserzugriff des Anbieters prüfen; gegebenenfalls manuellen Weg nutzen |
| Zeitüberschreitung | Antwort kommt nicht innerhalb der Grenze | Anbieterstatus und Anfragegröße prüfen, bewusst erneut versuchen |
| Eingabe zu lang | Das Kontextfenster des Modells reicht nicht | Kontext gezielt verkleinern; wichtige Kennungen behalten |
| JSON unvollständig | Ausgabegrenze erreicht oder falsches Format | Ausgabegrenze und Antwortauftrag prüfen |
| JSON korrekt, Vorschlag abgelehnt | Fachliche Regeln verletzt | Die konkreten lokalen Fehlermeldungen lesen |
| Gültiger Vorschlag tut das Falsche | Sprachliche Fehlinterpretation | Vorschau verwerfen und den Wunsch genauer formulieren |
| Eine Folge läuft doppelt | Dieselbe Darbietung wurde mehrfach beschrieben | Eine passende Darstellung verwenden; bei Folgen Blocking bevorzugen |
| „Geh dorthin“ bleibt unklar | Ziel fehlt im Kontext | Einen existierenden Ort oder eine Figur benennen |
| Bewegung wirkt anders als erwartet | Verfügbarer Clip oder prozedurale Annäherung reicht nicht | Tatsächliche Fähigkeiten und Hinweise prüfen |
| Reaktion bleibt an falscher Sekunde | Absolute Zeit statt Ereignisbezug gespeichert | Reaktion am semantischen Ereignis verankern |
| Rückwärtsspringen liefert anderen Zustand | Zustand hängt von vergangenen Wiedergabeaktionen ab | Zustand aus Szene, Ablauf und Zeitpunkt berechnen |

Eine neue Formulierung behebt keinen fehlenden API-Zugang. Ein anderer Anbieter behebt keinen Fehler im eigenen Validator. Es hilft, Verbindung, Datenform, fachliche Prüfung und künstlerische Absicht einzeln zu untersuchen.

<a id="wo-du-alles-im-projekt-wiederfindest"></a>
## 20. Wo du alles im Projekt wiederfindest

Die folgenden Dateien sind die maßgeblichen Stellen für diese Erklärung. Die Repository-Links zeigen auf den Hauptbranch; dein lokaler Arbeitsstand kann bereits weiter sein.

| Datei | Wofür du sie liest |
|---|---|
| [js/core/ai.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/ai.js) | Profile, Schlüsselverwaltung, Netzwerktransport, Adapter, strukturierte Ausgabe, Antwortparser und gemeinsamer Dienst |
| [js/ui/aiproviders.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/aiproviders.js) | Die sichtbare Anbieter- und Modellverwaltung |
| [js/core/director.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/director.js) | Der vollständige Regieprompt und sein Antwortformat |
| [js/ui/director.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/director.js) | Eingabe, Modellaufruf, Reparatur, Vorschau und ausdrückliche Bestätigung |
| [js/core/validate.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/validate.js) | Fachliche Prüfung eines Vorschlags und Schutz vor veraltetem Szenenstand |
| [js/core/blocking.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/blocking.js) | Erlaubte Bewegungsschritte und ihre Übersetzung in normale Handlungen |
| [js/core/props.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/props.js) | Tatsächliche Fähigkeiten von Requisiten |
| [js/core/breakdown.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/breakdown.js) | Prompt, Normalisierung und Textbelegprüfung der Drehbuchanalyse |
| [js/ui/breakdown.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/breakdown.js) | Analyse anfordern, Ergebnisse prüfen und Bühne bewusst zusammenbauen |
| [js/core/actorqa.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/actorqa.js) | Kontext und Prompt für Fragen an Figuren |
| [js/core/director-examples.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/director-examples.js) | Vorbereitete Regiebeispiele ohne neue Modellinterpretation |
| [js/core/nebius.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/nebius.js) | Kleine Kompatibilitätsdatei für ältere Importe; der zentrale Dienst liegt in ai.js |
| [js/core/scene.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/scene.js) | Grundlegende Szenendaten |
| [js/core/takes.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/takes.js) | Varianten und Änderungen an einer Variante |
| [js/core/schedule.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/schedule.js) | Den bestätigten Ablauf berechnen |
| [js/core/evaluate.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/evaluate.js) | Den Zustand zu einer bestimmten Zeit auswerten |
| [js/main.js](https://github.com/panndabea/agentic-animation-playground/blob/main/js/main.js) | Die Bausteine verbinden, Änderungen übernehmen und Wiedergabe steuern |

Zum Weiterverfolgen der vollständigen Verträge:

- [AI Providers](./ai-providers.md): Anbieter, strukturierte Ausgaben und tatsächliche Testgrenzen.
- [Schnittstellenverträge](./developers/contracts.md): Die Funktionen und ihre Vereinbarungen.
- [Szenenmodell](./developers/scene-model.md): Die verbindlichen Szenendaten.
- [Timeline](./developers/timeline.md): Berechnung und Auswertung des Ablaufs.
- [Script to Stage](./script-to-stage.md): Drehbuchanalyse und Zusammenbau der Bühne.
- [Architektur](./developers/architecture.md): Zusammenhang der Anwendungsteile.

Wenn du die echte Regieanbindung im Code nachvollziehen willst, lies in dieser Reihenfolge: `generate(...)` in der Director-Oberfläche, `buildMessages(...)`, `aiService.generate(...)`, `parseModelJson(...)`, `validateDirection(...)` und dann die Übernahmeschaltfläche der Vorschau.

<a id="kleines-woerterbuch-zum-nachschlagen"></a>
## 21. Kleines Wörterbuch zum Nachschlagen

| Begriff | Einfache Bedeutung in dieser Anleitung |
|---|---|
| Adapter | Übersetzt eine gemeinsame Anfrage in die Form eines Anbieters. |
| API | Vereinbarte Schnittstelle zwischen Programmen. |
| API-Key | Zugangsschlüssel für einen Anbieter. |
| Asset | Verwendbare Ressource, zum Beispiel ein 3D-Modell. |
| Await | Auf das Ergebnis einer zeitversetzten Aufgabe warten. |
| Backend | Serverteil einer Anwendung; dieses Projekt hat keinen eigenen Anfrageserver. |
| Blocking | Planung, wo Figuren hingehen, stehen, sitzen und hinschauen. |
| Breakdown | Aufschlüsselung einer Drehbuchszene in prüfbare Einträge. |
| Browser | Programm zum Öffnen und Bedienen der Website. |
| Clip | Vorhandene Animationssequenz. |
| Compiler | Berechnet aus der Szenenbeschreibung einen konkreten Ablauf. |
| Context / Kontext | Informationen, die das Modell für die aktuelle Aufgabe erhält. |
| Kontextfenster | Maximale Menge an Tokens, die das konkrete Modell im Austausch verarbeiten kann. |
| CORS | Browserregel für lesbare Antworten von anderen Webadressen. |
| Deterministisch | Gleiche Eingaben ergeben denselben berechneten Zustand. |
| Endpunkt | Adresse einer bestimmten API-Funktion. |
| Event / Ereignis | Benannter Moment wie der Aufprall einer Hand. |
| Halluzination | Plausibel klingende, aber falsche oder unbelegte Modellangabe. |
| Header | Zusatzangabe einer HTTP-Anfrage. |
| HTTP | Protokoll, mit dem unter anderem Browser und Webdienste Daten austauschen. |
| ID | Eindeutige Kennung eines Elements. |
| Inferenz | Ein trainiertes Modell für eine Antwort benutzen. |
| JSON | Festgelegte Textschreibweise für strukturierte Daten. |
| Kanonisch | Verbindliche Darstellung der Szenendaten. |
| LLM | Großes Sprachmodell. |
| LocalStorage | Browserspeicher, der ein Neuladen überdauern kann. |
| Marker | Benannter Moment innerhalb einer Handlung. |
| Mock / Stub | Austauschbarer Testersatz mit vorbereiteter Antwort. |
| Modell | Das konkret verwendete trainierte Sprachmodell. |
| Modul | JavaScript-Datei mit wiederverwendbaren Bestandteilen. |
| Overlay | Zusätzliche Änderungen über einem Grundstand; bei Takes eine Variantenebene. |
| Parameter | Benannte Eingabe einer Funktion oder einer Anfrage. |
| Parser | Liest einen Text in eine Datenstruktur ein. |
| Patch | Gezielte Änderung einzelner bestehender Angaben. |
| Prompt | Zusammengestellter Auftrag an das Modell. |
| Prozedural | Durch Programmregeln berechnet. |
| Provider | Anbieter der Modellschnittstelle. |
| Provenance | Herkunftsinformation eines Ergebnisses. |
| Revision | Versionsstand der Szene oder des Drehbuchs. |
| Schedule | Berechneter Ablaufplan mit Abschnitten und Ereignissen. |
| Schema | Beschreibung einer erwarteten Datenform. |
| Semantisch | Auf die Bedeutung eines Vorgangs bezogen. |
| Take | Eine Variante der Szene. |
| Temperatur | Parameter für die Auswahl der Antwortfortsetzung, soweit unterstützt. |
| Timeout | Abbruch nach Überschreiten einer Wartezeit. |
| Token | Kleine Texteinheit, mit der das Sprachmodell arbeitet. |
| UI | Sichtbare Bedienoberfläche. |
| URL | Adresse einer Ressource oder eines Diensts. |
| Validierung | Prüfung von Form, Werten und erlaubten Zusammenhängen. |

<a id="eine-sinnvolle-reihenfolge-fuer-deinen-eigenen-aufbau"></a>
## 22. Eine sinnvolle Reihenfolge für deinen eigenen Aufbau

1. **Schreibe zuerst auf, was dein Programm überhaupt kann.** Zum Beispiel: zwei Figuren, eine bekannte Handlung, eine Erstarrungsreaktion.
2. **Lege die Datenform fest.** Welche Felder gibt es? Welche Kennungen sind gültig? Welche Zahlenbereiche gelten?
3. **Baue den Prüfer mit einer vorbereiteten Antwort.** Fehlerhafte Daten müssen folgenlos abgelehnt werden.
4. **Baue Vorschau und Bestätigung.** Ein gültiger Vorschlag und eine übernommene Änderung sind unterschiedliche Zustände.
5. **Berechne den Ablauf aus bestätigten Daten.** Ereignisbezüge müssen beim Verschieben erhalten bleiben.
6. **Prüfe direktes Vorwärts- und Rückwärtsspringen.** Derselbe Zeitpunkt braucht denselben Zustand.
7. **Schreibe den Modellauftrag mit echten Kennungen und Grenzen.** Das Modell muss wissen, was möglich ist.
8. **Ersetze erst dann die vorbereitete Antwort durch einen Modellaufruf.** Der vorhandene Prüf- und Übernahmeweg bleibt bestehen.
9. **Ergänze Herkunftsinformationen und verständliche Fehler.** Du solltest nachvollziehen können, welches Modell welchen Vorschlag geliefert hat.
10. **Erweitere immer nur eine Fähigkeit nach der anderen.** Erst den erlaubten Vorgang implementieren und prüfen, dann im Prompt anbieten.

Für die Übersetzung menschlicher Wünsche bringt das Modell Sprachflexibilität mit. Damit daraus ein verlässliches Werkzeug wird, braucht es ebenso die klar beschriebene Datenform, die tatsächlichen Fähigkeiten des Programms und den überprüfbaren Weg bis zur bewussten Übernahme.
