#!/bin/sh
# 在云端的 Linux 上开一台安卓模拟器,等到开好:sh scripts/emulator.sh <API> 。用机器自带的 SDK。
set -e
image="system-images;android-$1;google_apis;x86_64"
bin="$ANDROID_HOME/cmdline-tools/latest/bin"
"$bin/sdkmanager" "$image" emulator platform-tools < /dev/null > /dev/null
echo no | "$bin/avdmanager" create avd -n check -k "$image" -d pixel_6 --force > /dev/null
sudo chmod 666 /dev/kvm
mkdir -p dist
nohup "$ANDROID_HOME/emulator/emulator" -avd check -port 5580 -no-window -no-audio -no-boot-anim -no-snapshot -memory 4096 -gpu swiftshader_indirect > dist/emulator.log 2>&1 &
adb="$ANDROID_HOME/platform-tools/adb"
timeout 300 "$adb" -s emulator-5580 wait-for-device || { tail -30 dist/emulator.log; exit 1; }
i=0
until [ "$("$adb" -s emulator-5580 shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do i=$((i + 1)); [ $i -lt 150 ] || { tail -30 dist/emulator.log; exit 1; }; sleep 2; done
"$adb" -s emulator-5580 shell input keyevent 82
