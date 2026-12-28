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
from .const import (
    CONF_SEITENLEISTE,
    DOMAIN,
    FRONTEND_URL,
    LOGO_URL,
    PANEL_ELEMENT,
    PANEL_PFAD,
)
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
    # Ohne Titel zeigt Home Assistant keinen Eintrag. Die Seite selbst bleibt da,
    # damit "Öffnen" auf der Karte weiter funktioniert.
    sichtbar = entry.options.get(CONF_SEITENLEISTE, True)
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_PFAD,
        webcomponent_name=PANEL_ELEMENT,
        sidebar_title="Stempeluhr" if sichtbar else None,
        sidebar_icon="mdi:clock-check-outline" if sichtbar else None,
        module_url=f"{FRONTEND_URL}/panel.js",
        require_admin=False,
    )
    add_extra_js_url(hass, KARTE_URL)
    entry.async_on_unload(entry.add_update_listener(_async_neu_laden))
    zentrale.melden()
    return True


async def _async_neu_laden(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Geänderte Einstellung sofort übernehmen, ohne Neustart."""
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Seite und Karte entfernen. Die gespeicherten Zeiten bleiben absichtlich erhalten."""
    frontend.async_remove_panel(hass, PANEL_PFAD)
    remove_extra_js_url(hass, KARTE_URL)
    hass.data[DOMAIN].buch = None
    return True
