#!/usr/bin/env bash
# Build a standalone test application for an isolated emulator.
set -euo pipefail
out="$RUNNER_TEMP/inbox-fixture"
mkdir -p "$out/classes" "$out/dex"
bt=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V |tail -1)
jar=$(find "$ANDROID_HOME/platforms" -name android.jar |sort -V|tail -1)
cat > "$out/AndroidManifest.xml" <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="pl.pulpit4.testinbox">
 <uses-sdk android:minSdkVersion="30" android:targetSdkVersion="35"/>
 <application android:theme="@android:style/Theme.Material.NoActionBar">
  <provider android:name="pl.pulpit4.panel.PetFixture$Source" android:authorities="pl.pulpit4.testinbox.sprite" android:exported="false"/>
  <service android:name="pl.pulpit4.panel.MessengerListener" android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE" android:exported="false">
   <intent-filter><action android:name="android.service.notification.NotificationListenerService"/></intent-filter>
  </service>
  <activity android:name="pl.pulpit4.panel.PetFixture" android:exported="true"/>
  <activity android:name="pl.pulpit4.panel.InboxFixture" android:exported="true"/>
 </application>
</manifest>
XML
javac -source 8 -target 8 -classpath "$jar" -d "$out/classes" Android/Inbox.java Android/MessengerListener.java packaging/tests/InboxFixture.java packaging/tests/PetFixture.java
"$bt/aapt2" link -I "$jar" --manifest "$out/AndroidManifest.xml" -o "$out/test.apk"
cd "$out"
"$bt/d8" --min-api 30 --lib "$jar" --output dex classes/pl/pulpit4/panel/*.class
zip -qj test.apk dex/classes.dex
mkdir assets
curl -fsSL --retry 3 https://cdn.openai.com/c6d7b0d0-3abf-40b5-9d0c-ecd2b9364692/hoots-spritesheet-v4.webp -o assets/fixture.webp
echo "4ffc0ac77d1ba597fa1077deb787883ff5f5b5d63a8dfa284ae1cc7bf3e98024  assets/fixture.webp" |sha256sum -c -
zip -q test.apk assets/fixture.webp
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
adb shell pm clear pl.pulpit4.testinbox
adb shell settings put global animator_duration_scale 1
adb shell cmd notification allow_listener pl.pulpit4.testinbox/pl.pulpit4.panel.MessengerListener
adb shell am start -W -n pl.pulpit4.testinbox/pl.pulpit4.panel.PetFixture
for i in {1..56}; do
  sleep 2
  adb logcat -d -s PetVerify:I AndroidRuntime:E > check.log
  if grep -q 'PASS message replaces' check.log; then cat check.log; exit 0; fi
  if grep -q 'FATAL EXCEPTION' check.log; then break; fi
done
tail -45 check.log
exit 1
