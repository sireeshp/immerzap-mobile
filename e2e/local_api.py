"""
The real immerzap-api on an in-memory database, for end-to-end tests.

    python e2e/local_api.py            # http://127.0.0.1:8787

It never reads the API's .env files and has no database, Stripe or store keys.
The /__test routes exist only here, to put data in place that only an admin or
a payment provider would normally create.
"""
import copy
import json
import os
import sys
import threading
from contextlib import nullcontext

API = os.environ.get("IMMERZAP_API_DIR") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "immerzap-api")
PORT = int(os.environ.get("E2E_PORT", "8787"))

# Before the API is imported: nothing from its .env files or the shell may reach it.
os.environ["ENV_FILE"] = os.devnull
for name in list(os.environ):
    if name.split("_")[0] in ("STRIPE", "AZURE", "REDIS", "POSTGRES", "APPLE", "GOOGLE", "SENDGRID", "TWILIO", "SMTP"):
        os.environ.pop(name)
os.environ.update({
    "JWT_SECRET": "e2e-only-secret-not-used-anywhere-else-0123456789",
    "POSTGRES_CONNECTION_STRING": "postgresql://e2e:e2e@127.0.0.1:1/e2e?connect_timeout=1",
    "AZURE_CONNECTION_STRING": "UseDevelopmentStorage=true",
    "CLUSTER_MODE": "local", "REDIS_URL": "", "FAL_API_KEY": "x", "ATLAS_CLOUD_PAY": "x",
    "BETTING_MODE": "simulation", "CASINO_MODE": "simulation",
})
sys.path.insert(0, os.path.abspath(API))


class MemCache:
    def __init__(self):
        self.rows = {}

    def get(self, key, *a, **k):
        return self.rows.get(key)

    def set(self, key, value, *a, **k):
        self.rows[key] = value

    def delete(self, key, *a, **k):
        self.rows.pop(key, None)


class MemDb:
    def __init__(self):
        self.tables, self.lock, self.cache = {}, threading.RLock(), MemCache()

    def _rows(self, table):
        return self.tables.setdefault(table, {})

    def _match(self, row, filters):
        if isinstance(filters, str):  # a bare id, as the real database also accepts
            return row.get("id") == filters
        return all(row.get(k) == v for k, v in (filters or {}).items())

    def create(self, table, row, *a, **k):
        with self.lock:
            row = json.loads(json.dumps(row, default=str))
            self._rows(table)[row.get("id") or str(len(self._rows(table)))] = row
            return copy.deepcopy(row)

    def upsert(self, table, row, *a, **k):
        with self.lock:
            old = self._rows(table).get(row.get("id"), {})
            return self.create(table, {**old, **row})

    def read(self, table, filters=None, limit=1000, *a, **k):
        with self.lock:
            found = [copy.deepcopy(r) for _, r in sorted(self._rows(table).items()) if self._match(r, filters)]
            return found[:limit]

    def read_one(self, table, filters=None, *a, **k):
        rows = self.read(table, filters, 1)
        return rows[0] if rows else None

    def get(self, table, key, *a, **k):
        with self.lock:
            return copy.deepcopy(self._rows(table).get(key))

    def update(self, table, filters, changes, *a, **k):
        with self.lock:
            rows = [r for r in self._rows(table).values() if self._match(r, filters)]
            for row in rows:
                row.update(json.loads(json.dumps(changes, default=str)))
            return len(rows)

    def delete(self, table, filters, *a, **k):
        with self.lock:
            keys = [key for key, r in self._rows(table).items() if self._match(r, filters)]
            for key in keys:
                del self._rows(table)[key]
            return len(keys)

    def distributed_lock(self, *a, **k):
        return nullcontext()

    def upload_blob(self, data, key, *a, **k):
        return f"http://127.0.0.1:{PORT}/__test/blob/{key}"

    def send_queue(self, *a, **k):
        return None

    def receive_queue(self, *a, **k):
        return []

    def delete_queue(self, *a, **k):
        return None


from src.services import db_service  # noqa: E402

mem = MemDb()
db_service.DbFactory._instance = mem

import uvicorn  # noqa: E402
from src.main import app  # noqa: E402
from src.services.auth_service import auth_service  # noqa: E402

# There is no photo storage here; hand out local addresses instead of signing Azure ones.
from src.services import kyc_service  # noqa: E402

kyc_service.issue_upload_targets = lambda user_id, session_id, region="": {
    slot: f"http://127.0.0.1:{PORT}/__test/blob/{session_id}/{slot}" for slot in kyc_service._UPLOAD_SLOTS}

# One-time codes go to email or SMS; here they are kept for the test to read.
codes = {}
auth_service._dispatch_delivery = lambda target, purpose, payload: codes.__setitem__(target, payload.get("code"))


@app.get("/__test/code")
def code(target: str):
    return {"code": codes.get(target)}


@app.post("/__test/put")
def put(body: dict):
    return mem.upsert(body["table"], body["row"])


@app.post("/__test/update")
def update(body: dict):
    return {"updated": mem.update(body["table"], body["filter"], body["changes"])}


@app.post("/__test/read")
def read(body: dict):
    return {"items": mem.read(body["table"], body.get("filter"))}


@app.post("/__test/flag")
def flag(body: dict):
    """As an admin would: switch a feature on or off, for every store unless rules say otherwise."""
    from src.services import feature_flags
    return feature_flags.save(body["feature"], body.get("enabled", True), body.get("rules") or [])


if __name__ == "__main__":
    # Held open longer than the default 5 s: iOS reuses idle connections and reports a closed one as lost.
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level=os.environ.get("E2E_LOG", "warning"), timeout_keep_alive=75)
