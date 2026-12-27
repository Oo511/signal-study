"""Local course reader. No remote storage or third-party page assets."""

import argparse
import asyncio
import base64
import io
import ipaddress
import json
import os
import re
import secrets
import sqlite3
import subprocess
import sys
import time
import webbrowser
from pathlib import Path

import psutil
from aiohttp import web
from PIL import Image, ImageDraw
from reportlab.graphics.barcode.qrencoder import QRCode, QRErrorCorrectLevel

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
LOCAL = "127.0.0.1"
DOCS = ROOT / "docs"
html = (DOCS / "index.html").read_text("utf8")
course = (DOCS / "course.js").read_text("utf8").split("=", 1)[1].strip()
lessons, exams, _, _, topics = json.JSONDecoder().raw_decode(course)[0]
question_ids = {f"Q{i}_{j}" for i, d in enumerate(lessons) for j in range(len(d["q"]))}
exam_ids = {
    k + str(j): (3 if j < 6 else 2 if j < 12 else 13 if j < 16 else 9)
    for k in "AB"
    for j in range(18)
}
stars = (
    question_ids
    | set(exam_ids)
    | {"ex" + str(i) for i in range(len(lessons))}
    | {"topic" + str(i) for i in range(len(topics))}
)
ASSETS = {
    name: DOCS / name
    for name in [
        "icon.png",
        "manifest.webmanifest",
        "vendor/katex.min.js",
        "vendor/katex.min.css",
        "study.js",
        "style.css",
        "course.js",
    ]
}


def page_source(is_pc):
    config = "<script>const isComputer=" + json.dumps(is_pc) + ";</script>"
    return html.replace(
        '<script src="./standalone.js"></script>',
        config + '<script src="./sync.js"></script>',
    )


def qr_image(url):
    qr = QRCode(None, QRErrorCorrectLevel.M)
    qr.addData(url)
    qr.make()
    width = (len(qr.modules) + 8) * 9
    img = Image.new("RGB", (width, width), "white")
    draw = ImageDraw.Draw(img)
    for y, row in enumerate(qr.modules, 4):
        for x, value in enumerate(row, 4):
            if value:
                draw.rectangle((x * 9, y * 9, x * 9 + 8, y * 9 + 8), "#092738")
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def interfaces():
    candidates = []
    for name, addrs in psutil.net_if_addrs().items():
        if re.search(
            "vpn|meta|vEthernet|vmware|virtualbox|loopback|tailscale|zerotier|utun|docker",
            name,
            re.IGNORECASE,
        ):
            continue
        for a in addrs:
            if a.family != 2 or not a.netmask:
                continue
            ip = ipaddress.ip_interface(a.address + "/" + a.netmask)
            if not any(
                ip.ip in ipaddress.ip_network(net)
                for net in (
                    "10.0.0.0/8",
                    "172.16.0.0/12",
                    "192.168.0.0/16",
                    "100.64.0.0/10",
                )
            ):
                continue
            if ip.network.prefixlen < 8:
                continue
            candidates.append({"ip": str(ip.ip), "name": name, "net": str(ip.network)})
    return sorted(
        candidates,
        key=lambda x: (
            not bool(re.search("wi-?fi|wlan|无线|热点", x["name"], re.IGNORECASE))
        ),
    )


def valid(k, v):
    if not isinstance(k, str) or not k:
        return False
    if k == "last":
        return isinstance(v, str) and re.fullmatch(
            r"(L([1-9]|[12]\d|3[01])|[AB]|practice|review|favorites|advanced|base|guide)",
            v,
        )
    if k.startswith("n") and (k[1:] in question_ids or k[1:] in exam_ids):
        return isinstance(v, str) and len(v) <= 60000
    if k.startswith("*") and k[1:] in stars:
        return isinstance(v, bool)
    if k in question_ids:
        return type(v) == int and 0 <= v <= 2
    if k in exam_ids:
        return type(v) in (int, float, str) and (
            v == ""
            or (
                re.fullmatch(r"\d{1,2}(\.\d{1,8})?", str(v))
                and 0 <= float(v) <= exam_ids[k]
            )
        )
    return False


class Store:
    def __init__(self, folder):
        folder.mkdir(exist_ok=True, parents=True)
        self.db = sqlite3.connect(str(folder / "study.sqlite"))
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS items (key TEXT PRIMARY KEY, val TEXT, rev INTEGER);
        CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, val TEXT);
        CREATE TABLE IF NOT EXISTS previous (key TEXT, val TEXT, saved INTEGER);
        """)
        self.version = self.db.execute(
            "SELECT coalesce(max(rev),0) FROM items"
        ).fetchone()[0]
        self.token = self.secret("link")
        self.uid = self.secret("notebook")

    def secret(self, key, reset=False):
        row = self.db.execute("SELECT val FROM meta WHERE key=?", (key,)).fetchone()
        if row and not reset:
            return row[0]
        v = secrets.token_urlsafe(24)
        with self.db:
            self.db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)", (key, v))
        return v

    def update(self, updates, merge=False):
        if not isinstance(updates, dict) or len(updates) > 400:
            raise web.HTTPBadRequest()
        for k, x in updates.items():
            if (
                not isinstance(x, list)
                or len(x) != 2
                or type(x[1]) != int
                or not valid(k, x[0])
            ):
                raise web.HTTPBadRequest()
        conflicts = []
        added = 0
        rev = self.version
        with self.db:
            for k, (v, base) in updates.items():
                old = self.db.execute(
                    "SELECT val,rev FROM items WHERE key=?", (k,)
                ).fetchone()
                if old:
                    value = json.loads(old[0])
                    if value == v or merge:
                        continue
                    if k[0] == "n":
                        if (
                            old[1] != base
                            and value
                            and str(v) not in value
                            and value not in str(v)
                        ):
                            v = value + "\n\n【另一端的笔记】\n" + str(v)
                            conflicts.append(k)
                        elif old[1] != base and value and str(v) in value:
                            conflicts.append(k)
                            continue
                        if len(v) > 60000:
                            raise web.HTTPBadRequest()
                        self.db.execute(
                            "INSERT INTO previous VALUES(?,?,?)",
                            (k, old[0], int(time.time())),
                        )
                rev += 1
                added += 1
                self.db.execute(
                    "INSERT OR REPLACE INTO items VALUES(?,?,?)",
                    (k, json.dumps(v, ensure_ascii=True), rev),
                )
            self.db.execute(
                "DELETE FROM previous WHERE rowid IN (SELECT rowid FROM previous ORDER BY rowid DESC LIMIT -1 OFFSET 500)"
            )
        self.version = rev
        return conflicts, added

    def data(self, after=0):
        return {
            k: [json.loads(v), r]
            for k, v, r in self.db.execute(
                "SELECT key,val,rev FROM items WHERE rev>? ORDER BY rev", (after,)
            )
        }


class Reader:
    def __init__(self, args):
        self.args = args
        self.db = Store(args.data)
        self.pc = "127.0.0.1:" + str(args.port)
        self.remote = None
        self.listener = None
        self.firewall = None
        self.pages = {pc: page_source(pc) for pc in [False, True]}
        self.last_seen = 0

    def networks(self):
        if self.args.test:
            return [{"ip": "127.0.0.2", "name": "iPad test", "net": "127.0.0.0/8"}]
        return interfaces()

    def info(self):
        d = {
            "networks": self.networks(),
            "active": self.remote,
            "seen": time.time() - self.last_seen < 14,
            "canFirewall": sys.platform == "win32" and not self.args.test,
            "firewall": bool(self.firewall and self.firewall.returncode is None),
        }
        if self.remote:
            d["url"] = "http://{}:{}/s/{}/".format(
                self.remote["ip"],
                self.args.port,
                self.db.token,
            )
            d["qr"] = qr_image(d["url"])
        return d

    async def disable(self, revoke=False):
        self.remote = None
        self.last_seen = 0
        if self.listener:
            await self.listener.stop()
            self.listener = None
        if self.firewall:
            if self.firewall.returncode is None:
                self.firewall.stdin.close()
                await self.firewall.wait()
            self.firewall = None
        if revoke:
            self.db.token = self.db.secret("link", True)

    async def admin(self, body):
        async with self.lock:
            action = body.get("action")
            if action == "enable":
                item = next(
                    (x for x in self.networks() if x["ip"] == body.get("ip")), None
                )
                if not item:
                    raise web.HTTPBadRequest()
                await self.disable()
                site = web.TCPSite(self.runner, item["ip"], self.args.port)
                try:
                    await site.start()
                except OSError:
                    raise web.HTTPConflict()
                self.listener = site
                self.remote = item
            elif action in ("disable", "reset"):
                await self.disable(action == "reset")
            elif action == "stop":
                asyncio.get_running_loop().call_later(0.4, self.exiting.set)
            elif (
                action == "firewall"
                and self.remote
                and not self.args.test
                and sys.platform == "win32"
            ):
                if self.firewall and self.firewall.returncode is None:
                    return self.info()
                cmd = [
                    "powershell.exe",
                    "-NoProfile",
                    "-NonInteractive",
                    "-Command",
                    (HERE / "session-rule.ps1").read_text("utf8"),
                ]
                env = dict(
                    os.environ,
                    STUDY_IP=self.remote["ip"],
                    STUDY_NET=self.remote["net"],
                    STUDY_PORT=str(self.args.port),
                    STUDY_EXE=sys.executable,
                )
                self.firewall = await asyncio.create_subprocess_exec(
                    *cmd,
                    env=env,
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    creationflags=subprocess.CREATE_NO_WINDOW,
                )
                line = await self.firewall.stdout.readline()
                if line.strip() != b"READY":
                    raise web.HTTPForbidden()
            elif action != "info":
                raise web.HTTPBadRequest()
            return self.info()

    async def handle(self, req):
        address = req.transport.get_extra_info("sockname")[0]
        local = address == LOCAL
        route = req.path
        if local:
            if req.host != self.pc or req.remote != LOCAL:
                raise web.HTTPNotFound()
        else:
            if (
                not self.remote
                or address != self.remote["ip"]
                or req.host != address + ":" + str(self.args.port)
                or ipaddress.ip_address(req.remote)
                not in ipaddress.ip_network(self.remote["net"])
            ):
                raise web.HTTPNotFound()
            prefix = "/s/" + self.db.token + "/"
            if not route.startswith(prefix):
                raise web.HTTPNotFound()
            route = route[len(prefix) - 1 :]
        if req.method in ("GET", "HEAD"):
            if route == "/":
                res = web.Response(text=self.pages[local], content_type="text/html")
                res.enable_compression()
                return res
            if route == "/sync.js":
                return web.FileResponse(
                    HERE / "sync.js",
                    headers={"Content-Type": "text/javascript; charset=utf-8"},
                )
            if route[1:] in ASSETS:
                path = ASSETS[route[1:]]
                kind = {
                    ".webmanifest": "application/manifest+json",
                    ".js": "text/javascript; charset=utf-8",
                    ".css": "text/css; charset=utf-8",
                    ".png": "image/png",
                }[path.suffix]
                if path.is_file() and path.resolve() == path:
                    return web.FileResponse(path, headers={"Content-Type": kind})
            if local and route == "/ready":
                return web.Response(text="SignalStudy1")
            raise web.HTTPNotFound()
        if (
            req.method != "POST"
            or req.headers.get("X-Study") != "1"
            or req.headers.get("Origin", "http://" + req.host) != "http://" + req.host
        ):
            raise web.HTTPForbidden()
        try:
            body = await req.json()
            if not isinstance(body, dict):
                raise web.HTTPBadRequest()
        except (ValueError, UnicodeError):
            raise web.HTTPBadRequest()
        if route == "/admin" and local:
            return web.json_response(await self.admin(body))
        if route != "/sync":
            raise web.HTTPNotFound()
        if not local:
            if (
                not self.remote
                or address != self.remote["ip"]
                or not req.path.startswith("/s/" + self.db.token + "/")
            ):
                raise web.HTTPNotFound()
            self.last_seen = time.time()
        after = body.get("after", 0)
        if (
            type(after) != int
            or not 0 <= after <= self.db.version
            or body.get("uid") != self.db.uid
        ):
            after = 0
        updates = body.get("updates", {})
        if updates and body.get("uid") != self.db.uid:
            raise web.HTTPConflict()
        conflicts, added = (
            self.db.update(updates, body.get("merge") is True) if updates else ([], 0)
        )
        data = self.db.data(after)
        res = web.json_response(
            {
                "items": data,
                "rev": self.db.version,
                "uid": self.db.uid,
                "conflicts": conflicts,
                "added": added,
            }
        )
        res.enable_compression()
        return res

    async def run(self):
        self.lock = asyncio.Lock()
        self.exiting = asyncio.Event()
        app = web.Application(client_max_size=12 * 1024 * 1024)

        async def headers(req, response):
            response.headers.update(
                {
                    "Cache-Control": "no-store",
                    "X-Content-Type-Options": "nosniff",
                    "Referrer-Policy": "no-referrer",
                    "X-Frame-Options": "SAMEORIGIN",
                    "Cross-Origin-Resource-Policy": "same-origin",
                }
            )
            if response.content_type == "text/html":
                response.headers["Content-Security-Policy"] = (
                    "default-src 'self'; frame-ancestors 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; base-uri 'none'; form-action 'none'"
                )

        app.on_response_prepare.append(headers)
        app.router.add_route("*", "/{path:.*}", self.handle)
        self.runner = web.AppRunner(
            app, access_log=None, shutdown_timeout=2, handle_signals=False
        )
        await self.runner.setup()
        try:
            await web.TCPSite(self.runner, LOCAL, self.args.port).start()
            print("复习软件已启动。请保持这个窗口运行。")
            print("电脑入口  http://" + self.pc + "/")
            print("需要连接 iPad 时，在电脑页面点击「连接 iPad」。")
            print("退出请在连接页面点「退出双端版」，或在此按 Ctrl+C。", flush=True)
            if not self.args.test and not self.args.no_browser:
                webbrowser.open("http://" + self.pc + "/", new=2)
            await self.exiting.wait()
        finally:
            await self.disable()
            await self.runner.cleanup()
            self.db.db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--port", type=int, default=18763)
    parser.add_argument(
        "--data",
        type=Path,
        default=Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local" / "share"))
        / "SignalStudy",
    )
    args = parser.parse_args()
    if args.test and "--data" not in sys.argv:
        parser.error("--test requires an isolated --data directory")
    if not args.test:
        import urllib.request

        try:
            client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            with client.open(
                f"http://127.0.0.1:{args.port}/ready", timeout=0.45
            ) as resp:
                if resp.read(32) == b"SignalStudy1":
                    if not args.no_browser:
                        webbrowser.open(f"http://127.0.0.1:{args.port}/", new=2)
                    sys.exit(0)
        except OSError:
            pass
    try:
        asyncio.run(Reader(args).run())
    except KeyboardInterrupt:
        pass
