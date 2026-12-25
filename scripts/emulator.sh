#!/bin/sh
# 在云端的 Linux 上开一台安卓模拟器,等到开好:sh scripts/emulator.sh <API> 。用机器自带的 SDK。
set -e
image="system-images;android-$1;google_apis;x86_64"
bin="$ANDROID_HOME/cmdline-tools/latest/bin"
adb="$ANDROID_HOME/platform-tools/adb -s emulator-5580"
# 不说清楚的话,avdmanager 和 emulator 各找各的地方
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p dist/android-check "$ANDROID_AVD_HOME"
say() { echo "$(date +%T) $*"; }
say 装系统
timeout 300 "$bin/sdkmanager" "$image" emulator platform-tools < /dev/null | tail -3
say 建
echo no | "$bin/avdmanager" create avd -n check -k "$image" -d pixel_6 --force | tail -2
sudo chmod 666 /dev/kvm
# 不用 Vulkan:安卓 16 的模拟器用它画着画着会自己退出
say 开机
nohup "$ANDROID_HOME/emulator/emulator" -avd check -port 5580 -no-window -no-audio -no-boot-anim -no-snapshot -memory 4096 -gpu swiftshader_indirect -feature -Vulkan > dist/android-check/emulator.log 2>&1 &
pid=$!
i=0
until [ "$(timeout 10 $adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do
  i=$((i + 1))
  if [ $i -gt 150 ] || ! kill -0 $pid 2>/dev/null; then say 没开起来; tail -40 dist/android-check/emulator.log; exit 1; fi
  sleep 2
done
$adb shell input keyevent 82
say 开好了
