#!/usr/bin/env python3
"""Serves this folder, holds the visitors' next prompt and stores works and votes.
Standard library only.

The station's Draw (and the older #choose page) posts a prompt id to /next-prompt;
the studio asks for it every few seconds. /model passes the station's
model calls (Critic, simulated audience) on to the local Ollama. Works (human and machine) and votes
are stored as one JSON file each in data/, which stays out of git.
Run from this folder: python3 server.py
"""

import functools
import http.server
import json
import math
import re
import secrets
import socket
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

PORT = 8080
DATA_FOLDER = Path(__file__).resolve().parent / "data"
WORKS_FOLDER = DATA_FOLDER / "works"
VOTES_FOLDER = DATA_FOLDER / "votes"
# Works and votes created before this moment are pilot data; set it before opening day.
PILOT_UNTIL = "2026-12-12T00:00:00+00:00"
MAX_TITLE_WORDS = 5
MAX_SHAPES = 1000
KINDS = {"circle", "square", "triangle"}
# The station's Critic and the simulated audience: the iPad cannot reach Ollama on the Mac,
# so the server passes their calls on.
OLLAMA_URL = "http://localhost:11434/v1/chat/completions"

# The newest choice; the number lets the studio tell a new choice from an old one.
choice = {"number": 0, "promptId": None}

ID_PATTERN = re.compile(r"[0-9A-Za-z-]{1,60}")
PROMPT_PATTERN = re.compile(r"[a-z-]{1,40}")


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def new_id():
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S") + "-" + secrets.token_hex(3)


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def read_shapes(shapes):
    # Only the shape of the data; machine works may break the drawing rules on purpose.
    if not isinstance(shapes, list) or not 0 < len(shapes) <= MAX_SHAPES:
        return None
    read = []
    for shape in shapes:
        if not isinstance(shape, dict) or shape.get("kind") not in KINDS:
            return None
        fields = ["x", "y", "width", "height", "skew", "rotation"]
        if not all(is_number(shape.get(field)) for field in fields):
            return None
        if shape.get("fill") not in ("black", "white"):
            return None
        read.append({"kind": shape["kind"], **{field: shape[field] for field in fields}, "fill": shape["fill"]})
    return read


def read_work(body):
    author = body.get("author")
    title = body.get("title")
    shapes = read_shapes(body.get("shapes"))
    if author not in ("human", "machine") or shapes is None:
        return None
    if not isinstance(title, str) or not title.strip() or len(title) > 80:
        return None
    if len(title.split()) > MAX_TITLE_WORDS and author == "human":
        return None
    if not isinstance(body.get("promptId"), str) or not PROMPT_PATTERN.fullmatch(body["promptId"]):
        return None
    if body.get("language") not in ("en", "de"):
        return None
    work = {
        "author": author,
        "promptId": body["promptId"],
        "language": body["language"],
        "title": title.strip(),
        "shapes": shapes,
    }
    if author == "human":
        work["durationSeconds"] = body.get("durationSeconds") if is_number(body.get("durationSeconds")) else None
        work["editCount"] = body.get("editCount") if is_number(body.get("editCount")) else None
    else:
        run = body.get("run")
        if not isinstance(run, dict) or not isinstance(run.get("startedAt"), str):
            return None
        work["run"] = {
            "startedAt": run["startedAt"][:40],
            "attemptCount": run.get("attemptCount") if is_number(run.get("attemptCount")) else None,
            "selection": str(run.get("selection", ""))[:120],
            "finalScore": run.get("finalScore") if is_number(run.get("finalScore")) else None,
            "models": {
                name: str(model)[:80]
                for name, model in (run.get("models") or {}).items()
                if name in ("ideator", "maker", "critic")
            },
        }
    return work


def read_text(value, limit):
    return value[:limit] if isinstance(value, str) else ""


def read_critique(body):
    # The Critic's verdict on a human work, made by the studio; scores may be missing.
    def read_score(name):
        value = body.get(name)
        return value if is_number(value) and 0 <= value <= 100 else None

    if read_score("promptScore") is None:
        return None
    critique = {
        "createdAt": now(),
        **{name: read_score(name) for name in ("promptScore", "compositionScore", "feelScore")},
        **{name: read_text(body.get(name), 2000) for name in ("compositionReason", "feelReason", "feedback", "say")},
        "analysis": read_text(body.get("analysis"), 6000),
        "thoughts": read_text(body.get("thoughts"), 6000),
        "language": body.get("language") if body.get("language") in ("en", "de") else None,
        "model": read_text(body.get("model"), 80),
        # What shaped the verdict, as a run keeps it: the filled Critic prompt and the settings.
        "criticPrompt": read_text(body.get("criticPrompt"), 40000),
        "settings": body.get("settings") if isinstance(body.get("settings"), dict) else {},
    }
    return critique


def load_folder(folder):
    if not folder.exists():
        return []
    items = []
    for path in sorted(folder.glob("*.json")):
        # macOS puts "._" metadata files next to each file on non-Mac drives.
        if path.name.startswith("."):
            continue
        item = json.loads(path.read_text(encoding="utf-8"))
        item["isPilot"] = item["createdAt"] < PILOT_UNTIL
        items.append(item)
    return items


def save(folder, item):
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{item['id']}.json").write_text(json.dumps(item, ensure_ascii=False, indent=2), encoding="utf-8")


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path == "/next-prompt":
            self.send_json(choice)
        elif path == "/works":
            works = load_folder(WORKS_FOLDER)
            if query != "all":
                works = [work for work in works if not work.get("isHidden")]
            self.send_json(works)
        elif path == "/votes":
            self.send_json(load_folder(VOTES_FOLDER))
        elif path.startswith("/data/"):
            self.send_error(404)
        else:
            super().do_GET()

    def do_POST(self):
        body = self.read_body()
        if body is None:
            self.send_error(400)
            return
        if self.path == "/next-prompt":
            self.post_next_prompt(body)
        elif self.path == "/works":
            self.post_work(body)
        elif self.path == "/votes":
            self.post_vote(body)
        elif re.fullmatch(r"/works/[0-9A-Za-z-]{1,60}/hide", self.path):
            self.post_hide(self.path.split("/")[2], body)
        elif re.fullmatch(r"/works/[0-9A-Za-z-]{1,60}/critique", self.path):
            self.post_critique(self.path.split("/")[2], body)
        elif self.path == "/model":
            self.post_model(body)
        else:
            self.send_error(404)

    def read_body(self):
        # The station's Critic call carries the work as a PNG.
        length = min(int(self.headers.get("Content-Length", 0)), 2_000_000)
        try:
            body = json.loads(self.rfile.read(length))
        except ValueError:
            return None
        return body if isinstance(body, dict) else None

    def post_next_prompt(self, body):
        prompt_id = body.get("promptId")
        # Only the shape of an id; the studio checks it against the prompt pool.
        if not isinstance(prompt_id, str) or not PROMPT_PATTERN.fullmatch(prompt_id):
            self.send_error(400)
            return
        choice["number"] += 1
        choice["promptId"] = prompt_id
        self.send_json(choice)

    def post_work(self, body):
        work = read_work(body)
        if work is None:
            self.send_error(400)
            return
        if work["author"] == "machine":
            # One work per run: sending a run's final again returns the stored one.
            for known in load_folder(WORKS_FOLDER):
                if known["author"] == "machine" and known["run"]["startedAt"] == work["run"]["startedAt"]:
                    self.send_json(known)
                    return
        work = {"id": new_id(), "createdAt": now(), **work, "isHidden": False}
        save(WORKS_FOLDER, work)
        self.send_json(work)

    def post_vote(self, body):
        work_ids = body.get("workIds")
        known_ids = {work["id"] for work in load_folder(WORKS_FOLDER)}
        if (
            not isinstance(work_ids, list)
            or len(work_ids) != 2
            or not all(isinstance(work_id, str) and work_id in known_ids for work_id in work_ids)
            or body.get("creative") not in ("a", "b", "equal")
            or body.get("guess") not in ("a", "b", "unknown")
            or body.get("language") not in ("en", "de")
        ):
            self.send_error(400)
            return
        vote = {
            "id": new_id(),
            "createdAt": now(),
            "workIds": work_ids,
            "creative": body["creative"],
            "guess": body["guess"],
            "language": body["language"],
        }
        # The simulated audience answers a person's vote on the same pair, in the same order.
        if body.get("voter") == "synthetic":
            answered = next(
                (known for known in load_folder(VOTES_FOLDER) if known["id"] == body.get("answersVoteId")),
                None,
            )
            if answered is None or answered["workIds"] != work_ids:
                self.send_error(400)
                return
            vote.update(
                {
                    "voter": "synthetic",
                    "answersVoteId": answered["id"],
                    "reason": read_text(body.get("reason"), 2000),
                    "thoughts": read_text(body.get("thoughts"), 6000),
                    "model": read_text(body.get("model"), 200),
                    "audiencePrompt": read_text(body.get("audiencePrompt"), 40000),
                    "settings": body["settings"] if isinstance(body.get("settings"), dict) else {},
                }
            )
        save(VOTES_FOLDER, vote)
        self.send_json({**vote, "isPilot": vote["createdAt"] < PILOT_UNTIL})

    # shortcut: anyone on the exhibition network can hide a work; add a password
    # if the station network is ever open to the public.
    def post_hide(self, work_id, body):
        path = WORKS_FOLDER / f"{work_id}.json"
        if not ID_PATTERN.fullmatch(work_id) or not path.exists():
            self.send_error(404)
            return
        work = json.loads(path.read_text(encoding="utf-8"))
        work["isHidden"] = bool(body.get("isHidden", True))
        save(WORKS_FOLDER, work)
        self.send_json(work)

    def post_critique(self, work_id, body):
        path = WORKS_FOLDER / f"{work_id}.json"
        if not ID_PATTERN.fullmatch(work_id) or not path.exists():
            self.send_error(404)
            return
        work = json.loads(path.read_text(encoding="utf-8"))
        critique = read_critique(body)
        if work["author"] != "human" or critique is None:
            self.send_error(400)
            return
        work["critique"] = critique
        save(WORKS_FOLDER, work)
        self.send_json(work)

    # Only to the local Ollama, never to an address from the request; the answer streams through.
    def post_model(self, body):
        request = urllib.request.Request(
            OLLAMA_URL,
            data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json"},
        )
        try:
            answer = urllib.request.urlopen(request, timeout=300)
        except (urllib.error.URLError, OSError) as error:
            self.send_error(502, f"Ollama: {error}")
            return
        with answer:
            self.send_response(answer.status)
            self.send_header("Content-Type", answer.headers.get("Content-Type", "text/event-stream"))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            try:
                while chunk := answer.read1(4096):
                    self.wfile.write(chunk)
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                # The station left before the answer was done, e.g. it went home.
                self.log_message("model call left unfinished: the page closed")

    def log_request(self, code="-", size="-"):
        # The studio asks every 3 s and the stations every few; logging that would bury the rest.
        if self.command == "GET" and self.path.partition("?")[0] in ("/next-prompt", "/works", "/votes"):
            return
        super().log_request(code, size)

    def send_json(self, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    host = socket.gethostname()
    print(f"VORKURS: http://localhost:{PORT}")
    print(f"On the same network: station http://{host}:{PORT}/station.html, archive wall /archive.html")
    # By path, not the working folder: that one vanishes when the drive is mounted again.
    handler = functools.partial(Handler, directory=str(Path(__file__).resolve().parent))
    http.server.ThreadingHTTPServer(("", PORT), handler).serve_forever()
