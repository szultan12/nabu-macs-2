"""Offline contract tests. HA API doubles, NOT a running Home Assistant instance."""
import asyncio
import importlib
import sys
import types
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import AsyncMock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def module(name, **values):
    result = types.ModuleType(name)
    result.__dict__.update(values)
    sys.modules[name] = result
    return result


for name in ['homeassistant', 'homeassistant.helpers', 'homeassistant.components', 'homeassistant.util']:
    module(name)


class ConfigFlow:
    def __init_subclass__(cls, **kwargs):
        pass

    async def async_set_unique_id(self, value):
        self.unique_id = value

    def _abort_if_unique_id_configured(self):
        if getattr(self, 'configured', False):
            raise ValueError('already_configured')

    def _async_current_entries(self):
        return getattr(self, 'entries', [])

    def async_create_entry(self, **values):
        return {'type': 'create_entry', **values}

    def async_abort(self, **values):
        return {'type': 'abort', **values}


class Entity:
    async def async_added_to_hass(self):
        pass

    def async_write_ha_state(self):
        pass


class RestoreEntity:
    async def async_get_last_state(self):
        return None


module('homeassistant.config_entries', ConfigEntry=object, ConfigFlow=ConfigFlow)
module('homeassistant.data_entry_flow', FlowResult=dict)
module('homeassistant.core', HomeAssistant=object, ServiceCall=object)
module('homeassistant.helpers.entity_registry', async_get=lambda hass: hass.registry)
module('homeassistant.helpers.device_registry', DeviceInfo=dict)
module('homeassistant.helpers.entity_platform', AddEntitiesCallback=object)
module('homeassistant.helpers.entity', EntityCategory=types.SimpleNamespace(CONFIG='config'))
module('homeassistant.helpers.restore_state', RestoreEntity=RestoreEntity)
module('homeassistant.components.select', SelectEntity=type('SelectEntity', (Entity,), {}))
module('homeassistant.components.number', NumberEntity=type('NumberEntity', (Entity,), {}), NumberMode=types.SimpleNamespace(SLIDER='slider'))
module('homeassistant.components.switch', SwitchEntity=type('SwitchEntity', (Entity,), {}))
module('homeassistant.components.http', StaticPathConfig=lambda *args, **kwargs: (args, kwargs))
module('homeassistant.helpers.config_validation', config_entry_only_config_schema=lambda d: d, boolean=bool, string=str)
module('homeassistant.util.dt', utcnow=lambda: datetime.now(timezone.utc))
# Schema calls are recorded, not a substitute for voluptuous/HA validation tests.
module('voluptuous', Schema=lambda x: x, Required=lambda x: x, In=lambda x: x, Coerce=lambda x: x, Invalid=ValueError)

nabu = importlib.import_module('custom_components.nabu_macs')


class Resources:
    def __init__(self):
        self.items = [{'id': 'original', 'url': '/macs/macs.js?v=1.0.9', 'res_type': 'module'}]

    def async_items(self):
        return self.items

    async def async_create_item(self, data):
        self.items.append({'id': 'nabu', **data})

    async def async_update_item(self, identity, data):
        next(item for item in self.items if item['id'] == identity).update(data)

    async def async_delete_item(self, identity):
        self.items = [item for item in self.items if item['id'] != identity]


class Services:
    def __init__(self):
        self.handlers = {('macs', 'set_mood'): object()}
        self.async_call = AsyncMock()

    def has_service(self, domain, name):
        return (domain, name) in self.handlers

    def async_register(self, domain, name, handler, **kwargs):
        self.handlers[domain, name] = handler

    def async_remove(self, domain, name):
        self.handlers.pop((domain, name), None)


def fake_hass():
    resources = Resources()
    async def executor(fn):
        return fn()
    return types.SimpleNamespace(
        data={'lovelace': types.SimpleNamespace(resources=resources)},
        services=Services(), registry=types.SimpleNamespace(entities={}),
        http=types.SimpleNamespace(async_register_static_paths=AsyncMock()),
        config_entries=types.SimpleNamespace(async_forward_entry_setups=AsyncMock(), async_unload_platforms=AsyncMock(return_value=True)),
        async_add_executor_job=executor,
        bus=types.SimpleNamespace(async_fire=lambda *args: None),
    )


class IntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_all_modules_import_and_entity_ids_are_unique(self):
        entities = importlib.import_module('custom_components.nabu_macs.entities')
        for name in ['config_flow', 'const', 'select', 'switch']:
            importlib.import_module('custom_components.nabu_macs.' + name)
        classes = [value for value in vars(entities).values() if isinstance(value, type) and getattr(value, '_attr_unique_id', None)]
        ids = [cls._attr_unique_id for cls in classes]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(ids), 2)
        self.assertTrue(all(identity.startswith('nabu_macs_') for identity in ids))

    async def test_resources_reload_and_remove_leave_original_untouched(self):
        hass = fake_hass()
        entry = types.SimpleNamespace(entry_id='nabu', options={})
        original = hass.services.handlers['macs', 'set_mood']
        await nabu.async_setup_entry(hass, entry)
        resources = hass.data['lovelace'].resources
        self.assertEqual(len(resources.items), 2)
        self.assertEqual(resources.items[0]['url'], '/macs/macs.js?v=1.0.9')
        self.assertTrue(resources.items[1]['url'].startswith('/nabu_macs/'))
        self.assertEqual(hass.http.async_register_static_paths.await_count, 1)
        self.assertIn(('nabu_macs', 'set_animations_enabled'), hass.services.handlers)
        await nabu.async_unload_entry(hass, entry)
        self.assertEqual(list(hass.services.handlers), [('macs', 'set_mood')])
        self.assertEqual(len(resources.items), 2)
        await nabu.async_setup_entry(hass, entry)
        self.assertEqual(hass.http.async_register_static_paths.await_count, 1)
        self.assertEqual(len(resources.items), 2)
        await nabu.async_unload_entry(hass, entry)
        await nabu.async_remove_entry(hass, entry)
        self.assertEqual(len(resources.items), 1)
        self.assertIs(hass.services.handlers['macs', 'set_mood'], original)

    async def test_failed_unload_keeps_services_and_loaded_entry(self):
        hass = fake_hass(); entry = types.SimpleNamespace(entry_id='nabu')
        await nabu.async_setup_entry(hass, entry)
        hass.config_entries.async_unload_platforms.return_value = False
        self.assertFalse(await nabu.async_unload_entry(hass, entry))
        self.assertIn('nabu', hass.data['nabu_macs']['loaded_entries'])
        self.assertIn(('nabu_macs', 'set_mood'), hass.services.handlers)

    async def test_service_uses_only_owned_entry_and_accepts_renamed_entity(self):
        hass = fake_hass(); entry = types.SimpleNamespace(entry_id='nabu')
        hass.registry.entities = {
            'macs': types.SimpleNamespace(platform='macs', config_entry_id='macs', unique_id='nabu_macs_mood', entity_id='select.macs_mood'),
            'other': types.SimpleNamespace(platform='nabu_macs', config_entry_id='other', unique_id='nabu_macs_mood', entity_id='select.other'),
            'own': types.SimpleNamespace(platform='nabu_macs', config_entry_id='nabu', unique_id='nabu_macs_mood', entity_id='select.user_renamed'),
        }
        await nabu.async_setup_entry(hass, entry)
        await hass.services.handlers['nabu_macs', 'set_mood'](types.SimpleNamespace(data={'mood': 'happy'}))
        self.assertEqual(hass.services.async_call.call_args.args[2]['entity_id'], 'select.user_renamed')
        hass.registry.entities.pop('own')
        with self.assertRaises(ValueError):
            await hass.services.handlers['nabu_macs', 'set_mood'](types.SimpleNamespace(data={'mood': 'happy'}))

    async def test_duplicate_setup_rejected(self):
        hass = fake_hass()
        await nabu.async_setup_entry(hass, types.SimpleNamespace(entry_id='first'))
        with self.assertRaises(ValueError):
            await nabu.async_setup_entry(hass, types.SimpleNamespace(entry_id='second'))

    async def test_config_flow_singleton_and_no_original_migration(self):
        flow = importlib.import_module('custom_components.nabu_macs.config_flow').MacsConfigFlow()
        result = await flow.async_step_user()
        self.assertEqual(result['title'], 'Nabu MACS')
        self.assertEqual(flow.unique_id, 'nabu_macs')
        flow.entries = ['existing']
        self.assertEqual((await flow.async_step_user())['type'], 'abort')

    async def test_yaml_lovelace_mode_does_not_require_resource_collection(self):
        hass = fake_hass(); hass.data = {}
        entry = types.SimpleNamespace(entry_id='nabu')
        self.assertTrue(await nabu.async_setup_entry(hass, entry))
        await nabu.async_unload_entry(hass, entry)
        await nabu.async_remove_entry(hass, entry)


if __name__ == '__main__':
    unittest.main()
