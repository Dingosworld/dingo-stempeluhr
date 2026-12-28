"""Prüft __init__.py, websocket.py und config_flow.py mit nachgebauten HA-Modulen."""
import asyncio, os, shutil, sys, types, importlib

aus = []
def ist(name, a, b): aus.append(f"OK   {name}" if a == b else f"FAIL {name}: ist {a!r}, soll {b!r}")

def modul(name, **inhalt):
    m = types.ModuleType(name); m.__path__ = []; m.__dict__.update(inhalt); sys.modules[name] = m
    if "." in name: setattr(sys.modules[name.rpartition(".")[0]], name.rpartition(".")[2], m)
    return m

karten = set()
panels, befehle, pfade, platte = {}, {}, [], {}
class Store:
    def __init__(self, hass, version, key): self.key = key
    async def async_load(self): return platte.get(self.key)
    async def async_save(self, d): platte[self.key] = d
class ConfigFlow:
    def __init_subclass__(cls, domain=None): cls.domain = domain
    def async_create_entry(self, **k): return k
    def async_show_form(self, **k): return k
class OptionsFlow(ConfigFlow): pass
class Eintrag:
    entry_id = "e1"
    def __init__(self): self.options = {}; self.hoerer = []; self.ende = []
    def add_update_listener(self, f): self.hoerer.append(f); return lambda: self.hoerer.remove(f)
    def async_on_unload(self, f): self.ende.append(f)
async def reg_panel(hass, **k): panels[k["frontend_url_path"]] = k
def befehl(schema):
    def d(f): f.typ = list(schema.values())[0]; return f
    return d

modul("voluptuous", Required=lambda x, **k: x, Schema=lambda d: d)
modul("homeassistant"); modul("homeassistant.components"); modul("homeassistant.helpers"); modul("homeassistant.util")
modul("homeassistant.components.frontend", async_remove_panel=lambda h, p: panels.pop(p),
      add_extra_js_url=lambda h, u: karten.add(u), remove_extra_js_url=lambda h, u: karten.discard(u))
modul("homeassistant.components.panel_custom", async_register_panel=reg_panel)
modul("homeassistant.components.http", StaticPathConfig=lambda *a: a)
modul("homeassistant.components.websocket_api", ActiveConnection=object, websocket_command=befehl, async_response=lambda f: f,
      event_message=lambda i, p: {"id": i, "event": p}, async_register_command=lambda h, f: befehle.__setitem__(f.typ, f))
modul("homeassistant.config_entries", ConfigEntry=object, ConfigFlow=ConfigFlow, ConfigFlowResult=dict, OptionsFlow=OptionsFlow)
modul("homeassistant.core", HomeAssistant=object, callback=lambda f: f)
modul("homeassistant.helpers.config_validation", config_entry_only_config_schema=lambda d: None)
modul("homeassistant.helpers.storage", Store=Store)
modul("homeassistant.helpers.typing", ConfigType=dict)
from datetime import datetime, timezone
modul("homeassistant.util.dt", utcnow=lambda: datetime.now(timezone.utc))

os.makedirs("/ha", exist_ok=True)
shutil.copytree("/teil", "/ha/dingo_stempeluhr", dirs_exist_ok=True)
sys.path.insert(0, "/ha")
ds = importlib.import_module("dingo_stempeluhr")
flow = importlib.import_module("dingo_stempeluhr.config_flow")

class Http:
    async def async_register_static_paths(self, p): pfade.extend(p)
hass = types.SimpleNamespace(data={}, http=Http())
class Verbindung:
    def __init__(self, uid): self.user = types.SimpleNamespace(id=uid); self.subscriptions = {}; self.post = []
    def send_message(self, m): self.post.append(m)
    def send_result(self, i, r=None): self.post.append({"id": i, "ok": r})
    def send_error(self, i, c, t): self.post.append({"id": i, "fehler": t})

await ds.async_setup(hass, {})
v, fremd = Verbindung("ich"), Verbindung("anderer")
befehle["dingo_stempeluhr/abonnieren"](hass, v, {"id": 1})
ist("Vor dem Laden keine Daten", len(v.post), 1)
eintrag = Eintrag()
await ds.async_setup_entry(hass, eintrag)
ist("Seite registriert", panels["stempeluhr"]["module_url"], "/dingo_stempeluhr/1.6.0/panel.js")
ist("Karte wird geladen", karten, {"/dingo_stempeluhr/1.6.0/card.js"})
ist("Logo erreichbar", os.path.basename(pfade[1][1]), "icon.png")
ist("Nach dem Laden Daten", v.post[-1]["event"]["profile"], [])
ist("Version wird mitgeschickt", v.post[-1]["event"]["version"], "1.6.0")
befehle["dingo_stempeluhr/abonnieren"](hass, fremd, {"id": 1})
tu = lambda i, a, d: befehle["dingo_stempeluhr/aktion"](hass, v, {"id": i, "aktion": a, "daten": d})
profil = {"name": "Bar", "regelungen": [{"ab": "2026-01-01", "basis": "woche", "minuten": 2400, "tage": [0], "pausen_modus": "dienst", "pausen": []}], "urlaub": {"tage": 28, "jahre": {}}}
await tu(2, "profil_speichern", profil)
pid = v.post[-1]["ok"]["id"]
await tu(3, "einstempeln", {"profil": pid})
ist("Meldung kommt vor dem Ergebnis", ("event" in v.post[-2], "ok" in v.post[-1]), (True, True))
ist("Sofort gespeichert", len(platte["dingo_stempeluhr"]["dienste"]), 1)
ist("Anderer Benutzer bekommt nichts zu sehen", fremd.post[-1]["event"]["dienste"], [])
await tu(4, "einstempeln", {"profil": pid})
ist("Fehlertext kommt an", v.post[-1]["fehler"], "Du bist in diesem Job schon eingestempelt.")
await ds.async_unload_entry(hass, None)
ist("Seite und Karte entfernt", (panels, karten), ({}, set()))
await tu(5, "ausstempeln", {"profil": pid})
ist("Entladen: Fehler statt Absturz", "nicht geladen" in v.post[-1]["fehler"], True)
await ds.async_setup_entry(hass, eintrag)
ist("Nach Neustart noch da", len(v.post[-1]["event"]["dienste"]), 1)
ist("Ohne Einstellung in der Seitenleiste", panels["stempeluhr"]["sidebar_title"], "Stempeluhr")
async def neu_laden(i):
    await ds.async_unload_entry(hass, eintrag)
    while eintrag.ende: eintrag.ende.pop()()
    await ds.async_setup_entry(hass, eintrag)
hass.config_entries = types.SimpleNamespace(async_reload=neu_laden)
while len(eintrag.ende) > 1: eintrag.ende.pop(0)()
o = flow.DingoStempeluhrConfigFlow.async_get_options_flow(eintrag); o.config_entry = eintrag
ist("Einstellung: Formular", (await o.async_step_init())["data_schema"], {"seitenleiste": bool})
for an in (False, True):
    eintrag.options = (await o.async_step_init({"seitenleiste": an}))["data"]
    await eintrag.hoerer[0](hass, eintrag)
    p = panels["stempeluhr"]
    ist(f"Seitenleiste {an}: Eintrag", p["sidebar_title"], "Stempeluhr" if an else None)
    ist(f"Seitenleiste {an}: Seite, Karte und Daten da", (p["module_url"][-8:], len(karten), len(v.post[-1]["event"]["dienste"]), len(eintrag.hoerer)), ("panel.js", 1, 1, 1))
f = flow.DingoStempeluhrConfigFlow()
ist("Einrichtung", ((await f.async_step_user())["step_id"], (await f.async_step_user({}))["title"]), ("user", "Dingo Stempeluhr"))
"\n".join(aus)
