"""Einrichtung: ein Klick, alles Weitere passiert in der Stempeluhr selbst."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.core import callback

from .const import CONF_SEITENLEISTE, DOMAIN


class DingoStempeluhrConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return DingoStempeluhrOptionsFlow()

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(title="Dingo Stempeluhr", data={})
        return self.async_show_form(step_id="user")


class DingoStempeluhrOptionsFlow(OptionsFlow):
    """Einstellungen unter Geräte & Dienste, Konfigurieren."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        an = self.config_entry.options.get(CONF_SEITENLEISTE, True)
        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema({vol.Required(CONF_SEITENLEISTE, default=an): bool}),
        )
