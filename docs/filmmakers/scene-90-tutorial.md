---
status: verified
verified: 2026-12-03
---

# Scene 90 tutorial (KREUZZUG)

Scene 90 is the reference scene: a crisis meeting in the Eibsee lounge after a tunnel collapse. It ends with Lackner slamming his palm on the table and the whole room freezing. Every feature of the app is tested against it. This walkthrough takes about 20 minutes.

Each step says whether it is fully implemented. Where it is not, the step says so.

## 1. Open Scene 90 (implemented)

Open the app and choose **Szene 90 öffnen** on the start screen. The **Szene** overview shows the original screenplay excerpt beside the live crisis room, with ten figures and cameras 90A–90D. Choose **Bühne öffnen** to continue. The four top tabs—**Szene**, **Bühne**, **Inszenierung**, **Kamera**—can be revisited freely. Imports and empty stages are under **Eigenes Drehbuch oder leere Bühne**; existing projects appear below the example. **Load Scene 90** is also available in the **•••** project menu.

![Scene 90 preparation: screenplay and live stage](/screenshots/workflow-scene90-preparation.png)

For a smaller example to experiment with, choose **Demo B · Group Reaction öffnen**
on the start screen. It opens the existing three-actor reaction demo directly on
the stage, ready to play with **▶**.

## 2. Identify Lackner, Falk and Rothier (implemented)

Click actors on the stage or use **Figur auswählen** in the inspector. **Besetzung & Objekte** opens the Scene/Library/Animations panel. **Figur bearbeiten** expands detailed properties.

- **Lackner**: the politician; he enters, paces in front of the screen and slams the table.
- **Falk**: the engineer with the laser pointer and Kleinkirchner's laptop.
- **Rothier**: one of the officials at the table; his line "If it was an explosion… it's an attack" starts the panic.

## 3. Understand the room (implemented)

A double-height lounge with a glass front to the lake and mountains, a long table with ten chairs, a screen, stairs along the rock wall to a gallery, and the entrance. Furniture blocks walking: actors walk around the table and get in and out of chairs sideways.

## 4. Review character actions (implemented)

Open **Inszenierung**. Play with **▶** or use the scene-time slider. The moment strip jumps to **Falk am Screen**, **Rothiers Warnung**, **Tischschlag**, **Blicke zu Lackner** and **Kleinkirchner geht**, wherever these events exist in the current schedule. **Spuren aufklappen** reveals individual tracks and detailed playback/voice controls. Watch the business: the technician threads cables, someone sorts papers, Falk points the laser at the mountain on the screen, officials reach for phones and radios after Rothier's line. Each action is a bar on the timeline; markers inside it (e.g. *impact*, *secured*) are its key moments.

## 5. Give a blocking instruction (implemented)

Select Rothier, choose **Bewegung planen**, then **Move To** and click a spot near the window. The route appears. Or open **Regie mit AI …** and write *"Rothier stands up after the slam and walks to the window"*. Check the preview and press **Apply direction**. (The AI Director needs a provider under **••• → AI**.)

## 6. Inspect the laser pointer (implemented)

Select Falk. His reach for the laser pointer has a *contact* and a *secured* marker. Scrub across them: Falk only holds the pointer from *secured* on. Before that it lies on the table, even if his hand is already touching it.

## 7. Rehearse the table slam (implemented)

Choose **Tischschlag** in the moment strip. The inspector selects Lackner and shows its reference to Rothier’s line 17, the authored offset, and linked reactions. **Moment abspielen** rehearses a short range around the action. **Versatz (s)** retimes the anchored action and dependent reactions with normal Take-scoped undoable edits. The action starts 0.9 s after Rothier’s line ends; its compiled impact is the event `lackner.table_slam.impact`. At impact the technician and the paper sorter freeze, the officials who were reaching freeze mid-reach, and everyone turns to look at Lackner. His "STOP!" line starts 80 ms after impact.

![Inszenierung: retimed table-slam action and linked reactions](/screenshots/workflow-scene90-directing.png)

## 8. Watch synchronized reactions (implemented)

Drag the playhead back and forth across the slam. The frozen poses, who holds which phone, and where everyone looks are identical every time, whether you play, jump or scrub backwards.

## 9. Use multiple cameras (implemented)

Switch to **Kamera**. A large monitor shows the selected setup, with 90A–90D beneath it. Click a thumbnail to change the main view. Edit **Brennweite**, choose **Shot anlegen**, or open **iPhone verbinden**. All views share the same scene time. **Vier Kameras** switches to the four-monitor wall; **Einzelbild** returns to the focused view. **Capture all** saves a frame from each enabled camera. **Kamera im Detail** exposes transforms, cues and capture options; **Kameras verwalten** exposes saved setups and camera creation.

## 10. Create a take variation (implemented)

Open **Takes** from the Take indicator or **•••**, press **+ New take** and name it "Delayed Tension". In Take B, delay the slam by two seconds (drag its bar or ask the Director). Everyone who freezes on the slam now freezes two seconds later; Take A is unchanged. **Compare takes…** shows both side by side, synchronised on the impact.

## 11. Record a motion (implemented; webcam not tested by us)

Open **Ansicht → Motion Studio**, choose Rothier, record a hesitant reach for the phone, add a *contact* marker, **Save to Library** and assign it. Rothier now performs your motion and still freezes at the slam. The webcam path is tested only with synthetic movement; see [Known limitations](/known-limitations).

## 12. Export a shot list (implemented)

Open **Kamera → Shotliste öffnen**, **+ New shot** with camera 90B, tied to the impact from −2 s to +3 s. Capture storyboard frames at the start and the impact, then export the **Storyboard PDF** or the production package (ZIP).

---

How the table slam works under the hood: [Deterministic timeline → the Scene 90 table slam](/developers/timeline#the-scene-90-table-slam).
