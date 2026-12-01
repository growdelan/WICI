'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {setup} = require('./helpers/atlas_refresh.cjs');

test('spoken-command tools drive the real map and read the seeded local station history', {timeout: 60000}, async () => {
  const env = await setup(32);
  try {
    const run = (name, args) => env.page.evaluate(([tool, input]) => window.WiciAssistantTools.execute(tool, input), [name, args]);
    const before = await run('get_map_context', {});
    const moved = await run('show_place', {place: 'w Warszawie'});
    assert.equal(moved.province, '14');
    assert.equal(await env.page.locator('#province').inputValue(), '14');
    assert.equal((await run('move_map', {direction:'back'})).camera.zoom, before.camera.zoom);
    await run('set_layer', {layer: 'water_stations', enabled: true});
    assert.equal(await env.page.locator('#hydro-stations').isChecked(), true);
    const found = await run('search_objects', {query:'Wisła', kind:'hydro_station', province:'Mazowsze'});
    const station = found.items.find(item => item.ref === 'hydro_station:imgw:demo-wisla');
    assert.ok(station);
    await run('open_object', {ref:station.ref});
    await env.page.waitForFunction(ref => window.WiciWorkspace.getState()?.selectedRef === ref, station.ref);
    const result = await run('station_readings', {ref: station.ref, hours: 24});
    assert.equal(result.latest.unit,'cm'); assert.equal(result.latest.value,274);
    assert.equal(result.explicit_missing,1); assert.equal(result.difference,36);
    assert.equal(result.source, 'IMGW'); assert.equal(result.mode,'demo');
    assert.equal(await env.page.locator('.tab[aria-current="page"]').getAttribute('data-view'), 'analysis');
    assert.deepEqual(env.errors, []); assert.deepEqual(env.external, []);
  } finally {await env.close();}
});
