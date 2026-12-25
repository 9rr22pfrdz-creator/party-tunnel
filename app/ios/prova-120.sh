#!/bin/sh
# The game at 120 pictures a second, as an app of its own ("Party 120", com.partytunnel.prova120) beside the normal one.
# Only for our own phones: it uses an internal switch of Apple's web engine, never to be sent to the store.
#   sh app/ios/prova-120.sh <id of the phone>      (from the project folder; then install the app with devicectl)
set -eu
ios="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$ios/build"
plist="$ios/build/Info-120.plist"
cp "$ios/Info.plist" "$plist"
/usr/libexec/PlistBuddy -c 'Set :CFBundleDisplayName Party 120' -c 'Add :CADisableMinimumFrameDurationOnPhone bool true' "$plist"
xcodebuild -project "$ios/PartyTunnel.xcodeproj" -scheme PartyTunnel -configuration Release -destination "id=$1" \
  -derivedDataPath "$ios/build/120" -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  PRODUCT_BUNDLE_IDENTIFIER=com.partytunnel.prova120 INFOPLIST_FILE=build/Info-120.plist \
  SWIFT_ACTIVE_COMPILATION_CONDITIONS=HZ120 build
