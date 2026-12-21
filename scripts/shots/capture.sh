#!/bin/bash
# Screenshots and a tour video of the whole app, for the stores, pitch decks and docs.
#
#   scripts/shots/capture.sh                          # iPhone 18 Pro Max and iPad Pro 13"
#   scripts/shots/capture.sh --rebuild "iPhone 18 Pro"  # rebuild the app first; choose phones
#   scripts/shots/capture.sh --no-video
#
# It runs the real API on this Mac (in-memory, no keys: e2e/local_api.py), builds the app for the
# simulator, and shows each screen in scenes.txt. Everything it starts, it stops. Needs Xcode,
# ffmpeg, python3 and the immerzap-api checkout next to this project.
# Output: store-assets/<phone>/ with screenshots (all), store (the best ones), video/tour.mp4 and
# tour.gif, and contact-sheet.png.
set -u
cd "$(dirname "$0")/../.."
ROOT=$PWD
OUT="${OUT:-$ROOT/store-assets}"
API_DIR="${IMMERZAP_API_DIR:-$ROOT/../immerzap-api}"
API=http://127.0.0.1:8787
CONTROL=http://127.0.0.1:8799
WORK="$(mktemp -d)"
REBUILD=0; VIDEO=1; DEVICES=()
for a in "$@"; do
  case "$a" in --rebuild) REBUILD=1;; --no-video) VIDEO=0;; *) DEVICES+=("$a");; esac
done
[ ${#DEVICES[@]} -eq 0 ] && DEVICES=("iPhone 18 Pro Max" "iPad Pro 13-inch (M5)")

STARTED=(); BOOTED=()
cleanup() {
  for pid in "${STARTED[@]:-}"; do [ -n "$pid" ] && kill "$pid" 2>/dev/null; done
  for udid in "${BOOTED[@]:-}"; do [ -n "$udid" ] && xcrun simctl shutdown "$udid" 2>/dev/null; done
  rm -rf "$WORK"
}
trap cleanup EXIT
up() { curl -fs -m 2 "$1" >/dev/null 2>&1; }
need() { command -v "$1" >/dev/null || { echo "Missing: $1"; exit 1; }; }
need ffmpeg; need xcrun; need python3

echo "== API"
if ! up "$API/app/layout"; then
  [ -x "$API_DIR/.venv/bin/python" ] || { echo "Need $API_DIR/.venv"; exit 1; }
  IMMERZAP_API_DIR="$API_DIR" "$API_DIR/.venv/bin/python" e2e/local_api.py >"$WORK/api.log" 2>&1 & STARTED+=($!)
  for _ in $(seq 180); do up "$API/app/layout" && break; sleep 1; done
fi
up "$API/app/layout" || { echo "The API did not start"; tail -20 "$WORK/api.log"; exit 1; }
python3 scripts/shots/control.py 8799 & STARTED+=($!)
sleep 1
echo "== Metro"
if ! up http://127.0.0.1:8081/status; then
  SHOTS_API_URL=$API CI=1 npx expo start --port 8081 >"$WORK/metro.log" 2>&1 & STARTED+=($!)
  for _ in $(seq 60); do up http://127.0.0.1:8081/status && break; sleep 1; done
fi

udid_of() {
  xcrun simctl list devices available -j | python3 -I -c "
import json,sys
name=sys.argv[1]; best=None
for runtime,devs in json.load(sys.stdin)['devices'].items():
    for d in devs:
        if d['name']==name and (best is None or runtime>best[0]): best=(runtime,d['udid'])
print(best[1] if best else '')" "$1"
}
app_path() { ls -dt "$HOME"/Library/Developer/Xcode/DerivedData/Immerzap-*/Build/Products/Debug-iphonesimulator/Immerzap.app 2>/dev/null | head -1; }

first_udid=$(udid_of "${DEVICES[0]}")
[ -n "$first_udid" ] || { echo "No simulator called ${DEVICES[0]}"; exit 1; }
if [ "$REBUILD" = 1 ] || [ -z "$(app_path)" ]; then
  echo "== Building the app (a few minutes the first time)"
  state=$(xcrun simctl list devices | grep "$first_udid" | grep -c Booted)
  SHOTS_API_URL=$API CI=1 npx expo run:ios --device "$first_udid" --no-bundler >"$WORK/build.log" 2>&1 || { tail -30 "$WORK/build.log"; exit 1; }
  [ "$state" = 0 ] && BOOTED+=("$first_udid")
fi
APP=$(app_path); [ -n "$APP" ] || { echo "No built app found"; exit 1; }

show() { # path
  curl -s -X POST "$CONTROL/set" -d "{\"id\":\"$RANDOM$RANDOM\",\"path\":\"$1\"}" >/dev/null
}
fill() {
  local p="$1"
  p="${p//\{email\}/$EMAIL}"; p="${p//\{password\}/$PASSWORD}"; p="${p//\{moduleId\}/$MODULE}"
  p="${p//\{contentId\}/$CONTENT}"; p="${p//\{code\}/$CODE}"
  echo "$p"
}
scenes() { grep -v '^#' "${SCENES:-scripts/shots/scenes.txt}" | grep -v '^[[:space:]]*$'; }

for name in "${DEVICES[@]}"; do
  udid=$(udid_of "$name"); [ -n "$udid" ] || { echo "Skipping $name: no such simulator"; continue; }
  slug=$(echo "$name" | tr 'A-Z ()' 'a-z--' | tr -s '-' | sed 's/-$//')
  dir="$OUT/$slug"; rm -rf "$dir"; mkdir -p "$dir/screenshots" "$dir/store" "$dir/video"
  echo "== $name"
  # Its own account and party, so one phone does not show up in the next one's.
  python3 -I scripts/shots/prepare.py "$API" >"$WORK/ctx.json" || { echo "Preparing data failed"; exit 1; }
  field() { python3 -I -c "import json,sys;print(json.load(open('$WORK/ctx.json'))['$1'])"; }
  EMAIL=$(field email); PASSWORD=$(field password); MODULE=$(field moduleId); CONTENT=$(field contentId); CODE=$(field code)
  xcrun simctl list devices | grep "$udid" | grep -q Booted || { xcrun simctl boot "$udid"; BOOTED+=("$udid"); }
  xcrun simctl bootstatus "$udid" -b >/dev/null 2>&1
  xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularMode active --cellularBars 4 --wifiBars 3
  # A fresh phone: nobody signed in, the welcome screens not yet seen.
  xcrun simctl terminate "$udid" com.immerzap.mobile 2>/dev/null
  xcrun simctl uninstall "$udid" com.immerzap.mobile 2>/dev/null
  xcrun simctl keychain "$udid" reset 2>/dev/null
  xcrun simctl install "$udid" "$APP"
  curl -s -X POST "$CONTROL/set" -d '{"id":"","path":""}' >/dev/null
  xcrun simctl launch "$udid" com.immerzap.mobile >/dev/null
  echo "   waiting for the app to load"; sleep 40

  n=0
  while IFS='|' read -r scene path wait flags; do
    path=$(fill "$path")
    show "$path"; sleep "$wait"
    if [[ "$flags" == *s* ]]; then
      n=$((n+1)); printf -v file "%s/screenshots/%02d-%s.png" "$dir" "$n" "$scene"
      xcrun simctl io "$udid" screenshot "$file" >/dev/null 2>&1 && echo "   $(basename "$file")"
      [[ "$flags" == *p* ]] && cp "$file" "$dir/store/$(basename "$file")"
    fi
  done < <(scenes)

  if [ "$VIDEO" = 1 ]; then
    echo "   recording the tour"
    xcrun simctl io "$udid" recordVideo --codec h264 --force "$WORK/tour.mov" >/dev/null 2>&1 & rec=$!
    sleep 2
    while IFS='|' read -r scene path wait flags; do
      [[ "$flags" == *v* ]] || continue
      show "$(fill "$path")"; sleep "$((wait > 4 ? wait : 4))"
    done < <(scenes)
    kill -INT "$rec" 2>/dev/null; wait "$rec" 2>/dev/null
    ffmpeg -loglevel error -y -i "$WORK/tour.mov" -c:v libx264 -pix_fmt yuv420p -crf 20 -movflags +faststart "$dir/video/tour.mp4"
    ffmpeg -loglevel error -y -i "$dir/video/tour.mp4" -vf "fps=10,scale=360:-1:flags=lanczos" "$dir/video/tour.gif"
  fi
  # One picture of all of them, for a quick look.
  ffmpeg -loglevel error -y -pattern_type glob -i "$dir/screenshots/*.png" -vf "scale=240:-1,tile=9x5:padding=8" -frames:v 1 "$dir/contact-sheet.png"
  xcrun simctl status_bar "$udid" clear
  # Left running, it would follow the next device's screens and turn up in its watch party.
  xcrun simctl terminate "$udid" com.immerzap.mobile 2>/dev/null
done
echo "== Done: $OUT"
