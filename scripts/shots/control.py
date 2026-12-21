"""The screen the capture script wants the app to show. The dev build polls GET /cmd; the script POSTs /set."""
import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

state = {"id": "", "path": ""}


class Handler(BaseHTTPRequestHandler):
    def _send(self, body):
        data = json.dumps(body).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self._send(state)

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(length) or b"{}")
        state.update(id=str(body.get("id", "")), path=str(body.get("path", "")))
        self._send(state)

    def log_message(self, *args):
        pass


HTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8799), Handler).serve_forever()
