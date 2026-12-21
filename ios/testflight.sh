#!/bin/zsh
# Lädt „Reiterhof“ zu TestFlight hoch. Braucht das kostenpflichtige Apple Developer Program (99 €/Jahr),
# in Xcode → Einstellungen → Accounts angemeldet, und in App Store Connect eine App mit derselben Bundle-ID.
#   BUNDLE_ID=de.beispiel.reiterhof ios/testflight.sh        (TEAM=XXXXXXXXXX optional)
set -e
cd "$(dirname "$0")"
export DEVELOPER_DIR=${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}
ID=${BUNDLE_ID:?Bitte BUNDLE_ID=… angeben (dieselbe wie in App Store Connect)}

# bezahltes Team (nicht das kostenlose „Personal Team“)
TEAM=${TEAM:-$(defaults export com.apple.dt.Xcode - 2>/dev/null | python3 -c '
import plistlib,sys
d=plistlib.loads(sys.stdin.buffer.read())
t={x.get("teamID") for acc in (d.get("IDEProvisioningTeamByIdentifier") or {}).values() for x in acc if not x.get("isFreeProvisioningTeam")}
print(sorted(t)[0] if t else "")' || true)}
[[ -z "$TEAM" ]] && { echo "Kein bezahltes Apple-Developer-Team in Xcode gefunden (das kostenlose Personal Team reicht für TestFlight nicht)."; exit 1; }

mkdir -p game build
rsync -a --delete --exclude .DS_Store --exclude test ../game/index.html ../game/src ../game/lib ../game/assets game/
BUILD=$(date +%Y%m%d%H%M)   # jede Version braucht eine neue Build-Nummer
echo "Team $TEAM, Bundle-ID $ID, Build $BUILD"

xcodebuild -quiet -project Reiterhof.xcodeproj -scheme Reiterhof -configuration Release -destination 'generic/platform=iOS' \
  -archivePath build/Reiterhof.xcarchive -allowProvisioningUpdates DEVELOPMENT_TEAM=$TEAM PRODUCT_BUNDLE_IDENTIFIER=$ID CURRENT_PROJECT_VERSION=$BUILD archive

cat > build/export.plist <<P
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string><key>destination</key><string>upload</string>
<key>teamID</key><string>$TEAM</string><key>signingStyle</key><string>automatic</string>
<key>uploadSymbols</key><true/><key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
P
xcodebuild -exportArchive -archivePath build/Reiterhof.xcarchive -exportOptionsPlist build/export.plist -exportPath build/export -allowProvisioningUpdates
echo "Hochgeladen. In App Store Connect → TestFlight erscheint der Build nach ca. 10–30 Minuten Verarbeitung."
