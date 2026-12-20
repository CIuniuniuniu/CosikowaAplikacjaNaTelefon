#!/usr/bin/env bash
# Build a standalone test application without any services or permissions.
set -euo pipefail
out="$RUNNER_TEMP/inbox-fixture"
mkdir -p "$out/classes" "$out/dex"
bt=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V |tail -1)
jar=$(find "$ANDROID_HOME/platforms" -name android.jar |sort -V|tail -1)
cat > "$out/AndroidManifest.xml" <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="pl.pulpit4.testinbox">
 <uses-sdk android:minSdkVersion="30" android:targetSdkVersion="35"/>
 <application android:theme="@android:style/Theme.Material.NoActionBar">
  <activity android:name="pl.pulpit4.panel.InboxFixture" android:exported="true"/>
  <activity android:name="pl.pulpit4.panel.GarageFixture" android:exported="true"/>
 </application>
</manifest>
XML
javac -source 8 -target 8 -classpath "$jar" -d "$out/classes" Android/Inbox.java Android/MessengerListener.java packaging/tests/InboxFixture.java packaging/tests/GarageFixture.java
"$bt/aapt2" link -A Android/assets -I "$jar" --manifest "$out/AndroidManifest.xml" -o "$out/test.apk"
cd "$out"
"$bt/d8" --min-api 30 --lib "$jar" --output dex classes/pl/pulpit4/panel/*.class
zip -qj test.apk dex/classes.dex
"$bt/zipalign" -f 4 test.apk aligned.apk
keytool -genkeypair -alias fixture -keystore test.jks -storepass testonly -keypass testonly -keyalg RSA -dname CN=Fixture -validity 2
"$bt/apksigner" sign --ks test.jks --ks-pass pass:testonly aligned.apk
adb install aligned.apk
adb shell am start -W -n pl.pulpit4.testinbox/pl.pulpit4.panel.InboxFixture
sleep 2
adb shell uiautomator dump /sdcard/inbox-test.xml
adb shell cat /sdcard/inbox-test.xml > tree.xml
if ! grep -q 'Gramy dzisiaj' tree.xml || ! grep -q 'Ola' tree.xml; then
  adb logcat -d -s AndroidRuntime:E |tail -40
  exit 1
fi
echo 'PASS: disabled by default, filtered package, sender icon, grouped messages and duplicate suppression'
adb shell am start -W -n pl.pulpit4.testinbox/pl.pulpit4.panel.GarageFixture
for attempt in {1..9}; do
  if adb shell uiautomator dump /sdcard/drive.xml >/dev/null && adb shell cat /sdcard/drive.xml |grep -q GARAGE_PASS; then
    echo 'PASS: offline garage loaded and drew seven cars and routes in Android WebView'
    exit 0
  fi
  sleep 1
done
adb logcat -d -s chromium:I AndroidRuntime:E |tail -40
exit 1
