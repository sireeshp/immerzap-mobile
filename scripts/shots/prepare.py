"""Puts what the screenshots need on the local API: a verified adult, switched-on features, a video and a watch party.
Prints JSON the capture script reads. Usage: prepare.py http://127.0.0.1:8787"""
import json
import sys
import time
import urllib.request

BASE = sys.argv[1].rstrip("/")
FEATURES = ["casino", "betting", "paid_games", "nft", "auctions", "fantasy", "social", "shop", "game_shows",
            "game_builder", "match_host", "watch_rooms", "games_of_chance", "passes", "ai_studio"]


def call(path, body=None, token=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read()
        return json.loads(raw) if raw else {}


for feature in FEATURES:
    call("/__test/flag", {"feature": feature})

stamp = str(int(time.time()))
email, password = f"alex.{stamp}@example.com", "Correct-horse-battery-9"
account = call("/auth/signup", {"displayName": "Alex Morgan", "email": email, "password": password, "dob": "1990-01-01"})
user_id = (account.get("user") or {}).get("userId")
call("/__test/update", {"table": "User", "filter": {"user_id": user_id}, "changes": {"age_verified": True}})

home = call("/containers/container_home")
# Studio: credits to spend, and a Library with something in it.
call("/__test/put", {"table": "WalletBalance", "row": {"id": user_id, "user_id": user_id, "ai_credits": 300}})
poster = next((u for m in home["modules"] for i in m["items"] for k, u in (i.get("info") or {}).items()
               if isinstance(u, str) and u.startswith("https://") and u.split("?")[0].endswith((".jpg", ".png", ".webp"))), None)
for n, (feature, inputs, status) in enumerate([("F01", {"prompt": "A match day poster, floodlit stadium"}, "completed"),
                                              ("F27", {"characters": "The keeper who scored in stoppage time"}, "queued")]):
    call("/__test/put", {"table": "AiJob", "row": {
        "id": f"job_{stamp}_{n}", "user_id": user_id, "feature_id": feature, "status": status, "inputs_json": inputs,
        "result_url": poster if status == "completed" else None, "credits_reserved": 20, "created_at": f"2026-01-0{n + 1}T10:00:00Z",
        "updated_at": "2026-01-09T10:00:00Z"}})
picked = flat = None
for module in home["modules"]:
    for item in module["items"]:
        info = item.get("info") or {}
        if not item.get("contentId") or not info.get("primaryUrl"):
            continue
        found = {"moduleId": module["moduleId"], "contentId": item["contentId"]}
        picked = picked or found
        # A flat video for the party: a 360 one asks for the phone's motion sensors.
        if info.get("projection") == "flat" and not info.get("isLive"):
            flat = flat or found
party = call("/watch", {**(flat or picked), "title": "Match night", "name": "Alex"})
print(json.dumps({"email": email, "password": password, **picked, "code": party.get("code")}))
