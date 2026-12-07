#!/usr/bin/env python3
"""Serves this folder and holds the visitors' next prompt. Standard library only.

The iPad (#choose) posts a prompt id to /next-prompt; the studio window asks
for it every few seconds. Run from this folder: python3 server.py
"""

import http.server
import json
import re
import socket

PORT = 8080

# The newest choice; the number lets the studio tell a new choice from an old one.
choice = {"number": 0, "promptId": None}


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/next-prompt":
            self.send_json(choice)
        else:
            super().do_GET()

    def do_POST(self):
        if self.path != "/next-prompt":
            self.send_error(404)
            return
        length = min(int(self.headers.get("Content-Length", 0)), 1000)
        try:
            prompt_id = json.loads(self.rfile.read(length))["promptId"]
        except (ValueError, KeyError, TypeError):
            self.send_error(400)
            return
        # Only the shape of an id; the studio checks it against the prompt pool.
        if not isinstance(prompt_id, str) or not re.fullmatch(r"[a-z-]{1,40}", prompt_id):
            self.send_error(400)
            return
        choice["number"] += 1
        choice["promptId"] = prompt_id
        self.send_json(choice)

    def log_request(self, code="-", size="-"):
        # The studio asks every 3 s; logging that would bury the choices.
        if self.command == "GET" and self.path == "/next-prompt":
            return
        super().log_request(code, size)

    def send_json(self, data):
        body = json.dumps(data).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    host = socket.gethostname()
    print(f"VORKURS: http://localhost:{PORT}")
    print(f"iPad:    http://{host}:{PORT}/#choose (same network)")
    http.server.ThreadingHTTPServer(("", PORT), Handler).serve_forever()
