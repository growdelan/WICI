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
    assert.deepEqual(airTools.layers, []);
    assert.deepEqual(airTools.tools.map(tool => tool.id).sort(), ['compare_provinces', 'list_flights']);
    assert.match(airTools.tools.find(tool => tool.id === 'list_flights').name, /rejsy linii pasażerskich/);
    assert.equal(airTools.tools.find(tool => tool.id === 'list_flights').available, await aircraft.isEnabled());
    assert.equal(await aircraft.isChecked(), false);
    for (const id of ['s2-enabled', 's5p-enabled', 'imagery-enabled', 'radar-enabled', 'osm-enabled']) {
      assert.ok(ids.includes(id), id);
    }
    for (const id of ['s2-quality', 'quality-enabled', 'aircraft-enabled', 'ukraine-enabled', 'ships-enabled']) {
      assert.ok(!ids.includes(id), id);
      await assert.rejects(run('inspectLayer', {id}), /Nie znaleziono/);
    }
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

    await run('setLayer', {id: 's2-enabled', enabled: true});
    await page.waitForFunction(() => /DEMO|syntetycz/i.test(document.querySelector('#s2-status').textContent));
    const satellite = await run('inspectLayer', {id: 's2-enabled'});
    assert.match(satellite.status, /DEMO|syntetycz/i);
    assert.ok(satellite.description && satellite.controls.some(field => field.type === 'select'));
    const center = satellite.actions.find(action => action.id === 's2-center');
    assert.ok(center.available);
    await assert.rejects(run('runAction', {id: 'radar-enabled', action: center.id}), /Nie znaleziono/);
    const action = await run('runAction', {id: satellite.id, action: center.name});
    assert.ok(action.started && action.action === 's2-center');
    assert.match(await page.locator('#s2-point').textContent(), /Punkt:.*°N.*°E/);
    await run('runAction', {id: satellite.id, action: 's2-search'});
    await page.waitForFunction(() => document.getElementById('s2-before').options.length > 1);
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
      label.append(checkbox, ' Temperatura jezior');
      const select = document.createElement('select');
      select.id = 'fixture-lake-filter'; select.setAttribute('aria-label', 'Jezioro');
      select.add(new Option('Wszystkie jeziora', ''));
      select.addEventListener('change', () => { scope.dataset.currentLake = select.value; });
      checkbox.addEventListener('change', () => { scope.dataset.draw = String(checkbox.checked); });
      scope.append(label, select); body.append(scope);
      const row = document.createElement('div'); row.dataset.layer = checkbox.id;
      document.querySelector('#layer-progress').append(row);
    });
    const result = await page.evaluate(() => window.WiciAssistantCatalog.discover({query:'temperatura jezior'}));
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
