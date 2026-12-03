# Technik und Modelle

Diese Liste beschreibt den vorhandenen Projektstand. Eine implementierte Integration belegt nicht, dass sie im Team oder in der Demo tatsächlich verwendet wurde.

## Kern des Prototyps

| Komponente | Verwendung | Herkunft oder Version |
|---|---|---|
| JavaScript, HTML, CSS | Browseranwendung ohne Backend und ohne Build-Schritt für die App | Native ES-Module |
| Three.js | 3D-Darstellung, Kameras, Figuren und Animationsmixer | r187, MIT |
| Quaternius Universal Animation Library 1 und 2 | Mannequins und 84 Animationsclips plus T-Pose | Freie Standard-Ausgaben, CC0 |
| Browser-Speicher | Projekt-Autosave; lokale Motion- und Sprachdaten je nach Funktion | localStorage / IndexedDB |
| WebRTC | Direkte Verbindung mit weiteren Browsern für Viewfinder und Blocking Board | Browser-API |
| Node.js und Playwright | Logiktests und Browserprüfungen | Entwicklungswerkzeuge |
| GitHub Pages | Bereitstellung der statischen Anwendung | Hosting laut Repository |
| VitePress | Projektdokumentation | Entwicklungswerkzeug |

## Optionale KI und Sprachmodelle

| Funktion | Implementierte Option | Nachweis und Grenze |
|---|---|---|
| Strukturierte Regievorschläge und Drehbuchanalyse | Nebius Token Factory; Standardmodell im Code: `Qwen/Qwen3-235B-A22B-Instruct-2507` | Nebius ist laut Projektdokumentation mit echten Anfragen geprüft. Das Standardmodell ist kein Nachweis des tatsächlich vom Team verwendeten Modells. |
| Weitere Regiemodelle | OpenAI, OpenRouter und eigene kompatible Endpunkte | Chatprofile laut Dokumentation mit simulierten Antworten geprüft. Keine konkrete Modellnutzung für die Einreichung bestätigt. |
| Lokale Spracherkennung | Transformers.js 3.8.1 und ONNX Runtime Web; `onnx-community/whisper-tiny`, optional `onnx-community/whisper-base` | Modelle werden erst bei Nutzung heruntergeladen; keine Live-Erkennung in der neutralen Demo. |
| Lokale Sprachausgabe | Piper; `en_US-libritts_r-medium` und `de_DE-thorsten-medium` | Einzelne lokale Generierung laut Dokumentation geprüft; nicht Bestandteil der neutralen Medien. |
| Cloud-Sprachausgabe | OpenAI Speech | Implementierte Option, laut Dokumentation nur mit simulierten Antworten geprüft. |
| Sprache über Browser | Web Speech API / Speech Synthesis | Verfügbarkeit abhängig vom Browser und den installierten Stimmen. |
| Webcam-Bewegungserfassung | MediaPipe Tasks Vision und Pose Landmarker Full / BlazePose | Lokale Verarbeitung vorgesehen; reale Webcam und echte Inferenz laut Dokumentation noch nicht geprüft. |

## Weitere Bibliotheken

es-module-shims für Import-Maps auf älteren Browsern; js-aruco2 für Marker-Erkennung; jsQR und qrcode-generator für das Geräte-Pairing; ONNX Runtime und Piper-Komponenten für lokale Sprachausgabe. Die vollständigen Herkunfts- und Lizenzangaben stehen in `ASSET_CREDITS.md` im Projektstamm.

## Kurze Fassung für ein Formular

JavaScript, HTML, CSS, Three.js r187, Quaternius Universal Animation Library 1 + 2 (Standard, CC0), Node.js, Playwright, GitHub Pages. Optionale KI-, Sprach- und Motion-Komponenten: Nebius Token Factory, kompatible OpenAI-/OpenRouter-Schnittstellen, Transformers.js, Whisper, ONNX Runtime Web, Piper und MediaPipe.

**Vor der Abgabe:** Optionale Komponenten auf die tatsächlich eingesetzten reduzieren. Bei der Modellfrage erst nach Bestätigung eine konkrete Modell-ID als verwendet angeben. Die Medien dieses Pakets nutzen die vorbereitete Gruppendemo ohne Live-KI-Anfrage.
