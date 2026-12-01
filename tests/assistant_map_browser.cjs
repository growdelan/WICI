'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {setup} = require('./helpers/atlas_refresh.cjs');

// Independently checked in GUGiK's WFS, layer M1_UrzedoweNazwyMiejscowosci,
// EPSG:4326, features 143857 and 106561. The test itself runs offline.
const WALBRZYCH = [50.771113, 16.274020];
const PODZAMCZE = [50.822606, 16.275776];

test('spoken Wałbrzych followed by contextual and explicitly named Podzamcze', {timeout: 60000}, async () => {
  const env = await setup(8);
  try {
    const searches = [];
    env.page.on('response', response => {
      const url = new URL(response.url());
      if (url.pathname === '/api/places/search') searches.push({query: url.searchParams.get('q'), code: response.status()});
    });
    const show = args => env.page.evaluate(input => window.WiciAssistantTools.execute('show_place', input), args);
    async function checkCamera(point, zoom) {
      const actual = await env.page.evaluate(target => {
        const map = window.WiciAssistantMapHost.map();
        return {distance: map.distance(map.getCenter(), target), zoom: map.getZoom()};
      }, point);
      assert.equal(actual.zoom, zoom);
      assert.ok(actual.distance < 125, `Center is ${Math.round(actual.distance)} m from the PRNG point`);
    }

    const city = await show({place: 'w Wałbrzychu'});
    assert.equal(city.city, 'Wałbrzych');
    assert.equal(city.district, null);
    await checkCamera(WALBRZYCH, 11);
    assert.equal(await env.page.locator('#province').inputValue(), '02');
    const contextual = await show({place: 'dzielnica Podzamcze'});
    assert.equal(contextual.city, 'Wałbrzych');
    assert.equal(contextual.district, 'Podzamcze');
    await checkCamera(PODZAMCZE, 15);
    await env.page.locator('.assistant-place-label').filter({hasText: /Podzamcze/i}).first().waitFor();

    // Replace both the displayed frame and the conversational city before
    // resolving the model-normalized request with an explicit parent city.
    await show({place: 'w Warszawie'});
    assert.equal(await env.page.locator('#province').inputValue(), '14');
    const explicit = await show({place: 'Podzamcze', city: 'Wałbrzych', kind: 'district'});
    assert.equal(explicit.city, contextual.city);
    assert.equal(explicit.district, contextual.district);
    await checkCamera(PODZAMCZE, 15);
    assert.equal(await env.page.locator('#province').inputValue(), '02');
    assert.ok(searches.some(({query, code}) => code === 200 && /wa[łl]brz/i.test(query)));
    assert.ok(searches.some(({query, code}) => code === 200 && /podzamcz/i.test(query)));
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.external, []);
  } finally {await env.close();}
});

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
