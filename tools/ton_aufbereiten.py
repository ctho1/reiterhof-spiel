# Schneidet die Tieraufnahmen (CC0, bigsoundbank.com) zu und legt sie als kleine m4a-Dateien in game/assets/ton ab.
# Aufruf: python3 ton_aufbereiten.py <Ordner mit den mp3-Dateien>   (braucht numpy und Apples afconvert)
import sys, os, subprocess, wave, tempfile
import numpy as np
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game', 'assets', 'ton'); SR = 44100
# Name: (Nummer bei bigsoundbank, von, bis, Hochpass, Tiefpass)
T = {
 'wiehern1': ('0863', 0.05, 2.3, 120, 6500), 'wiehern2': ('1541', 0.0, 1.12, 120, 6500), 'wiehern3': ('1542', 0.05, 1.6, 120, 6500),
 'brummeln1': ('1212', 0.0, 1.4, 90, 5000), 'brummeln2': ('1214', 0.0, 1.45, 90, 5000), 'brummeln3': ('1217', 0.05, 1.6, 90, 5000),
 'schnauben1': ('0285', 0.0, 0.6, 90, 5500), 'schnauben2': ('0286', 0.08, 0.78, 90, 5500), 'schnauben3': ('1543', 0.0, 0.7, 90, 5000),
 'hund1': ('2954', 0.05, 0.75, 110, 6000), 'hund2': ('2954', 2.4, 3.2, 110, 6000), 'hund3': ('2954', 5.0, 5.4, 110, 6000), 'hund4': ('2954', 11.75, 12.5, 110, 6000),
 'katze1': ('0494', 0.0, 0.5, 200, 6500), 'katze2': ('1476', 0.0, 0.7, 200, 6500), 'katze3': ('1478', 0.0, 0.9, 200, 6500), 'schnurren': ('0436', 0.5, 4.5, 40, 3000),
 'huhn1': ('0453', 0.0, 1.05, 200, 5500), 'huhn2': ('0453', 1.45, 2.35, 200, 5500), 'huhn3': ('0976', 6.0, 7.3, 200, 5500), 'huhn4': ('0976', 4.35, 5.6, 200, 5500),
 'kauen1': ('0862', 8.2, 9.8, 120, 5000), 'kauen2': ('0862', 11.3, 12.8, 120, 5000), 'kauen3': ('0862', 20.3, 21.9, 120, 5000),
 'amsel1': ('3474', 0.4, 3.0, 900, 7500), 'amsel2': ('3476', 0.4, 3.4, 900, 7500), 'amsel3': ('3480', 0.2, 2.8, 900, 7500), 'amsel4': ('3483', 0.2, 2.9, 900, 7500), 'amsel5': ('3490', 0.5, 3.4, 900, 7500), 'amsel6': ('3495', 0.1, 2.6, 900, 7500),
 'rotkehlchen1': ('1667', 0.0, 2.3, 1200, 8000), 'rotkehlchen2': ('1671', 0.0, 2.2, 1200, 8000), 'rotkehlchen3': ('1673', 0.0, 2.6, 1200, 8000),
 'nachtigall1': ('3086', 0.0, 5.1, 900, 7000), 'nachtigall2': ('3087', 0.0, 3.3, 900, 7000),
 'kauz1': ('1763', 0.1, 1.7, 250, 3500), 'kauz2': ('1763', 4.4, 7.2, 250, 3500),
 'grillen': ('1020', 3.5, 13.6, 1500, 6500),
}
def band(x, lo, hi):   # Bandpass mit weichen Flanken im Frequenzbereich
    n = len(x) + SR // 2; X = np.fft.rfft(x, n); f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(X / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 6) / np.sqrt(1 + (f / hi) ** 6), n)[:len(x)]
os.makedirs(OUT, exist_ok=True); tmp = tempfile.mkdtemp(); ges = 0
for name, (nr, a, b, lo, hi) in T.items():
    w = os.path.join(tmp, nr + '.wav')
    if not os.path.exists(w): subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16@%d' % SR, '-c', '1', '--mix', os.path.join(SRC, nr + '.mp3'), w], check=True)
    r = wave.open(w); x = np.frombuffer(r.readframes(r.getnframes()), np.int16).astype(float) / 32768
    x = band(x, lo, hi)[int(a * SR):int(b * SR)]
    fi, fo = int(0.012 * SR), int(min(0.18, len(x) / SR * 0.2) * SR)
    x[:fi] *= np.sin(np.linspace(0, np.pi / 2, fi)) ** 2; x[-fo:] *= np.cos(np.linspace(0, np.pi / 2, fo)) ** 2
    h = int(0.05 * SR); rms = max(np.sqrt((x[i:i + h] ** 2).mean()) for i in range(0, max(1, len(x) - h), h))
    x *= min(0.25 / rms, 0.95 / np.abs(x).max())      # lauteste Stelle überall gleich laut
    o = os.path.join(tmp, name + '.wav'); q = wave.open(o, 'wb'); q.setnchannels(1); q.setsampwidth(2); q.setframerate(SR); q.writeframes((x * 32767).astype(np.int16).tobytes()); q.close()
    z = os.path.join(OUT, name + '.m4a'); subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '80000', o, z], check=True); ges += os.path.getsize(z)
print(len(T), 'Dateien,', ges // 1024, 'KB')
