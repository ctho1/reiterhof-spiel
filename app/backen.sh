#!/bin/zsh
# Rechnet alle Tier- und Kinderfiguren einmal vor (game/assets/figuren-*.bin), damit das Spiel schnell startet.
# Nutzt die fertige App als Rechner: Sie öffnet sich dabei zweimal kurz und schließt sich von selbst.
set -e
cd "$(dirname "$0")/.."
A="Linda & Lollo Reiterhof.app"; T=$(mktemp -d)
for lod in voll mobil; do
  REITERHOF_TEST="$T/bild.jpg" REITERHOF_QUERY="backen&nointro&lod=$lod&q=niedrig" \
  REITERHOF_EVAL='for(let i=0;i<900&&!window.__ready;i++) await new Promise(r=>setTimeout(r,100)); return window.__bake();' \
  "$A/Contents/MacOS/Reiterhof" > "$T/$lod.txt" 2>/dev/null
  python3 -I - "$T/$lod.txt" "game/assets/figuren-$lod.bin" <<'P'
import sys, base64, re
m = re.search(r'success\(([A-Za-z0-9+/=]{1000,})\)', open(sys.argv[1]).read())
if not m: sys.exit('Vorberechnen fehlgeschlagen: ' + open(sys.argv[1]).read()[:300])
b = base64.b64decode(m[1]); open(sys.argv[2], 'wb').write(b); print(sys.argv[2], len(b) // 1024, 'KB')
P
done
rm -rf "$T"
