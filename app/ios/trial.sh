#!/bin/sh
# Used by .github/workflows/app-ios.yml: opens the app in a simulated phone, lets the bot play, takes pictures.
set -u
app=app/ios/build/Build/Products/Debug-iphonesimulator/PartyTunnel.app
phone=$(xcrun simctl list devices available | grep "iPhone Air (" | tail -1 | grep -oE '[0-9A-F-]{36}')
echo "phone $phone" >> out/result.txt
xcrun simctl boot "$phone"; xcrun simctl bootstatus "$phone" -b > /dev/null
xcrun simctl install "$phone" "$app" || exit 1

play() {        # name, seconds, query
  xcrun simctl terminate "$phone" "$APP" 2> /dev/null
  xcrun simctl launch "$phone" "$APP" -pt "$3" > /dev/null
  sleep "$2"
  xcrun simctl io "$phone" screenshot "out/$1.png" > /dev/null 2>&1
  cp "$(xcrun simctl get_app_container "$phone" "$APP" data)/Documents/trial.txt" "out/$1.txt"
}
play title 25 "nopreview=1"
play phonk1 45 "song=phonk1&diff=expert&autostart=1&autoplay=1"
play synthwave 40 "song=synthwave&diff=hard&autostart=1&autoplay=1"
xcrun simctl spawn "$phone" log show --last 4m --style compact --predicate 'subsystem == "partytunnel" OR (process == "PartyTunnel" AND messageType == error)' | tail -n 80 > out/log.txt 2>&1
