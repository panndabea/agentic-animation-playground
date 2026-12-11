---
status: verified
verified: 2026-12-12
---

# Macbeth: vom Original zur Inszenierung

Das öffentliche Beispiel ist Shakespeares Bankettszene aus **Macbeth, Akt III,
Szene 4**. Die Oberfläche bleibt deutsch, der vollständige Quelltext englisch.
Der Ablauf ist **Original → 3D-Szene → eigene Inszenierung**.

## 1. Das Original lesen

Auf dem Startbildschirm **Mit Macbeth anfangen** wählen. Das neue Projekt beginnt
mit dem Text und einer leeren Bühne. Über **Drehbuch ansehen** lassen sich alle
Dialoge und ursprünglichen Bühnenanweisungen lesen. **Originaltext r1 · unverändert**
zeigt außerdem die vollständige Textdatei mit ihren Versumbrüchen.

Quelle ist [Project Gutenberg, Macbeth #1533](https://www.gutenberg.org/ebooks/1533),
englische Ausgabe, aktualisiert am 19. September 2025, Autor William Shakespeare
(1564–1616). Übernommen wurde ausschließlich der zusammenhängende Abschnitt von
`SCENE IV. The same. A Room of state in the Palace.` bis vor `SCENE V. The heath.`.
Die Distributionshinweise der Quellausgabe sind in
`data/scripts/LICENSE.gutenberg.txt` beigefügt.
Zeilenenden sind für das Repository auf LF vereinheitlicht; Wortlaut, Reihenfolge
und Bühnenanweisungen bleiben erhalten. Die Quelldatei liegt unter
`data/scripts/macbeth-act-3-scene-4.txt`, die identische Laufzeitkonstante unter
`js/core/macbeth-source.js`. Die Tests prüfen ihre Übereinstimmung.

Das ist der historische **Theatertext**, keine übernommene Film-Drehbuchfassung.
Das Originalwerk ist in Deutschland gemeinfrei (allgemeine Schutzfrist:
[§ 64 UrhG](https://www.gesetze-im-internet.de/urhg/__64.html)); diese Ausgabe ist
bei Project Gutenberg als Public Domain in den USA ausgewiesen. Es werden keine
moderne Übersetzung, filmischen Dialogänderungen, Schauspielerabbilder oder
Kostümentwürfe einer Verfilmung übernommen.

![Macbeth: unverändertes Original im Drehbuch-Drawer](/screenshots/script.png)

## 2. Die 3D-Szene aufbauen

**3D-Szene aus dem Original aufbauen** erstellt **Take A · 3D-Grundszene**:

- Alle 56 Sprechblöcke werden mit Verweisen auf ihre Originalstellen übernommen.
- Neun neutrale Mannequins vertreten Macbeth, Lady Macbeth, Ross, Lennox,
  den ersten Mörder, Banquos Geist, zwei Lords und einen Attendant.
- Ein nächtlicher Festsaal mit hohen Steinwänden, spitzen Fenstern, Balken,
  roten Stoffbahnen und Kamin bildet die Location. Zwei Tischmodule und sechs
  Stühle bilden das Bankett; eine Kamera zeigt die Bühne.
- Drei Tischleuchter mit je drei Kerzen, die Kerze an Banquos Platz und zwei
  Wandkerzen geben warmes Licht. Kaltes Mondlicht ergänzt die Beleuchtung.
- Es gibt noch keine Bewegungsregie. Mörder und Geist stehen an ihren Marken,
  sind zunächst aber ausgeblendet.

Die Anzahl der unbenannten Lords und Attendants ist im Original offen. Zwei
Lords und ein Attendant sind unsere ausdrücklich gekennzeichnete Einrichtung;
Lord 1 spricht stellvertretend den gemeinsamen Lords-Text. Der Quellen-Breakdown
führt die ursprünglichen Gruppen weiterhin mit offener Anzahl. Er wurde von Hand
erstellt, ist mit überprüften Textbelegen versehen und benötigt keinen API-Key.

Der Saal ist unsere Interpretation des im Original genannten Staatsraums. Seine
Architektur und Kerzen werden als eigene Einrichtung ausgewiesen. Portal,
Türnische, Bedienungsbereich und Korridor sind benannte Spielorte; die Gäste
verlassen den Saal durch die tatsächliche Portalöffnung. Der Festsaal kann auch
anderen Szenen aus der Architektur-Bibliothek hinzugefügt werden.

Kerzen in **Besetzung & Objekte → Scene → Props** auswählen. Position, Höhe und
Drehung sind veränderbar. **Zu Beginn angezündet** legt ihren Ausgangszustand
fest. Lichtänderungen am Abspielkopf werden zuerst zur Vorschau geöffnet und
anschließend mit Apply übernommen.

![Festsaal mit Kerzen, Mondlicht und Kamin](/screenshots/banquet-hall.png)

## 3. Eine eigene Inszenierung anlegen

Auf der Bühne **Eigene Inszenierung anlegen** wählen. Das erstellt
**Take B · Das Bankett kippt**. Take A und Originaltext bleiben erhalten.

Der Mörder erscheint an der Tür. Macbeth geht für den Bericht zu ihm und kehrt
anschließend an den Tisch zurück. Banquo erscheint auf Macbeths Platz. Macbeth
weicht zurück; die Gäste sehen zu Macbeth. Ross fordert sie zum Aufstehen auf,
Lady Macbeth bringt sie zurück auf ihre Plätze. Banquo verschwindet und kehrt
beim Toast erneut zurück. Schließlich gehen die Gäste; Macbeth und Lady Macbeth
bleiben bis zum Schluss des Dialogs allein.

Die Geistererscheinungen und Abgänge stammen aus Shakespeares Bühnenanweisungen.
Genaue Wege, Blickwechsel, Pausen, Startpositionen und Kameraeinstellungen sind
unsere Regie und werden in einer eigenen Director Note ausgewiesen. Gäste werden
nicht auf Banquo ausgerichtet. Die Momentknöpfe springen unter anderem zu
**Banquo erscheint**, **Macbeth weicht zurück** und **Banquo kehrt zurück**.
Sichtbarkeit wird aus dem Schedule ausgewertet und funktioniert auch beim
direkten Springen oder Rückwärtsscrubben.

Eine separate Director Note kennzeichnet unsere zusätzliche Lichtregie: Bei
Banquos erster Erscheinung erlischt die Kerze neben seinem Platz. Diese Note
kann deaktiviert werden; sie verändert Shakespeares Text nicht. Zurückspulen
stellt den früheren Flammenzustand wieder her. Auch das Flackern ist an die
Szenenzeit gebunden und bleibt beim Pausieren stehen.

In **Kamera & Shots** stehen vier Einstellungen für Bankett, Macbeth,
Lady Macbeth und Banquos Platz bereit. Diese Kameras gehören zu Take B;
Take A behält seine einzelne Übersicht. Das Projekt lässt sich einschließlich
Original, Takes und Inszenierung als JSON exportieren und wieder importieren.

![Banquo erscheint im kerzenbeleuchteten Festsaal](/screenshots/macbeth-stage.png)

![Vier Kameras der eigenen Inszenierung](/screenshots/macbeth-cameras.png)

## Grenzen dieser ersten Fassung

Der vollständige Text dauert mit dem Standard-Sprechtempo ungefähr acht Minuten;
das ist keine gekürzte Demo. Die Dauer wird aus dem Schedule berechnet und ändert
sich bei Sprechtempo- oder Timingänderungen. Die erste Inszenierung benutzt
vorhandene Geh-, Sitz- und Blickfunktionen. Der Geist erscheint als normaler
Mannequin ohne Transparenzeffekt. Der Saal ist ein eigener, stilisierter Entwurf,
keine historische Rekonstruktion. Kostüme, Speisen, Wein, Blut und differenzierte
Gesichtsmimik fehlen noch. Kerzen werden als Lichtcue geschaltet, ohne
Anzündanimation. Die Kaminflammen sind stilisierte, statische Geometrie. Leuchter
werfen aus Leistungsgründen keine eigenen dynamischen Schatten. Die letzten
Abgänge werden durch Ausblenden dargestellt. Für geänderte Textrevisionen gelten die vorbereiteten
Bühnen- und Regieoperationen nicht automatisch; sie müssen neu abgeleitet werden.

Der frühere kopierte moderne Beispieltext ist aus den ausgelieferten
Quelldateien entfernt; die alten Doku-Aufnahmen werden ersetzt und das überholte
Einreichungspaket mit Aufnahmen der bisherigen Szene wird entfernt. Die alten mechanischen Regressionen behalten ihre IDs,
verwenden aber einen unabhängig geschriebenen Equipment-Probetext. Bestehende
lokale Projekte und die Git-Historie werden dabei nicht verändert.
