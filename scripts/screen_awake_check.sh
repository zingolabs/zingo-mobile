#!/usr/bin/env bash
# Run by the Maestro nightly after the screen-awake flow. Arms a ten-second
# screen-off timeout and passes when the screen is still on twenty idle
# seconds later. Every two seconds it records the screen state and whether
# the app's window holds FLAG_KEEP_SCREEN_ON, so a failure shows whether the
# app never set the flag or cleared it. The UI at the start shows the sync
# state. Everything lands in /tmp/screen-awake.
set -u
out=/tmp/screen-awake
mkdir -p "$out"

# The window block of the app's activity, from `dumpsys window windows`.
app_window() {
  adb shell dumpsys window windows |
    awk '/Window #[0-9]+ Window\{/ { p = /org\.ZingoLabs\.Zingo\/.*MainActivity/ } p'
}

sample() {
  local wake keep
  wake=$(adb shell dumpsys power | grep -o 'mWakefulness=[A-Za-z]*' | head -1)
  if app_window | grep -q 'KEEP_SCREEN_ON'; then keep=keep-screen-on; else keep=no-flag; fi
  echo "$(date -u +%H:%M:%S) $wake $keep $(adb shell dumpsys window | grep -m1 mCurrentFocus | tr -s ' ')" |
    tee -a "$out/timeline.txt"
}

adb exec-out screencap -p > "$out/start.png"
adb shell uiautomator dump /sdcard/ui.xml > /dev/null && adb pull -q /sdcard/ui.xml "$out/start-ui.xml"
app_window > "$out/start-window.txt"

adb shell settings put global stay_on_while_plugged_in 0
adb shell settings put system screen_off_timeout 10000
sample
for _ in $(seq 10); do
  sleep 2
  sample
done

adb exec-out screencap -p > "$out/end.png"
adb shell dumpsys power > "$out/dumpsys-power.txt"
grep --quiet 'mWakefulness=Awake' "$out/dumpsys-power.txt"
