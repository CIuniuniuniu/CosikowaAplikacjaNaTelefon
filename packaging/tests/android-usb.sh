#!/usr/bin/env bash
set -euo pipefail
unzip -p release/Pulpit4-USB-Windows-x64.zip Pulpit4.apk > "$RUNNER_TEMP/panel.apk"
adb install -r "$RUNNER_TEMP/panel.apk"
# Start the activity with the forwarding destination offline, then restore it.
# The static server serves the exact USB frontend; this test needs no account.
adb reverse tcp:43871 tcp:43871
token=$(printf 'a%.0s' {1..64})
adb shell am start -W -n pl.pulpit4.panel/.Panel --es session "$token"
sleep 2
adb shell uiautomator dump /sdcard/window.xml >/dev/null
adb shell cat /sdcard/window.xml | grep -Eq 'Łączenie|Oczekiwanie'
cp -r Preview/icons Usb/
cd Usb
python3 ../packaging/tests/usb-display.py > "$RUNNER_TEMP/panel-http.log" 2>&1 &
server=$!
trap 'kill "$server"' EXIT
for i in {1..20}; do
  adb shell uiautomator dump /sdcard/window.xml >/dev/null
  tree=$(adb shell cat /sdcard/window.xml)
  if [[ -f display-confirmed && "$tree" == *Ustawienia* && "$tree" != *"Oczekiwanie na komputer"* ]]; then
    echo 'PASS: activity recovered after initial connection failure and displayed settings'
    exit 0
  fi
  sleep 2
done
adb logcat -d -s chromium:I AndroidRuntime:E | tail -50
adb shell dumpsys webviewupdate | head -15
cat "$RUNNER_TEMP/panel-http.log"
exit 1
