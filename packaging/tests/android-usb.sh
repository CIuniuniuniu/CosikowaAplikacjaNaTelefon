#!/usr/bin/env bash
set -euo pipefail

# Android can report a null accessibility root during a cold launch.
read_window() {
  local attempt path tree
  for attempt in {1..5}; do
    path="/sdcard/panel-${BASHPID}-$attempt.xml"
    if adb shell uiautomator dump "$path" >/dev/null &&
       tree=$(adb shell cat "$path") && [[ "$tree" == *"<hierarchy"* ]]; then
      printf '%s\n' "$tree"
      return 0
    fi
    sleep 1
  done
  return 1
}

unzip -p release/Pulpit4-USB-Windows-x64.zip Pulpit4.apk > "$RUNNER_TEMP/panel.apk"
unzip -p legacy/Pulpit4-USB-Windows-x64.zip Pulpit4.apk > "$RUNNER_TEMP/legacy.apk"
adb install --no-streaming -r "$RUNNER_TEMP/legacy.apk"
adb shell pm list packages --user current pl.pulpit4.panel | grep -F 'package:pl.pulpit4.panel'
adb reverse tcp:43871 tcp:43871
token=$(printf 'a%.0s' {1..64})
cp -r Preview/icons Usb/
cd Usb
python3 ../packaging/tests/usb-display.py > "$RUNNER_TEMP/legacy-http.log" 2>&1 &
server=$!
trap 'kill "$server"' EXIT
sleep 1
adb shell am start -S -W -n pl.pulpit4.panel/.Panel --es session "$token"
for i in {1..15}; do
  tree=$(read_window)
  if [[ -f display-confirmed && "$tree" == *Ustawienia* ]]; then break; fi
  sleep 1
done
[[ -f display-confirmed && "$tree" == *Ustawienia* ]]
echo 'PASS: existing APK 1.0 displayed the current USB panel and acknowledged the session'
mv display-confirmed "$RUNNER_TEMP/legacy-confirmed"
kill "$server"
trap - EXIT
adb shell am force-stop pl.pulpit4.panel
adb install --no-streaming -r "$RUNNER_TEMP/panel.apk"
# Start the activity with the forwarding destination offline, then restore it.
# The static server serves the exact USB frontend; this test needs no account.
adb reverse tcp:43871 tcp:43871
token=$(printf 'a%.0s' {1..64})
adb shell am start -W -n pl.pulpit4.panel/.Panel --es session "$token"
sleep 2
read_window | grep -Eq 'Łączenie|Oczekiwanie'
python3 ../packaging/tests/usb-display.py > "$RUNNER_TEMP/panel-http.log" 2>&1 &
server=$!
trap 'kill "$server"' EXIT
for i in {1..20}; do
  tree=$(read_window)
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
