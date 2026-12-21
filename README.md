![Der Reiterhof](bilder/titel.jpg)

# Der Reiterhof

*Eine Projektbeschreibung, diktiert von Funkel (Einhorn, wohnhaft auf der großen Blumenwiese)*

Guten Tag. Man hat mir gesagt, auf GitHub schreibe normalerweise ein Mensch die Beschreibung.
Ich habe das Horn, also schreibe ich.

Früher stand dieser Hof auf dem Teppich in einem Kinderzimmer. Die Pferde waren aus Plastik, das Gras war aus Filz,
und wenn jemand wieherte, dann war es ein Kind. Dann hat jemand den Hof in einen Computer gestellt. Seitdem haben wir
Berge, Wetter und Nordlicht, und ich habe endlich eine Regenbogenmähne, die im Wind weht.

Zwei Mädchen kümmern sich um uns: eine mit **blauem Helm** (reitet gern Karamell) und eine mit **rosa Helm** (hat Geschmack,
reitet mich). Sie spielen zusammen an *einer* Tastatur. Das geht erstaunlich gut.

| | |
|---|---|
| ![Sprung über die Strohballen](bilder/sprung.jpg) | ![Zu zweit im Abendrot](bilder/zu-zweit.jpg) |
| *Karamell und ich. Ich bin die mit dem Glitzer.* | *Zu zweit im Abendrot* |
| ![Winternacht mit Nordlicht](bilder/nacht.jpg) | ![Funkel im Galopp](bilder/galopp.jpg) |
| *Winternacht. Für die Deko bin ich zuständig.* | *Mein bestes Profil. Es gibt kein schlechtes.* |

## Wer hier wohnt

Zwanzig Pferde, Ponys und Fohlen sowie ein Einhorn (ich). Dazu Tupfi, der jeden Ball zurückbringt, noch ein Hund, Katzen, Hühner
und Kaninchen. Außerdem eine Vogelscheuche, die auf dem Feld steht und zu allem schweigt.

## Was zu tun ist

- **Füttern, tränken, bürsten, ausmisten.** Über unseren Köpfen steht, was wir gerade brauchen. Wir sind da sehr direkt.
- **Reiten.** Schritt, Trab, Galopp, und dann über den Zaun, wenn niemand guckt.
- **Ein Rennen gewinnen.** Zwei Runden durch leuchtende Ringe, Zieleinlauf in Zeitlupe.
- **16 goldene Hufeisen finden.** Jedes macht uns schneller. Ich weiß, wo alle liegen. Ich sage nichts.
- **Klettern, schaukeln, rutschen, Trampolin springen.** Das ist für die Mädchen. Wir Pferde schauen zu und urteilen.
- **Decken auflegen, wenn es schneit.** Danke im Voraus.

Es gibt keine Gegner, keine Werbung und nichts zu kaufen, und man kann nicht verlieren. Eltern können eine Spielzeit einstellen. Ist sie um,
gehen die Pferde schlafen, und mit schlafenden Pferden kann man nicht verhandeln.

## In den Sattel

**Im Browser** (braucht nur Python 3, das Spiel läuft komplett auf dem eigenen Rechner):

```sh
cd game && python3 -m http.server 8642 --bind 127.0.0.1
```

Dann <http://127.0.0.1:8642> öffnen.

**Als Mac-Programm** (braucht die Xcode-Kommandozeilenwerkzeuge): `./app/bauen.sh`

**Auf iPhone und iPad** (braucht Xcode und eine Apple-ID): `ios/bauen.sh`

| | Blauer Helm | Rosa Helm |
|---|---|---|
| Laufen | W A S D | Pfeiltasten |
| Springen | Leertaste | ⇧ rechts |
| Aktion | E | Enter |
| Ablegen / absteigen | Q | , |

Alles Weitere, auch für Eltern, steht ausführlich in [LIESMICH.md](LIESMICH.md).

## Für Leute, die gern unter den Sattel schauen

- **Niemand hier ist ein gekauftes 3D-Modell.** Mädchen, Pferde und Hühner entstehen im Programm aus weichen mathematischen Formen,
  Mähnen und Haare aus einzelnen Strähnen. Ich bin im Grunde eine Formel. Eine sehr schöne.
- **Schneller Start:** Die ausgerechneten Figuren liegen fertig bei. Auf dem Mac dauert das Laden damit 1,5 statt 15 Sekunden.
- **Kein Baukasten, kein Paketmanager:** reines JavaScript mit [three.js](https://threejs.org), das beiliegt.
- **Der Film am Anfang** ist kein Video. Wir spielen ihn jedes Mal live. Ich mache meine Stunts selbst.
- **Die Musik** wird beim Spielen erzeugt. **Die Tierstimmen** sind echt, nur meine nicht. Einhörner lassen sich nicht aufnehmen.

## Dank

three.js (MIT) für die Bühne, [N8AO](https://github.com/N8python/n8ao) (CC0) für die weichen Schatten,
[BigSoundBank](https://bigsoundbank.com) (CC0) für Wiehern, Gackern und Vogelgesang. Holz, Teppich und Putz stammen aus dem echten Kinderzimmer.

Jetzt entschuldigt mich. Es schneit, und jemand kommt mit einer Decke.

*— Funkel* 🦄
