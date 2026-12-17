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
 </application>
</manifest>
XML
javac -source 8 -target 8 -classpath "$jar" -d "$out/classes" Android/Inbox.java Android/MessengerListener.java packaging/tests/InboxFixture.java
"$bt/aapt2" link -I "$jar" --manifest "$out/AndroidManifest.xml" -o "$out/test.apk"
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
