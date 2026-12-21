#!/bin/zsh
# Baut „Linda & Lollo – Der Reiterhof“ für iPhone/iPad und spielt es aufs verbundene Gerät.
#   ios/bauen.sh             bauen + aufs iPhone (per Kabel oder im selben WLAN) installieren + starten
#   ios/bauen.sh simulator   bauen + im iOS-Simulator starten (Selbsttest, Ergebnis in der Konsole)
# Braucht Xcode mit angemeldeter Apple-ID (Xcode → Einstellungen → Accounts). Eine kostenlose Apple-ID reicht.
set -e
cd "$(dirname "$0")"
export DEVELOPER_DIR=${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}
ID=${BUNDLE_ID:-lokal.reiterhof.lindalollo}

# 1. Spieldateien in die App legen (ohne Fotos, Tests und Werkzeuge)
mkdir -p game
rsync -a --delete --exclude .DS_Store --exclude test --exclude figuren-voll.bin ../game/index.html ../game/src ../game/lib ../game/assets game/

if [[ "$1" == sim* ]]; then
  xcodebuild -quiet -project Reiterhof.xcodeproj -scheme Reiterhof -configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath build PRODUCT_BUNDLE_IDENTIFIER=$ID build
  SIM=${SIM:-$(xcrun simctl list devices available -j | python3 -c 'import json,sys; d=json.load(sys.stdin)["devices"]; l=[x for k,v in d.items() if "iOS" in k for x in v if x["name"].startswith("iPhone")]; b=[x for x in l if x["state"]=="Booted"]; print((b or l)[-1]["udid"])')}
  xcrun simctl boot "$SIM" 2>/dev/null || true; open -a Simulator 2>/dev/null || true
  xcrun simctl install "$SIM" build/Build/Products/Release-iphonesimulator/Reiterhof.app
  SIMCTL_CHILD_REITERHOF_TEST=${MODUS:-linda} SIMCTL_CHILD_REITERHOF_QUERY=${QUERY:-} xcrun simctl launch --terminate-running-process --console-pty "$SIM" $ID &
  P=$!; sleep ${WARTE:-90}; kill $P 2>/dev/null || true
  exit 0
fi

# 2. Team (kostenlose Apple-ID reicht) und iPhone herausfinden
TEAM=${TEAM:-$(defaults export com.apple.dt.Xcode - 2>/dev/null | python3 -c '
import plistlib,sys
d=plistlib.loads(sys.stdin.buffer.read()); t=[]
for acc in (d.get("IDEProvisioningTeamByIdentifier") or {}).values():
    for x in acc: t.append((x.get("isFreeProvisioningTeam",False), x.get("teamID")))
for v in (d.get("IDEProvisioningTeams") or {}).values():
    for x in v: t.append((x.get("isFreeProvisioningTeam",False), x.get("teamID")))
t=[x for x in t if x[1]]; t.sort(); print(t[0][1] if t else "")' || true)}
[[ -z "$TEAM" ]] && { echo "Kein Apple-Team gefunden: In Xcode → Einstellungen → Accounts mit der Apple-ID anmelden (oder TEAM=XXXXXXXXXX setzen)."; exit 1; }
J=$(mktemp); xcrun devicectl list devices --json-output "$J" >/dev/null
DEV=${DEVICE:-$(python3 -c '
import json,sys
d=json.load(open(sys.argv[1]))["result"]["devices"]
ok=[x for x in d if x["hardwareProperties"].get("platform")=="iOS" and x["hardwareProperties"].get("reality","physical")=="physical" and x["connectionProperties"].get("tunnelState")!="unavailable"]
print(ok[0]["hardwareProperties"]["udid"] if ok else "")' "$J")}
rm -f "$J"
[[ -z "$DEV" ]] && { echo "Kein iPhone gefunden: iPhone per Kabel anschließen, entsperren und „Vertrauen“ tippen."; exit 1; }
echo "Team $TEAM, Gerät $DEV"

# 3. Bauen, signieren, installieren, starten
xcodebuild -quiet -project Reiterhof.xcodeproj -scheme Reiterhof -configuration Release -destination "id=$DEV" -derivedDataPath build \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration DEVELOPMENT_TEAM=$TEAM PRODUCT_BUNDLE_IDENTIFIER=$ID build
xcrun devicectl device install app --device "$DEV" build/Build/Products/Release-iphoneos/Reiterhof.app
xcrun devicectl device process launch --device "$DEV" $ID || echo "Installiert. Beim ersten Mal auf dem iPhone: Einstellungen → Allgemein → VPN & Geräteverwaltung → Entwickler-App vertrauen."
