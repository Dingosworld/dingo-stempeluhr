"""Verbindung zwischen Oberfläche und Stempelbuch."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from copy import deepcopy
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .buch import Buch, StempelFehler
from .const import DOMAIN, VERSION


class Zentrale:
    """Hält das Stempelbuch und informiert alle offenen Oberflächen."""

    def __init__(self, store: Store) -> None:
        self.store = store
        self.buch: Buch | None = None
        self.sperre = asyncio.Lock()
        self._zuhoerer: set[Callable[[], None]] = set()

    @callback
    def anmelden(self, cb: Callable[[], None]) -> Callable[[], None]:
        self._zuhoerer.add(cb)
        return lambda: self._zuhoerer.discard(cb)

    @callback
    def melden(self) -> None:
        for cb in list(self._zuhoerer):
            cb()

    async def ausfuehren(self, benutzer: str, aktion: str, daten: dict[str, Any]) -> Any:
        """Ändern und sofort speichern. Erst danach gilt die Änderung."""
        async with self.sperre:
            if self.buch is None:
                raise StempelFehler("Die Stempeluhr ist gerade nicht geladen.")
            neu = Buch(deepcopy(self.buch.daten))
            ergebnis = neu.ausfuehren(benutzer, aktion, daten, dt_util.utcnow().timestamp())
            await self.store.async_save(neu.daten)
            self.buch = neu
        self.melden()
        return ergebnis


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/abonnieren"})
@callback
def ws_abonnieren(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Daten dieses Benutzers liefern, sofort und nach jeder Änderung."""
    zentrale: Zentrale = hass.data[DOMAIN]
    benutzer = connection.user.id

    @callback
    def senden() -> None:
        if zentrale.buch is not None:
            connection.send_message(
                websocket_api.event_message(
                    msg["id"], {**zentrale.buch.sicht(benutzer), "version": VERSION}
                )
            )

    connection.subscriptions[msg["id"]] = zentrale.anmelden(senden)
    connection.send_result(msg["id"])
    senden()


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/aktion",
        vol.Required("aktion"): str,
        vol.Required("daten"): dict,
    }
)
@websocket_api.async_response
async def ws_aktion(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Stempeln, eintragen, ändern, löschen."""
    try:
        ergebnis = await hass.data[DOMAIN].ausfuehren(
            connection.user.id, msg["aktion"], msg["daten"]
        )
    except StempelFehler as fehler:
        connection.send_error(msg["id"], "ungueltig", str(fehler))
        return
    connection.send_result(msg["id"], ergebnis)


@callback
def async_register(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_abonnieren)
    websocket_api.async_register_command(hass, ws_aktion)
