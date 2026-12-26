"""Dingo Stempeluhr: Arbeitszeit, Pausen, Überstunden, Urlaub und Trinkgeld."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.frontend import add_extra_js_url, remove_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType

from .buch import Buch
from .const import DOMAIN, FRONTEND_URL, LOGO_URL, PANEL_ELEMENT, PANEL_PFAD
from .websocket import Zentrale, async_register

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

KARTE_URL = f"{FRONTEND_URL}/card.js"


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Einmalig: Websocket-Befehle und Dateien der Oberfläche bereitstellen."""
    hass.data[DOMAIN] = Zentrale(Store(hass, 1, DOMAIN))
    async_register(hass)
    await hass.http.async_register_static_paths(
        [
            StaticPathConfig(FRONTEND_URL, str(Path(__file__).parent / "frontend"), False),
            StaticPathConfig(LOGO_URL, str(Path(__file__).parent / "brand" / "icon.png"), False),
        ]
    )
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    zentrale: Zentrale = hass.data[DOMAIN]
    zentrale.buch = Buch(await zentrale.store.async_load())
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_PFAD,
        webcomponent_name=PANEL_ELEMENT,
        sidebar_title="Stempeluhr",
        sidebar_icon="mdi:clock-check-outline",
        module_url=f"{FRONTEND_URL}/panel.js",
        require_admin=False,
    )
    add_extra_js_url(hass, KARTE_URL)
    zentrale.melden()
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Seite und Karte entfernen. Die gespeicherten Zeiten bleiben absichtlich erhalten."""
    frontend.async_remove_panel(hass, PANEL_PFAD)
    remove_extra_js_url(hass, KARTE_URL)
    hass.data[DOMAIN].buch = None
    return True
