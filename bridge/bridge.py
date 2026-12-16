"""Мост Tornado Deck: читает из MSFS самолёт, массу, центровку и положение. Только чтение, только 127.0.0.1.

Адреса: / (само приложение), /state (данные симулятора), /wx/... (погода AviationWeather.gov).
Планшет по USB подключается через adb reverse, брандмауэр не нужен. Ключ --fake "название" подставляет выдуманный самолёт для проверки."""
import ctypes as C, glob, json, os, re, shutil, struct, subprocess, sys, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT, HERE = 8777, Path(__file__).resolve().parent
PAGE = HERE.parent / "web/dist/index.html"
VARS = [("PLANE LATITUDE", "degrees", "lat"), ("PLANE LONGITUDE", "degrees", "lon"), ("INDICATED ALTITUDE", "feet", "alt"), ("GROUND VELOCITY", "knots", "gs"),
        ("SIM ON GROUND", "bool", "ground"), ("TOTAL WEIGHT", "kilograms", "weight"), ("CG PERCENT", "percent", "cg"), ("FUEL TOTAL QUANTITY WEIGHT", "kilograms", "fuel"), ("PLANE HEADING DEGREES TRUE", "degrees", "hdg"),
        # приборы для экрана «Полёт» (с 0.5.2)
        ("AIRSPEED INDICATED", "knots", "ias"), ("VERTICAL SPEED", "feet per minute", "vs"), ("PLANE HEADING DEGREES MAGNETIC", "degrees", "hdgm"), ("PLANE ALT ABOVE GROUND", "feet", "agl"),
        ("AMBIENT WIND DIRECTION", "degrees", "wdir"), ("AMBIENT WIND VELOCITY", "knots", "wspd"), ("AMBIENT TEMPERATURE", "celsius", "oat"), ("KOHLSMAN SETTING MB", "millibars", "qnh"),
        ("AUTOPILOT MASTER", "bool", "ap"), ("GEAR HANDLE POSITION", "bool", "gear"), ("FLAPS HANDLE INDEX", "number", "flaps")]
TEXT = [("TITLE", "title", 9, 256), ("ATC MODEL", "model", 6, 32)]              # SIMCONNECT_DATATYPE_STRING256 и STRING32
SIZE = 8 * len(VARS) + sum(t[3] for t in TEXT)
ID_OPEN, ID_QUIT, ID_DATA, ID_STATE = 2, 3, 8, 15
NOWIN = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def cstr(b): return b.split(b"\0")[0].decode("utf-8", "replace").strip()


def parse(raw):
    if len(raw) < SIZE: return None
    d = dict(zip([v[2] for v in VARS], struct.unpack_from(f"<{len(VARS)}d", raw))); off = 8 * len(VARS)
    for _, key, _, n in TEXT: d[key] = cstr(raw[off:off + n]); off += n
    for k in ("ground", "ap", "gear"): d[k] = d[k] > .5
    return d if d["title"] and d["weight"] > 100 else None                         # меню: самолёт ещё не загружен


def package_roots():
    out = []
    for var, rel in (("APPDATA", "Microsoft Flight Simulator"), ("APPDATA", "Microsoft Flight Simulator 2024"), ("LOCALAPPDATA", "Packages/Microsoft.FlightSimulator_8wekyb3d8bbwe/LocalCache"), ("LOCALAPPDATA", "Packages/Microsoft.Limitless_8wekyb3d8bbwe/LocalCache")):
        f = Path(os.environ.get(var, "")) / rel / "UserCfg.opt"
        if f.is_file():
            m = re.search(r'InstalledPackagesPath\s+"(.+?)"', f.read_text("utf-8", "replace"))
            if m: out.append(Path(m[1]))
    return out


def read_cfg(path, depth=0):
    """(обозначение типа, папки базовых самолётов). Раскраска ссылается на базовый самолёт, там же виден двигатель: FNX_320_CFM."""
    try: t = path.read_text("utf-8", "replace")
    except OSError: return "", []
    g = lambda k: (re.search(rf'^\s*{k}\s*=\s*"?([^";\r\n]*)', t, re.M | re.I) or ["", ""])[1].strip()
    code = g("icao_type_designator"); base = g("base_container").replace("\\", "/").rstrip("/").split("/")[-1]
    if not base or base.lower() == path.parent.name.lower() or depth > 2: return code, []
    bases = [base]
    for f in find_cfg(base):
        c, b = read_cfg(f, depth + 1)
        if c or b: code = code or c; bases += b; break
    return code, bases


def find_cfg(folder):
    if not re.fullmatch(r"[\w .()+\-]{1,120}", folder): return []
    hit = []
    for r in package_roots():
        for mid in ("Community/*", "Community2024/*", "Official/*/*", "Official2020/*", "Official2024/*"):
            hit += glob.glob(str(r / mid / "SimObjects/Airplanes" / glob.escape(folder) / "aircraft.cfg"))
        if hit: break
    return [Path(x) for x in hit[:4]]


_cfg = {}
def info_for(path):
    """Путь вида SimObjects\\Airplanes\\ИМЯ\\...\\aircraft.cfg -> (обозначение типа, базовые папки через пробел)."""
    if not path: return "", ""
    if path not in _cfg:
        m = re.search(r"airplanes[\\/]([^\\/]+)", path, re.I); r = [read_cfg(f) for f in find_cfg(m[1])] if m else []
        code, bases = next((x for x in r if x[0]), r[0] if r else ("", [])); _cfg[path] = code, " ".join(bases)
    return _cfg[path]


def dll_path():
    c = [os.environ.get("SIMCONNECT_DLL"), HERE / "SimConnect.dll"] + [str(r / "Community/UniversalAnnouncer/SimConnect.dll") for r in package_roots()]
    c += glob.glob(r"C:\MSFS*SDK\SimConnect SDK\lib\SimConnect.dll")
    return next((str(p) for p in c if p and Path(p).is_file()), None)


class Link:
    def __init__(self): self.h = self.dll = self.sim = None; self.path = ""

    def open(self):
        if not self.dll:
            p = dll_path()
            if not p: raise FileNotFoundError("не найден SimConnect.dll")
            d = C.WinDLL(p); u, v = C.c_uint32, C.c_void_p
            d.SimConnect_Open.argtypes = [C.POINTER(v), C.c_char_p, v, u, v, u]
            d.SimConnect_AddToDataDefinition.argtypes = [v, u, C.c_char_p, C.c_char_p, u, C.c_float, u]
            d.SimConnect_RequestDataOnSimObject.argtypes = [v] + [u] * 8
            d.SimConnect_RequestSystemState.argtypes = [v, u, C.c_char_p]
            d.SimConnect_GetNextDispatch.argtypes = [v, C.POINTER(v), C.POINTER(u)]; d.SimConnect_Close.argtypes = [v]
            for f in ("Open", "AddToDataDefinition", "RequestDataOnSimObject", "RequestSystemState", "GetNextDispatch", "Close"): getattr(d, "SimConnect_" + f).restype = C.c_int32
            self.dll = d
        h = C.c_void_p()
        if self.dll.SimConnect_Open(C.byref(h), b"Tornado Deck read only", None, 0, None, 0) < 0: raise ConnectionError("симулятор не запущен")
        self.h = h
        for n, unit, _ in VARS: self.dll.SimConnect_AddToDataDefinition(h, 1, n.encode(), unit.encode(), 4, 0.0, 0xFFFFFFFF)
        for n, _, typ, _ in TEXT: self.dll.SimConnect_AddToDataDefinition(h, 1, n.encode(), None, typ, 0.0, 0xFFFFFFFF)

    def close(self):
        if self.h: self.dll.SimConnect_Close(self.h)
        self.h = None; self.path = ""

    def read(self, wait=2.0):
        if not self.h: self.open()
        self.dll.SimConnect_RequestSystemState(self.h, 2, b"AircraftLoaded")
        if self.dll.SimConnect_RequestDataOnSimObject(self.h, 1, 1, 0, 1, 0, 0, 0, 0) < 0: raise ConnectionError("симулятор закрыт")
        end, p, n, data = time.monotonic() + wait, C.c_void_p(), C.c_uint32(), None
        while time.monotonic() < end:
            if self.dll.SimConnect_GetNextDispatch(self.h, C.byref(p), C.byref(n)) < 0:
                if data: break
                time.sleep(.02); continue
            raw = C.string_at(p, n.value); kind = struct.unpack_from("<I", raw, 8)[0]
            if kind == ID_QUIT: raise ConnectionError("симулятор закрыт")
            if kind == ID_OPEN: self.sim = cstr(raw[12:268])
            if kind == ID_STATE: self.path = cstr(raw[24:284])
            if kind == ID_DATA: data = parse(raw[40:]) or data
        return data


state = dict(sim=None, data=None, error="запускаюсь", at=0)


def watch(fake=None):
    link = Link()
    while True:
        try:
            if fake: d, link.sim = dict(lat=32.0114, lon=34.8867, alt=135, gs=0, ground=True, weight=66900, cg=27.3, fuel=8200, hdg=76, title=fake, model="", ias=0, vs=0, hdgm=72, agl=0, wdir=290, wspd=8, oat=14, qnh=1015, ap=False, gear=True, flaps=0), "проверка, не симулятор"
            else: d = link.read()
            if d:
                folder = re.search(r"airplanes[\\/](.+)[\\/]", link.path, re.I)
                icao, bases = info_for(link.path)
                d.update(icao=icao, path=f"{folder[1] if folder else ''} {bases}".strip())
            state.update(sim=link.sim, data=d, error=None if d else "полёт ещё не загружен", at=time.time(), fake=bool(fake))
        except (OSError, ConnectionError) as e:
            link.close(); state.update(sim=None, data=None, error=str(e) or type(e).__name__, at=time.time())
        time.sleep(2 if state["data"] else 10)


def usb():
    """Пока планшет на кабеле, его 127.0.0.1:8777 ведёт на этот компьютер."""
    adb = shutil.which("adb") or next(iter(glob.glob(os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\WinGet\Packages\Google.PlatformTools*\platform-tools\adb.exe"))), None)
    while adb:
        try:
            r = subprocess.run([adb, "devices"], capture_output=True, text=True, timeout=15, creationflags=NOWIN)
            for s in re.findall(r"^(\S+)\s+device\b", r.stdout, re.M): subprocess.run([adb, "-s", s, "reverse", f"tcp:{PORT}", f"tcp:{PORT}"], capture_output=True, timeout=15, creationflags=NOWIN)
        except (OSError, subprocess.SubprocessError): pass
        time.sleep(30)


IPAD_PORT, MUX = 8778, ("127.0.0.1", 27015)      # программа на iPad слушает 8778; usbmux — служба Apple Mobile Device


def _mux(sock, tag, msg):
    """Запрос к службе Apple Mobile Device (протокол plist). Имя клиента не qt4i-usbmuxd: на такое служба 19.x не отвечает."""
    import plistlib
    body = plistlib.dumps({"ClientVersionString": "tornado-deck-bridge", "ProgName": "tornado-deck", "kLibUSBMuxVersion": 3, **msg})
    sock.sendall(struct.pack("<IIII", 16 + len(body), 1, 8, tag) + body)
    head = b""
    while len(head) < 16:
        c = sock.recv(16 - len(head))
        if not c: raise ConnectionError("usbmux закрыл соединение")
        head += c
    n = struct.unpack("<IIII", head)[0] - 16; data = b""
    while len(data) < n:
        c = sock.recv(n - len(data))
        if not c: raise ConnectionError("usbmux закрыл соединение")
        data += c
    return plistlib.loads(data)


def hints():
    """Имя SimBrief и свой аэропорт для первого запуска программы на iPad: из настроек DEN E-Ink (соседний проект), если есть.
    В репозиторий не попадают: читаются с этого компьютера. Программа берёт их, только если у неё своих ещё нет."""
    try:
        s = json.loads((HERE.parents[1] / "DEN-EINK-CONTROL-CENTER/config/settings.json").read_text(encoding="utf-8"))
        return {"sb": str(s.get("simbrief_id") or ""), "home": str((s.get("airports") or [""])[0] or "")}
    except (OSError, ValueError, AttributeError):
        return {}


def ipad():
    """iPad по кабелю: передаём данные симулятора в программу Tornado Deck на iPad (раз в 2 с). Без службы Apple просто ждём."""
    import socket
    links = {}                                                       # DeviceID -> сокет
    while True:
        try:
            with socket.create_connection(MUX, timeout=5) as s:
                devs = [d for d in _mux(s, 1, {"MessageType": "ListDevices"}).get("DeviceList", []) if d.get("Properties", {}).get("ConnectionType") == "USB"]
            ids = {d["DeviceID"] for d in devs}
            for i in list(links):
                if i not in ids: links.pop(i).close()
            for i in ids - set(links):
                c = socket.create_connection(MUX, timeout=5)
                r = _mux(c, 1, {"MessageType": "Connect", "DeviceID": i, "PortNumber": socket.htons(IPAD_PORT)})
                if r.get("Number") == 0: links[i] = c
                else: c.close()                                      # программа на iPad не открыта: попробуем позже
            line = (json.dumps({**state, "cfg": hints()}, ensure_ascii=False) + "\n").encode()
            for i, c in list(links.items()):
                try: c.sendall(line)
                except OSError: links.pop(i).close()
        except (OSError, ValueError, KeyError):
            for c in links.values(): c.close()
            links.clear(); time.sleep(8)
        time.sleep(2)


class H(BaseHTTPRequestHandler):
    # Соединение закрывает клиент: когда это делал сервер, на одном компьютере обрывался каждый четвёртый локальный ответ.
    protocol_version = "HTTP/1.1"; timeout = 30

    def send(self, code, body, kind="application/json; charset=utf-8"):
        self.send_response(code); self.send_header("Content-Type", kind); self.send_header("Content-Length", str(len(body))); self.send_header("Cache-Control", "no-store"); self.send_header("X-Content-Type-Options", "nosniff"); self.end_headers(); self.wfile.write(body)

    def do_GET(self):
        if self.headers.get("Host") not in (f"127.0.0.1:{PORT}", f"localhost:{PORT}"): return self.send(403, b"{}")      # чужой сайт под видом этого адреса
        if self.path in ("/", "/index.html"): return self.send(200, PAGE.read_bytes(), "text/html; charset=utf-8")
        if self.path == "/state": return self.send(200, json.dumps(state, ensure_ascii=False).encode())
        m = re.fullmatch(r"/wx/(metar|taf|airport)\?ids=([A-Z0-9]{4}(?:,[A-Z0-9]{4}){0,5})&format=json", self.path.replace("%2C", ","))
        if not m: return self.send(404, b"{}")
        try:
            with urllib.request.urlopen(urllib.request.Request(f"https://aviationweather.gov/api/data/{m[1]}?ids={m[2]}&format=json", headers={"User-Agent": "DENFlight/0.3"}), timeout=15) as r: return self.send(200, r.read() or b"[]")
        except OSError: return self.send(503, b"{}")

    def log_message(self, *a): pass


class Server(ThreadingHTTPServer): allow_reuse_address = False; daemon_threads = True


def quiet(self, request, client):
    if not isinstance(sys.exc_info()[1], ConnectionError): ThreadingHTTPServer.handle_error(self, request, client)


Server.handle_error = quiet


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    fake = sys.argv[sys.argv.index("--fake") + 1] if "--fake" in sys.argv else None
    try: srv = Server(("127.0.0.1", PORT), H)
    except OSError: sys.exit("Мост уже запущен.")
    threading.Thread(target=watch, args=(fake,), daemon=True).start(); threading.Thread(target=usb, daemon=True).start(); threading.Thread(target=ipad, daemon=True).start()
    print(f"Мост Tornado Deck работает. На компьютере: http://127.0.0.1:{PORT}\nПланшет подключи кабелем. Закрыть мост: закрой это окно.", flush=True)
    last = None
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    while True:
        s = f"{state['sim']}: {state['data']['title']}" if state["data"] else state["error"]
        if s != last: print(time.strftime("%H:%M"), s, flush=True); last = s
        time.sleep(1)
