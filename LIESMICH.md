# Der Reiterhof

Ein 3D-Spiel für den Mac: Der Spielzeug-Bauernhof aus dem Kinderzimmer, in dem zwei Mädchen
herumlaufen, klettern, Tiere versorgen und reiten – alleine oder zu zweit an einer Tastatur.

Der Hof liegt in einer Berglandschaft mit Wald, Wolken, Abendrot und (nachts bei Schnee) Polarlicht.
Wer lieber im Kinderzimmer spielt: Im Menü unten auf **🧸** tippen.

## Starten

Doppelklick auf das Programm **Reiterhof** (`….app` im Projektordner) – das Spiel startet als eigenes Programm im
Vollbild (⌃⌘F wechselt Fenster/Vollbild, ⌘Q beendet). Beim ersten Mal fragt macOS evtl. nach:
dann Rechtsklick → *Öffnen* → *Öffnen*. Die App kann auch in den Programme-Ordner oder ins Dock
gezogen werden; sie braucht kein Internet und keinen Browser.

**App neu bauen** (nach Änderungen im Ordner `game/`): `./app/bauen.sh` im Terminal
(benötigt die Xcode-Kommandozeilenwerkzeuge).

Alternativ im Browser: Doppelklick auf `Reiterhof starten.command` oder im Terminal:

```
cd game && python3 -m http.server 8642 --bind 127.0.0.1
```

und dann http://127.0.0.1:8642 öffnen. Alles läuft lokal, es wird nichts ins Internet geschickt.

## Steuerung

| | Spielerin 1 (links) | Spielerin 2 (rechts) |
|---|---|---|
| Laufen / drehen | W A S D | Pfeiltasten |
| Springen / Klettern | Leertaste | ⇧ rechts oder `-` |
| Aktion (nehmen, füttern, bürsten, aufsteigen …) | E | Enter oder `.` |
| Ablegen / Absteigen | Q | `,` |
| Rennen | ⇧ links (oder einfach länger laufen) | länger laufen |

Esc = Pause/Menü · H = Hilfe · N = Musik · G = Grafikstufe (hoch/mittel/niedrig) ·
T = Tageszeit (Tag → Abendrot → Nacht mit Lichterketten, Laternen und Glühwürmchen) ·
X = Wetter wechseln: Sonne → Regen (Regentropfen, Pfützen, nasse glänzende Oberflächen, danach ein
Regenbogen) → Schnee (Schneefall, verschneite Wiesen und Dächer, Schneemänner; Kinder und alle Tiere hinterlassen Spuren) ·
Gamepads (PlayStation/Xbox) gehen auch.

Alleine spielen: alle Tasten steuern dieselbe Figur.

## Was man machen kann

- **Pferde versorgen:** Heu (Heuballen, Heuraufe), Karotten & Äpfel (Kisten vorm Reitstall),
  Wasser (Tränke, Schlauch, Teich, Waschbecken – mit Eimer), Bürsten (Putzkorb, Sattelkammer).
  Die Blasen über den Tieren zeigen, was sie gerade brauchen.
- **Reiten:** mit leeren Händen zu einem Pferd gehen – es bleibt dann stehen und wartet – und
  Aktion drücken (E bzw. Enter). Alle Pferde und das Pony Shetty sind reitbar, nur die Fohlen
  nicht. Vorwärts halten:
  Schritt → Trab → Galopp. Springen über Zäune und Hindernisse.
  Beim Aufsteigen bekommt das Pferd Schabracke, Sattel und Trense, die Mädchen setzen ihren Reithelm auf.
  Beim Absteigen verschwindet der Sattel wieder (eine aufgelegte Decke bleibt liegen).
- **Pferde spazieren von selbst:** Wo immer man ein Pferd abstellt – nach einer Weile geht es allein weiter,
  grast hier und dort und läuft auch auf die Weite Wiese hinaus. In einer Box bleibt es nur, wenn die **Tür zu** ist.
- **Weite Wiese:** Vorne führt ein großes Holztor hinaus auf eine riesige, leere Wiese mit sanften Hügeln
  (rund 190 × 160 m) zum freien Galoppieren. Am Waldrand dreht das Pferd von selbst um.
- **Galopp-Bonus:** Jedes gefundene goldene Hufeisen macht den Galopp etwas schneller
  (oben neben dem Hufeisen steht, um wie viel – bis zu +60 %).
- **Am Strick führen:** Führstrick nehmen (Haken am Waschplatz oder am Wiesentor), zu einem Pferd
  gehen und Aktion drücken: Das Pferd bekommt ein Halfter und läuft hinterher – im Schritt, wenn man
  geht, im Trab, wenn man rennt. Q bzw. `,` lässt los (auf Blumenwiese und Koppel bleibt es dann dort),
  Aktion daneben = aufsteigen.
- **Pferdedecken:** in der Sattelkammer und am Unterstand auf der Wiese – jedes Mal Aktion drücken
  gibt eine andere (rosa mit Herzen, blau mit Sternen, lila kariert, mintgrün mit Punkten).
  Mit der Decke zum Pferd: Aktion legt sie auf, Q bzw. `,` neben dem Pferd nimmt sie wieder ab.
  Beim Reiten liegt nur der hintere Teil hinter dem Sattel. Bei Regen und Schnee frieren Pferde
  ohne Decke (🥶 über dem Kopf).
- **Blumenwiese, Feld & Spielplatz:** Rechts durch die Hecke geht es weiter. Auf der
  großen Blumenwiese wohnen das **Einhorn Funkel** (leuchtendes Horn, Regenbogenmähne, Glitzerspur
  beim Galopp – nachts leuchtet das Horn richtig), Karamell und das Pony Nebel; dazu ein Unterstand
  mit Decken, Heu und Tränke. Daneben das **Galoppierfeld** mit Sandbahn rundherum und
  Strohballen-Sprüngen. Der **Spielplatz** hat Schaukeln (vorwärts drücken = Schwung holen,
  Springen = abspringen), einen Rutschturm (Leiter hoch, oben zur Rutsche laufen), ein Trampolin
  (Springen gedrückt halten = immer höher), eine Wippe und einen Sandkasten zum Sandburgen-Bauen.
- **Parcours:** Auf dem Reitplatz die Hindernisse 1 bis 6 der Reihe nach springen – mit Bestzeit.
- **Pferderennen:** Vorne am Hof liegt eine Rennbahn. Mit einem Pferd durchs Start-Tor reiten,
  dann zwei Runden durch alle leuchtenden Ringe (der Pfeil über dem Kopf zeigt den Weg).
  Zu zweit gewinnt, wer zuerst im Ziel ist – mit Zeitlupe, Konfetti und Rekord.
- **Klettern:** gegen Kanten laufen und springen. Ganz oben: die große Holztruhe,
  das Baumhaus am Teich und das Clubhaus-Dach (Treppe + Leiter).
- **Ausmisten** mit der Mistgabel, **Hühner** mit Körnern füttern, **Kaninchen** (neben dem Hühnerhof) mit Karotten,
  **Tupfi** den Ball zum Apportieren werfen, Katzen und Hunde streicheln, Stalltüren öffnen.
- **16 goldene Hufeisen** sind auf dem Hof versteckt (vier davon auf Wiese, Feld und Spielplatz).
- **Hof-Aufgaben** bringen Sterne; alle 5 Sterne gibt es ein neues Level und eine Rosette im
  Clubhaus. Der Fortschritt wird automatisch gespeichert.

Beim Spielstart läuft ein kleiner Film (gut 25 Sekunden, Taste drücken = überspringen): Morgenrot über den Bergen,
Funkel im Galopp, Fohlen Pünktchen, und die beiden Mädchen springen in Zeitlupe über die Strohballen.
Im Menü stehen Tageszeit, Wetter und Umgebung unten als Knöpfe; Grafikstufe und „Fortschritt löschen“ sind unter ⚙️ Mehr.

## Spielzeit begrenzen (für Eltern)

Im Menü auf **⏱ Spielzeit** klicken. Zuerst kommt eine kleine Rechenaufgabe (damit die Kinder
das nicht selbst umstellen), dann lässt sich einstellen:

- **Wie viele Minuten ein Spiel dauert:** *Aus*, 10, 15, 20, 30, 45, 60 oder mit − / + jede
  Zahl von 1 bis 240 Minuten.
- **Was passiert, wenn die Zeit um ist:** bleibt gesperrt, bis ihr es wieder freigebt ·
  nach 1 Stunde Pause wieder frei · am nächsten Tag wieder frei.

*Speichern* startet die Zeit neu. Die Uhr läuft nur, während wirklich gespielt wird (nicht im
Pause-Menü). Oben im Bild steht die Restzeit (⏱ 14:56). Bei 5 Minuten und bei 1 Minute kommt
ein Hinweis, die letzten 10 Sekunden ticken leise. Danach gehen die Pferde schlafen: Ein
Nachthimmel mit „Die Spielzeit ist um!“ legt sich über das Spiel, und weder Esc noch ein Neustart
der App heben das auf. Zum Freigeben unten rechts auf **🔒 Eltern** klicken, die Aufgabe lösen
und *Speichern*. Sterne, Hufeisen und Spielstand bleiben dabei erhalten.

## Auf dem iPhone / iPad

Die App „Reiterhof“ läuft auch auf iPhone und iPad, ganz ohne Internet (Ordner `ios/`).

**Installieren:** iPhone per Kabel anschließen und entsperren, in Xcode mit der Apple-ID angemeldet
sein (Xcode → Einstellungen → Accounts) und am iPhone den Entwicklermodus einschalten
(Einstellungen → Datenschutz & Sicherheit → Entwicklermodus). Dann im Terminal:

    ios/bauen.sh

Das baut die App, spielt sie aufs iPhone und startet sie. Beim allerersten Mal am iPhone:
Einstellungen → Allgemein → VPN & Geräteverwaltung → Entwickler-App → „Vertrauen“.
Mit der kostenlosen Apple-ID läuft die App **7 Tage** – danach einfach `ios/bauen.sh` nochmal
ausführen (Sterne, Hufeisen und Rekorde bleiben erhalten). Nach Änderungen am Spiel genauso.

**Steuerung mit den Fingern** (quer halten):
- Daumen links aufs Bild legen und schieben: nach vorne laufen, zur Seite drehen, nach hinten rückwärts;
  ganz weit schieben = rennen bzw. galoppieren, halb = langsamer.
- Rosa Pfeil: springen (an Kanten hochklettern) · ✋: Aktion – leuchtet gelb, wenn etwas geht
  (nehmen, füttern, bürsten, aufsteigen …) · Pfeil nach unten: ablegen / absteigen.
- Rechts übers Bild wischen: umsehen. Pause-Knopf oben links (dort auch Tageszeit, Wetter, Grafik).
- Aufgabenliste antippen = ein-/ausklappen.
- **Zu zweit:** jede bekommt eine Bildschirmhälfte mit eigenem Joystick und eigenen Knöpfen.

Damit es auf dem Handy flüssig läuft, nutzt die App dort eine sparsame Stufe (`game/src/detail.js`,
`game/src/blobshadow.js`): etwas gröber geformte Figuren und Pferde, weniger Grasbüschel und Haarsträhnen,
weiche Kontaktschatten unter Kindern und Tieren, keine Miniatur-Unschärfe; die Auflösung regelt sich
selbst. Gemessen auf dem iPhone 13 mini: allein ca. 55 fps, zu zweit ca. 50 fps, Aufbau ca. 5 Sekunden.
Am Mac bleibt alles in voller Qualität. Im Browser kann man die Touch-Steuerung mit `index.html?touch`
ausprobieren (`&lod=voll` bzw. `&lod=mobil` erzwingt die Detailstufe).

## Technik

three.js (lokal mitgeliefert in `game/lib/three`), alle Figuren und Tiere werden beim Start
prozedural aus weichen Formen modelliert, die Musik wird live erzeugt
(alle Klänge zum Anhören: `game/test/klaenge.html`).

**Die beiden Mädchen** (`game/src/characters.js`, `face.js`, `hair.js`): Die eine trägt Steppjacke und
Reitstiefel, die andere Wollmantel mit Ringelbündchen und Gummistiefel. Augenlider und Mund sind echte
Formen: Sie blinzeln, schauen umher und lachen beim Galoppieren, Springen, Schaukeln und Jubeln.

**Schneller Start** (`game/src/bake.js`): Die fertig ausgerechneten Figuren liegen in `game/assets/figuren-voll.bin`
(Mac) und `figuren-mobil.bin` (iPhone). Ändert man eine Figur, passen die alten Daten nicht mehr und das Spiel rechnet
diese Figur wieder live aus. `./app/bauen.sh` erneuert die Dateien von selbst (`app/backen.sh`). `?live` ignoriert sie.

**Menübild und Film** (`game/src/show.js`): Jede Kameraeinstellung ist ein kleiner Eintrag mit Dauer, Aufstellung,
Bewegung und Kamera. Bilder für Menükarten und Startbild: `game/assets/menu/`. `?nofilm` schaltet das Menübild ab.

**Tierstimmen:** echte Aufnahmen von BigSoundBank (Lizenz CC0, frei verwendbar), Liste in `game/assets/ton/QUELLEN.txt`,
aufbereitet mit `tools/ton_aufbereiten.py`. Fehlt eine Datei, springt der künstliche Klang ein.

**Klang:** Die Hintergrundmusik „Winterzauber“ ist eine leise, langsame Klangfläche mit Harfe, Celesta und ab
und zu einer fernen Flöte, ohne Schlagzeug. Alle Geräusche laufen durch einen Höhen-Dämpfer, damit nichts
blechern klingt. Schritte und Hufe folgen genau den Füßen der Figuren; im Schnee knirscht es.
Zu laut oder zu leise? `MUSIC_GAIN` (Musik) und `this.sfx.gain.value` (Geräusche) in `game/src/audio.js`.

**Schneespuren** (`game/src/tracks.js`): Schuhe, Hufe, Pfoten, Hasen- und Hühnerfüße. Neuer Schnee füllt sie nach
gut vier Minuten wieder auf. Unter Dächern liegt kein Schnee (`game/src/skymap.js`).

**Pferde** (`horse.js`, `horsehair.js`) und kleine Tiere (`smallanimals.js`) sind aus Querschnitten mit Muskeln und
Gelenken aufgebaut, Landschaft und Bäume stehen in `landscape.js` und `trees.js`.
Testseiten: `game/test/pferde.html`, `game/test/tiere.html`.

**Gelände, Gras und Wege:** `terrain.js` enthält Höhen, Wege und den Boden bis zum Horizont, `weidegras.js` das Gras
und die Blumen (wandern auf der Grafikkarte mit der Kamera mit und weichen Kindern und Pferden aus).
`nav.js` sucht den Tieren Wege um Zäune und durch offene Türen, damit niemand gegen einen Zaun läuft.

Die beiden Mädchen haben fein aufgelöste Köpfe, Augen mit Iris, Lidern und
Blinzeln, Hände mit Fingern, Haare aus Tausenden einzelnen Strähnen (mit Glanz und Nachschwingen),
Haut mit durchscheinendem Licht, Stoffe mit Woll-, Strick- und Steppstruktur.

Grafik: Ambient Occlusion (N8AO), Bloom, Miniatur-Tiefenschärfe, AgX-Farbgebung, Spiegelungen
der Umgebung, Lichtstrahlen mit Staub, 3D-Grasbüschel auf dem Spielteppich und
gebackene Schattierung/Stoffstruktur auf den Figuren. Die Holz-, Teppich-, Laminat-, Ziegel-,
Streu- und Spielteppich-Texturen sind aus eigenen Fotos ausgeschnitten
(`tools/photo_textures.py`); Personen sind darauf nicht zu sehen.

Grafikstufe mit **G** umschalten: *hoch* (Einzelspiel, Standard), *mittel* (Standard zu zweit),
*niedrig* (ohne Nachbearbeitung, für ältere Macs). Mit `?fps=1` bzw. der Anzeige unten rechts
sieht man die Bildrate; auf diesem MacBook laufen beide Modi mit 60 fps.
Startparameter zum Ausprobieren: `?auto=both`, `?q=niedrig`, `?fps=1`,
`?nointro`, `?ort=zimmer`, `?wetter=schnee`, `?zeit=abend` / `?zeit=nacht`. Testseite für die Figuren: `game/test/girls.html`.
Automatische Bildschirmfotos: `tools/dev/cdp.py` (braucht `pip install websocket-client`).
