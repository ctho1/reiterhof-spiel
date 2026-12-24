![Der Reiterhof](bilder/reiterhof.jpg)

# Der Reiterhof

Ein 3D-Spiel für Kinder, in dem man auf einem Bauernhof Pferde versorgt, reitet und die Umgebung erkundet.
Es läuft auf dem Mac, auf iPhone und iPad und im Browser, allein oder zu zweit am geteilten Bildschirm.
Es braucht keine Internetverbindung und enthält weder Werbung noch Käufe. Die Spielsprache ist Deutsch.

| | |
|---|---|
| ![Der Hof mit Stall und Clubhaus](bilder/hof.jpg) | ![Zwei Reiterinnen auf der weiten Wiese vor den Bergen](bilder/wiese.jpg) |
| *Der Hof mit Stall und Clubhaus* | *Ausritt auf der Weiten Wiese* |
| ![Einhorn im Galopp](bilder/galopp.jpg) | ![Sprung über Strohballen](bilder/sprung.jpg) |
| *Das Einhorn Funkel im Galopp* | *Sprung über die Strohballen auf dem Galoppierfeld* |
| ![Winternacht mit Polarlicht](bilder/nacht.jpg) | ![Geteilter Bildschirm im Abendrot](bilder/zu-zweit.jpg) |
| *Nacht mit Schnee und Polarlicht* | *Zu zweit am geteilten Bildschirm, Abendrot* |

## Was das Spiel kann

**Tiere versorgen**
- 20 Pferde, Ponys und Fohlen, ein Einhorn, dazu Hunde, Katzen, Hühner und Kaninchen
- füttern, tränken, bürsten, streicheln, ausmisten; Symbole über den Tieren zeigen, was sie brauchen
- frei laufende Pferde: Sie gehen von selbst los und bleiben nur bei geschlossener Tür in der Box
- Pferde am Strick führen und ihnen bei Regen und Schnee Decken auflegen

**Reiten**
- Schritt, Trab, Galopp und Springen, mit Sattel, Trense und Reithelm
- Parcours mit sechs Hindernissen und Bestzeit
- Pferderennen über zwei Runden, zu zweit gegeneinander
- Galoppierfeld mit Strohballen-Sprüngen
- weite, hügelige Wiese vor dem Hof zum freien Reiten

**Erkunden und sammeln**
- 16 versteckte goldene Hufeisen, jedes macht den Galopp etwas schneller
- Hof-Aufgaben, die Sterne und neue Level bringen
- Klettern aufs Baumhaus und aufs Clubhaus-Dach
- Spielplatz mit Schaukeln, Rutsche, Trampolin, Wippe und Sandkasten

**Umgebung und Einstellungen**
- Tag, Abendrot und Nacht; Sonne, Regen und Schnee, in dem Kinder und Tiere Spuren hinterlassen
- zwei Umgebungen: Berglandschaft oder Kinderzimmer
- Spielzeitbegrenzung für Eltern
- automatisches Speichern des Fortschritts
- Steuerung über Tastatur, Gamepad oder Touch

## Starten

**Im Browser** (benötigt Python 3 für den lokalen Server):

```sh
cd game && python3 -m http.server 8642 --bind 127.0.0.1
```

Dann <http://127.0.0.1:8642> öffnen.

**Als Mac-App** (benötigt die Xcode-Kommandozeilenwerkzeuge): `./app/bauen.sh`

**Auf iPhone und iPad** (benötigt Xcode und eine Apple-ID): `ios/bauen.sh`

## Steuerung

| | Spielerin 1 | Spielerin 2 |
|---|---|---|
| Laufen und drehen | W A S D | Pfeiltasten |
| Springen, klettern | Leertaste | ⇧ rechts oder `-` |
| Aktion (nehmen, füttern, aufsteigen …) | E | Enter oder `.` |
| Ablegen, absteigen | Q | `,` |

Esc öffnet das Menü, H die Hilfe. Die vollständige Anleitung steht in [LIESMICH.md](LIESMICH.md).

## Technik

- JavaScript mit [three.js](https://threejs.org) (liegt bei), ohne Paketmanager und Build-Schritt
- Figuren und Tiere werden per Programm modelliert, es sind keine fertigen 3D-Modelle enthalten.
  Die berechneten Netze liegen bei; die Mac-App lädt dadurch in etwa 1,5 statt 15 Sekunden.
- Mac- und iOS-App sind schlanke Swift-Hüllen um dieselbe Webversion.
- Die Musik wird beim Spielen erzeugt, die Tierstimmen sind echte Aufnahmen.

## Verwendete Werke

- [three.js](https://threejs.org) (MIT)
- [N8AO](https://github.com/N8python/n8ao) für die Umgebungsverdeckung (CC0)
- Tieraufnahmen von [BigSoundBank](https://bigsoundbank.com) (CC0)
