#!/usr/bin/env bash
# Runs each Maestro flow in a folder on its own, so a failure is reported per
# flow, and prints what was on screen when a flow failed (visible texts and
# testIDs from `maestro hierarchy`) straight into the GitHub Actions log: the
# screenshots are in the artifact, but the log is quicker to read.
#
# MAESTRO_AFTER_FLOW: a command to run while the screen is still as a passed flow left it; the flow fails when it does.
#
#   scripts/run-maestro.sh <flows folder> <debug output folder> [maestro --device args...]
set -uo pipefail
mkdir -p "${2:-.}"

flows_dir="$1"; debug_dir="$2"; shift 2
failed=()
# Android-only helpers run only when an Android device is connected. GitHub's
# macOS runner has adb installed but no Android device, and adb commands then
# wait for one forever (this hung the iPhone run after its first flow).
android=0
if command -v adb >/dev/null 2>&1 && [ "$(adb get-state 2>/dev/null)" = "device" ]; then android=1; fi
# Never wait without a limit (macOS has no `timeout`: perl's alarm does the same there).
limit() {
  if command -v timeout >/dev/null 2>&1; then timeout "$@"
  elif command -v perl >/dev/null 2>&1; then perl -e 'alarm shift; exec @ARGV or exit 127' "$@"
  else shift; "$@"; fi
}
# The longest one flow may take (seconds): a stuck flow must not use up the time of the others.
flow_limit="${MAESTRO_FLOW_LIMIT:-600}"
# After a drop-out, wait until the device answers 3 checks in a row (it can flicker back offline right after the first);
# at most about 2 minutes. MAESTRO_SETTLE_SLEEP (seconds between checks) is 0 in the tests.
wait_for_steady_device() {
  local pause="${MAESTRO_SETTLE_SLEEP:-2}"
  if [ "$android" != 1 ]; then sleep "$((pause * 7))"; return 0; fi
  limit 20 adb reconnect offline >/dev/null 2>&1 || true
  limit 120 adb wait-for-device 2>/dev/null || true
  local steady=0
  for _ in $(seq 1 60); do
    if [ "$(limit 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]; then steady=$((steady + 1)); else steady=0; fi
    [ "$steady" -ge 3 ] && return 0
    sleep "$pause"
  done
}
for flow in "$flows_dir"/*.yaml; do
  name="$(basename "$flow" .yaml)"
  echo "::group::Maestro flow $name"
  # Close stuck system pop-ups (e.g. "Pixel Launcher isn't responding") that would cover the app.
  close_system_dialogs() {
    [ "$android" = 1 ] || return 0
    limit 20 adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
    # A frozen launcher keeps its "isn't responding" dialog up: restart it.
    if [ "${1:-}" = "hard" ]; then limit 20 adb shell am force-stop com.google.android.apps.nexuslauncher >/dev/null 2>&1 || true; sleep 3; fi
  }
  close_system_dialogs
  # Each attempt starts with an empty debug folder, so an earlier drop-out's log can't make a later app failure look
  # like another drop-out.
  run_flow() { rm -rf "${debug_dir:?}/$name"; limit "$flow_limit" maestro "$@" test "$flow" --format junit --output "$debug_dir/$name.xml" --debug-output "$debug_dir/$name" 2>&1 | tee "$debug_dir/$name.out"; }
  ok=0
  run_flow "$@" && ok=1
  # The emulator sometimes drops offline ("device offline", "Device server died"), sometimes twice in a row: that is
  # not the app failing. Wait until it answers steadily and retry the flow, at most twice. App failures are never retried.
  retries=0
  while [ "$ok" = 0 ] && [ "$retries" -lt "${MAESTRO_INFRA_RETRIES:-2}" ]; do
    infra=0
    # Maestro's console says only "[Failed]"; the reason is in maestro.log inside its debug output folder.
    grep -rqE "device offline|DeviceServerDiedException|device .* not found" "$debug_dir/$name.out" "$debug_dir/$name" 2>/dev/null && infra=1
    # Only the system's own apps freezing counts; Money Planner crashing is a real failure.
    limit 90 maestro "$@" hierarchy 2>/dev/null | grep -qE "(Pixel Launcher|System UI|Launcher3|Google Play services) isn.t responding" && infra=1
    [ "$infra" = 1 ] || break
    retries=$((retries + 1))
    close_system_dialogs hard
    echo "::warning::The emulator dropped out or showed a system pop-up during $name; waiting for it and retrying ($retries of ${MAESTRO_INFRA_RETRIES:-2})."
    # The evidence, and where it stopped: drop-outs that always come at the same step would point at the app.
    grep -rhoE "[^ ]*(device offline|DeviceServerDiedException|device .* not found).*" "$debug_dir/$name.out" "$debug_dir/$name" 2>/dev/null | sort -u | head -3 | cut -c1-300 || true
    find "$debug_dir/$name" -name 'maestro.log' -exec grep -hE 'Tapping on' {} + 2>/dev/null | tail -1 | grep -oE '^[0-9:.]+|(accessibilityText|resource-id)=[^,]+' | tr '\n' ' ' || true
    if [ "$android" = 1 ]; then limit 30 adb logcat -d -b crash 2>/dev/null | grep -F "com.shefoo" | tail -5 || true; fi
    wait_for_steady_device
    run_flow "$@" && ok=1
  done
  if [ "$ok" = 1 ] && [ -n "${MAESTRO_AFTER_FLOW:-}" ]; then limit 240 bash -c "$MAESTRO_AFTER_FLOW" || ok=0; fi
  if [ "$ok" = 1 ]; then
    echo "::endgroup::"
  else
    echo "::endgroup::"
    failed+=("$name")
    # No result line at all: it was stopped at the time limit.
    grep -qE '\[(Passed|Failed)\]' "$debug_dir/$name.out" 2>/dev/null || echo "::error::Maestro flow $name gave no result within $flow_limit seconds: it was stuck."
    echo "::error::Maestro flow $name failed. On screen at the time:"
    limit 90 maestro "$@" hierarchy 2>/dev/null \
      | grep -oE '"(text|accessibilityText|resource-id|identifier|hintText)" *: *"[^"]+"' \
      | sed -E 's/"([^"]+)" *: *"([^"]+)"/  \1: \2/' | awk '!seen[$0]++' | head -80 || true
    # Maestro's own reason (a missing element, a bad step) from its debug log.
    echo "Maestro log for $name:"
    find "$debug_dir/$name" -name 'maestro.log' -exec grep -hiE 'exception|error|failed|not found|timeout' {} + 2>/dev/null | tail -15 || true
    # Where the last taps landed: a tap can hit something that covers the element.
    echo "Last taps in $name:"
    find "$debug_dir/$name" -name 'maestro.log' -exec grep -hE 'Tapping (on|at)' {} + 2>/dev/null | tail -4 | cut -c1-1500 || true
    # A small picture of the screen as text (the artifact can't be opened everywhere): base64 -d turns it back.
    if [ "$android" != 1 ] && command -v xcrun >/dev/null 2>&1 && command -v sips >/dev/null 2>&1; then
      if limit 60 xcrun simctl io booted screenshot "$debug_dir/$name-end.png" >/dev/null 2>&1 \
        && limit 60 sips -Z 900 -s format jpeg -s formatOptions 35 "$debug_dir/$name-end.png" --out "$debug_dir/$name-end.jpg" >/dev/null 2>&1; then
        echo "PICTURE $name $(base64 < "$debug_dir/$name-end.jpg" | tr -d '\n')"
      fi
    fi
    # On Android, a crash of the app shows up in logcat.
    if [ "$android" = 1 ]; then
      echo "App crashes and JavaScript errors (logcat):"
      { limit 30 adb logcat -d -b crash; limit 30 adb logcat -d -s ReactNativeJS:E ReactNative:E AndroidRuntime:E; } 2>/dev/null | tail -40 || true
    fi
  fi
  [ "$android" = 1 ] && { limit 20 adb logcat -c 2>/dev/null || true; }
done
if [ "${#failed[@]}" -gt 0 ]; then
  echo "::error::Failed flows: ${failed[*]}"
  exit 1
fi
echo "All Maestro flows passed."
