'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {setup} = require('./helpers/atlas_refresh.cjs');

test('catalog reads the real layer panel, observes configuration and uses native map controls', {timeout: 60000}, async () => {
  const env = await setup(8), page = env.page;
  const toolNames = {discover: 'discover_wici', inspectLayer: 'inspect_layer', setLayer: 'set_layer',
    selectOption: 'set_layer_option', runAction: 'run_layer_action'};
  const run = (method, args) => page.evaluate(([name, args]) => window.WiciAssistantTools.execute(name, args),
    [toolNames[method], method === 'setLayer' ? {layer: args.id, enabled: args.enabled} : args]);
  try {
    const all = await run('discover', {}), ids = all.layers.map(layer => layer.id);
    assert.deepEqual(all.views.map(view => view.id), ['situation', 'analysis', 'sources']);
    assert.ok(all.tools.some(tool => tool.id === 'show_place' && tool.available));
    assert.ok((await run('discover', {query:'Analiza'})).tools.some(tool => tool.id === 'search_objects'));
    const aircraft = page.locator('#aircraft-enabled');
    assert.equal(await aircraft.isChecked(), false);
    const airTools = await run('discover', {query:'samoloty'});
    assert.ok(airTools.layers.some(layer => layer.id === 'aircraft-enabled' && layer.operations.includes('list_flights')));
    assert.deepEqual(airTools.tools.map(tool => tool.id).sort(), ['compare_provinces', 'list_flights']);
    assert.match(airTools.tools.find(tool => tool.id === 'list_flights').name, /rejsy linii pasażerskich/);
    assert.equal(airTools.tools.find(tool => tool.id === 'list_flights').available, await aircraft.isEnabled());
    assert.equal(await aircraft.isChecked(), false);
    for (const id of ['s2-enabled', 's5p-enabled', 'imagery-enabled', 'radar-enabled', 'osm-enabled']) {
      assert.ok(ids.includes(id), id);
    }
    const declared = await page.locator('#layer-panel [data-wici-layer][id]').evaluateAll(nodes => nodes.map(n => n.id));
    assert.deepEqual(ids, declared);
    for (const layer of all.layers) assert.ok(layer.kind && layer.area && layer.fields && layer.operations.length, layer.id);
    assert.ok(!ids.includes('s2-quality'));
    for (const id of ['quality-enabled', 'aircraft-enabled', 'ukraine-enabled']) {
      const item = await run('inspectLayer', {id});
      assert.ok(ids.includes(id) && item.description && !item.operations.includes('set_layer'), id);
      assert.deepEqual(item.controls, []);
      await assert.rejects(page.evaluate(id => window.WiciAssistantCatalog.setLayer({id, enabled:true}), id));
    }
    const sea = await run('inspectLayer', {id:'ships-enabled'});
    assert.ok(sea.operations.includes('set_layer'));
    assert.deepEqual(sea.controls.map(field => [field.id, field.allowed_values]), [['ships-civilian', ['true']]]);
    assert.equal(sea.available, false);
    await assert.rejects(run('setLayer', {id:sea.id, enabled:true}), /demonstracji/);
    assert.deepEqual(sea.actions.map(action => action.id), ['ships-baltic']);
    const forecast = await run('inspectLayer', {id:'weather-wind'});
    assert.ok(forecast.operations.includes('compare_provinces'));
    assert.ok(forecast.datasets.find(set => set.dataset === 'forecast').metrics.some(metric => metric.unit === 'km/h'));
    assert.deepEqual((await run('inspectLayer', {id:'radar-enabled'})).datasets, []);
    assert.equal((await run('discover', {query: 'źródła IMGW'})).sources[0].name.includes('IMGW'), true);
    const radar = (await run('discover', {query: 'radar opadów'})).layers[0];
    assert.equal(radar.id, 'radar-enabled');
    await page.locator('.tab[data-view="sources"]').click();
    assert.equal((await run('setLayer', {id: radar.name, enabled: true})).enabled, true);
    assert.equal(await page.locator('.tab.active').getAttribute('data-view'), 'situation');
    await page.waitForFunction(() => !document.getElementById('radar-opacity').disabled);
    await run('selectOption', {id: radar.id, control: 'radar-opacity', value: '40'});
    assert.equal(await page.locator('#radar-opacity').inputValue(), '40');
    await assert.rejects(run('selectOption', {id: radar.id, control: 'radar-opacity', value: '42'}), /krok/);
    await run('setLayer', {id: radar.id, enabled: false});

    await page.evaluate(() => window.WiciAssistantTools.execute('show_place', {place:'Warszawa'}));
    await run('setLayer', {id: 's2-enabled', enabled: true});
    await page.waitForFunction(() => /DEMO|syntetycz/i.test(document.querySelector('#s2-status').textContent));
    const satellite = await run('inspectLayer', {id: 's2-enabled'});
    assert.match(satellite.status, /DEMO|syntetycz/i);
    assert.ok(satellite.description && satellite.controls.some(field => field.type === 'select'));
    await run('selectOption', {id:satellite.id, control:'s2-full-only', value:'false'});
    assert.equal(await page.locator('#s2-full-only').isChecked(), false);
    await run('selectOption', {id:satellite.id, control:'s2-full-only', value:'true'});
    const center = satellite.actions.find(action => action.id === 's2-center');
    assert.ok(center.available);
    await assert.rejects(run('runAction', {id: 'radar-enabled', action: center.id}), /Nie znaleziono/);
    const action = await run('runAction', {id: satellite.id, action: center.name});
    assert.ok(action.started && action.action === 's2-center');
    assert.match(await page.locator('#s2-point').textContent(), /Punkt:.*°N.*°E/);
    await run('runAction', {id: satellite.id, action: 's2-search'});
    await page.waitForFunction(() => document.getElementById('s2-before').options.length > 1, null, {timeout: 15000}).catch(async cause => {
      throw new Error(await page.locator('#s2-status').textContent(), {cause});
    });
    const refreshed = await run('inspectLayer', {id: satellite.id});
    assert.ok(refreshed.controls.find(field => field.id === 's2-before').option_count > 1);
    assert.ok(refreshed.readouts.some(item => item.id === 's2-before-status' && item.text));
    await run('setLayer', {id:'s5p-enabled', enabled:true});
    await page.waitForFunction(() => !!document.getElementById('s5p-day').min);
    const atmosphere = await run('inspectLayer', {id:'s5p-enabled'});
    const day = atmosphere.controls.find(field => field.id === 's5p-day');
    assert.equal(day.type, 'date'); assert.ok(day.min && day.max);
    const setDay = value => run('selectOption', {id: atmosphere.id, control: day.id, value});
    await assert.rejects(setDay('2026-02-29'), /istniejącą datę/);
    await assert.rejects(setDay('1900-01-01'), /poza zakresem/);
    await setDay(day.min);
    assert.equal(await page.locator('#s5p-day').inputValue(), day.min);
    await run('setLayer', {id: 'weather-wind', enabled: true});
    await run('selectOption', {id: 'weather-wind', control: 'weather-mode', value: 'Prognoza · Open-Meteo'});
    assert.equal(await page.locator('#weather-mode').inputValue(), 'forecast');
    await assert.rejects(run('selectOption', {id:'weather-wind', control:'assistant-key', value:'unused'}), /Nie znaleziono/);
    assert.ok((await run('runAction', {id:sea.id, action:'ships-baltic'})).started);
    assert.equal(await page.locator('#ships-enabled').isChecked(), false);
    const meteor = await run('inspectLayer', {id:'meteor-night-open'});
    await run('runAction', {id:meteor.id, action:meteor.actions[0].id});
    await page.waitForSelector('#meteor-night-dialog[open]');
    const scene = await run('inspectLayer', {id:meteor.id});
    assert.equal(scene.dialog, 'meteor-night-dialog');
    assert.ok(scene.controls.some(control => control.id === 'meteor-night-speed'));
    await run('runAction', {id:meteor.id, action:'meteor-night-close'});
    assert.equal(await page.locator('#meteor-night-dialog[open]').count(), 0);
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
  } finally {await env.close();}
});

test('runtime discovery picks up new registered layers and changing option lists in the document', {timeout: 45000}, async () => {
  const env = await setup(8), page = env.page;
  try {
    await page.evaluate(() => {
      const body = document.querySelector('#radar-enabled').closest('.layer-group-body');
      const scope = document.createElement('section'), label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox'; checkbox.id = 'fixture-water-map';
      Object.assign(checkbox.dataset, {wiciLayer:'Jeziora', layerKind:'stacje', layerArea:'Mazury',
        layerFields:'Temperatura wody na stacjach (°C)'});
      label.append(checkbox, ' Temperatura jezior');
      const select = document.createElement('select');
      select.id = 'fixture-lake-filter'; select.setAttribute('aria-label', 'Jezioro');
      select.add(new Option('Wszystkie jeziora', ''));
      select.addEventListener('change', () => { scope.dataset.currentLake = select.value; });
      checkbox.addEventListener('change', () => { scope.dataset.draw = String(checkbox.checked); });
      scope.append(label, select); body.append(scope);

    });
    await page.route('**/api/comparisons/datasets', route => route.fulfill({json:{datasets:[
      {dataset:'lake_temperatures', layers:['fixture-water-map'], available:true,
        metrics:[{metric:'temperature', unit:'°C', operations:['mean']}]},
    ]}}));
    const details = await page.evaluate(() => window.WiciAssistantTools.execute('inspect_layer', {id:'fixture-water-map'}));
    assert.ok(details.operations.includes('compare_provinces'));
    assert.equal(details.datasets[0].metrics[0].unit, '°C');
    const result = await page.evaluate(() => window.WiciAssistantCatalog.discover({query:'temperatura jezior'}));
    assert.equal(result.layers[0].fields, 'Temperatura wody na stacjach (°C)');
    assert.deepEqual(result.layers.map(item => item.id), ['fixture-water-map']);
    await page.evaluate(() => window.WiciAssistantCatalog.setLayer({id:'Temperatura jezior', enabled:true}));
    const select = page.locator('#fixture-lake-filter');
    assert.equal(await select.evaluate(el => el.parentElement.dataset.draw), 'true');
    await select.evaluate(el => {
      for (let i = 1; i <= 30; i++) el.add(new Option('Jezioro Testowe ' + i, 'synthetic-' + i));
    });
    const first = await page.evaluate(() => window.WiciAssistantCatalog.inspectLayer({id:'fixture-water-map', query:'Testowe'}));
    assert.equal(first.controls[0].matches, 30);
    assert.equal(first.controls[0].options.length, 24);
    assert.equal(first.controls[0].next_option_offset, 24);
    const next = await page.evaluate(offset => window.WiciAssistantCatalog.inspectLayer({
      id:'fixture-water-map', query:'Testowe', option_offset:offset,
    }), first.controls[0].next_option_offset);
    assert.equal(next.controls[0].options.length, 6);
    assert.equal(next.controls[0].next_option_offset, null);
    assert.ok(next.controls[0].options.some(option => option.value === 'synthetic-27'));
    const layer = await page.evaluate(() => window.WiciAssistantCatalog.inspectLayer({id:'fixture-water-map', query:'27'}));
    assert.deepEqual(layer.controls[0].options.map(option => option.value), ['synthetic-27']);
    await page.evaluate(() => window.WiciAssistantCatalog.selectOption({
      id:'fixture-water-map', control:'Jezioro', value:'Jezioro Testowe 27',
    }));
    assert.equal(await select.evaluate(el => el.parentElement.dataset.currentLake), 'synthetic-27');
    await page.locator('#fixture-water-map').evaluate(el => {el.disabled = true;});
    assert.equal(await page.evaluate(() => window.WiciAssistantCatalog.inspectLayer({id:'fixture-water-map'}).available), false);
    await assert.rejects(page.evaluate(() => window.WiciAssistantCatalog.setLayer({id:'fixture-water-map', enabled:false})),
      /niedostępna/);
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
  } finally {await env.close();}
});

test('adding AIS keeps the previous layers and camera and reports the first feed status', {timeout: 45000}, async () => {
  const env = await setup(8), page = env.page;
  try {
    await page.route('**/api/health', async route => {
      const response = await route.fetch();
      await route.fulfill({json:{...await response.json(), mode:'live'}});
    });
    let missingKey = false;
    await page.route('**/api/ships', route => {
      const items = [70, 35, null].map((type_code, i) => ({
        mmsi:String(100000000 + i), type_code, latitude:55, longitude:19 + i,
        position_at:new Date().toISOString(),
      }));
      return route.fulfill({json:missingKey
        ? {status:'disabled', message:'Brak klucza AISStream w konfiguracji lokalnej.', items:[]}
        : {status:'ready', stale:false, items}});
    });
    await page.reload();
    await page.waitForFunction(() => window.WiciRegion?.ready() && !document.getElementById('ships-enabled').disabled);
    const tool = (name, args) => page.evaluate(([name, args]) => window.WiciAssistantTools.execute(name, args), [name, args]);
    const toggle = enabled => tool('set_layer', {layer:'ships-enabled', enabled});
    await tool('set_layer', {layer:'radar-enabled', enabled:true});
    await page.evaluate(() => state.map.setView([50.77, 16.28], 12, {animate:false}));
    const camera = (await tool('get_map_context', {})).camera;
    const discovered = await tool('discover_wici', {query:'statków'});
    assert.ok(discovered.layers.some(layer => layer.id === 'ships-enabled' && layer.operations.includes('set_layer')));
    const filter = page.locator('#ships-civilian'), checkbox = page.locator('#ships-enabled');
    const preferences = () => page.evaluate(() => localStorage.getItem('wici.ui.checkboxes.v1'));
    const initialPreferences = await preferences();
    await assert.rejects(toggle(true), /Pełny widok AIS/);
    assert.equal(await checkbox.isChecked(), false);
    assert.equal(await filter.isChecked(), false);
    assert.equal(await preferences(), initialPreferences);

    // Repeating 'on' on a manually active view must not change its filter or its saved settings.
    await checkbox.evaluate(el => el.click());
    const manualPreferences = await preferences();
    const alreadyOn = await toggle(true);
    assert.ok(alreadyOn.enabled && !alreadyOn.civilian_only);
    assert.equal(alreadyOn.in_view_count, undefined);
    assert.equal(await preferences(), manualPreferences);
    assert.equal((await toggle(false)).enabled, false);
    assert.equal(await filter.isChecked(), false);
    const setFilter = value => tool('set_layer_option', {id:'ships-enabled', control:'ships-civilian', value});
    await setFilter('true');
    await assert.rejects(setFilter('false'), /tylko zaznaczenie/);
    const first = await toggle(true);
    assert.equal(first.enabled, true);
    assert.equal(first.source_status, 'ready');
    assert.equal(first.mapped_count, 1);
    assert.equal(first.in_view_count, 0);
    assert.equal(await page.locator('.leaflet-shipPositions-pane .ship-civilian').count(), 1);
    assert.equal(await page.locator('.leaflet-shipPositions-pane .ship-military, .leaflet-shipPositions-pane .ship-unclassified').count(), 0);
    assert.equal((await toggle(true)).mapped_count, 1);
    assert.equal(await page.locator('#ships-civilian').isChecked(), true);
    const off = await toggle(false);
    assert.equal(off.enabled, false);
    assert.equal(off.mapped_count, 0);
    assert.deepEqual((await tool('get_map_context', {})).camera, camera);
    assert.equal(await page.locator('#radar-enabled').isChecked(), true);
    assert.equal(await page.locator('#communications-enabled').isChecked(), true);
    missingKey = true;
    const unavailable = await toggle(true);
    assert.equal(unavailable.enabled, true);
    assert.equal(unavailable.source_status, 'disabled');
    assert.match(unavailable.status, /Brak klucza AISStream/);
    assert.equal(unavailable.mapped_count, 0);
    assert.deepEqual(env.errors, []);
  } finally {await env.close();}
});

test('standard WICI layer switches match manual clicks and respect availability', {timeout: 90000}, async t => {
  const env = await setup(8), page = env.page;
  try {
    await page.route('**/api/health', async route => {
      const response = await route.fetch();
      await route.fulfill({json:{...await response.json(), mode:'live'}});
    });
    await page.reload();
    await page.waitForFunction(() => window.WiciRegion?.ready() && !document.getElementById('osm-enabled').disabled);
    const controls = await page.locator('#layer-panel input[data-wici-layer]')
      .evaluateAll(inputs => inputs.filter(input => (input.dataset.layerMode || 'map') === 'map')
        .map(input => input.id));
    const unavailable = [], checked = [];
    const panelState = () => page.locator('#layer-panel input[type=checkbox][id]').evaluateAll(inputs =>
      Object.fromEntries(inputs.map(input => [input.id, input.checked])));
    for (const id of controls) {
      const toggle = enabled => page.evaluate(([layer, enabled]) =>
        window.WiciAssistantTools.execute('set_layer', {layer, enabled}), [id, enabled]);
      const checkbox = page.locator('#' + id);
      if (await checkbox.isDisabled()) {
        await assert.rejects(toggle(!(await checkbox.isChecked())), /niedostępna/);
        unavailable.push(id);
        continue;
      }
      const initial = await checkbox.isChecked();
      await checkbox.evaluate(el => {
        for (let parent = el.parentElement; parent; parent = parent.parentElement) {
          if (parent.tagName === 'DETAILS') parent.open = true;
        }
      });
      const before = await panelState();
      await checkbox.setChecked(!initial);
      const manual = await panelState();
      assert.equal(manual[id], !initial, id);
      assert.equal((await toggle(initial)).enabled, initial, id);
      assert.deepEqual(await panelState(), before, id);
      assert.equal((await toggle(!initial)).enabled, !initial, id);
      assert.deepEqual(await panelState(), manual, id);
      assert.equal((await toggle(!initial)).enabled, !initial, id);
      assert.deepEqual(await panelState(), manual, id);
      await checkbox.setChecked(initial);
      checked.push(id);
    }
    t.diagnostic('Manual click and assistant agree for ' + checked.length + ' switches: ' + checked.join(', '));
    if (unavailable.length) t.diagnostic('Disabled in both interfaces: ' + unavailable.join(', '));
    for (const id of ['ukraine-enabled', 'quality-enabled']) {
      const current = await page.locator('#' + id).isChecked();
      await assert.rejects(page.evaluate(layer =>
        window.WiciAssistantTools.execute('set_layer', {layer, enabled:true}), id), /inspect_layer|niedostępna/);
      assert.equal(await page.locator('#' + id).isChecked(), current);
    }
    assert.deepEqual(env.errors, []);
  } finally {await env.close();}
});
