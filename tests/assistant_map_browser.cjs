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

test('house number and national ranking select verified map frames', {timeout: 60000}, async () => {
  const env = await setup(8);
  try {
    const run = (name, args) => env.page.evaluate(([tool, input]) => window.WiciAssistantTools.execute(tool, input), [name, args]);
    await run('show_place', {place: 'Wałbrzych', kind: 'city'});
    await env.page.route('**/api/places/search?**', route => {
      const params = new URL(route.request().url()).searchParams;
      assert.equal(params.get('kind'), 'address');
      assert.equal(params.get('city'), 'Wałbrzych');
      const items = params.get('q') === 'Forteczna 16' ? [{kind:'address', name:'Forteczna 16', city:'Wałbrzych',
        province:'02', lat:50.82286, lon:16.28279}] : [];
      return route.fulfill({json:{source:'GUGiK UUG', lookup:'online', total:items.length, items}});
    });
    const address = await run('show_place', {place:'Forteczna 16', kind:'address'});
    assert.equal(address.street_or_address, 'Forteczna 16');
    assert.deepEqual(address.camera, {lat:50.82286, lon:16.28279, zoom:18});
    await assert.rejects(run('show_place', {place:'Forteczna 99999', kind:'address'}), /Brak potwierdzenia/);
    const leader = {code:'14',name:'mazowieckie',value:3};
    let leaders = [leader,{code:'02',name:'dolnośląskie',value:3}];
    await env.page.route('**/api/comparisons/provinces?**', route => route.fulfill({json:{ok:true, leaders,
      ranking:leaders, metric:'Samoloty', operation:'count', unit:'szt.', source:'test', as_of:'2026-12-01T10:00:00Z'}}));
    const rank = show => run('compare_provinces', {dataset:'aircraft', metric:'records', operation:'count',
      order:'desc', display:show ? 'leader' : 'none'});
    assert.equal((await rank(true)).shown, false);
    leaders = [leader];
    assert.equal((await rank(false)).shown, false);
    assert.deepEqual((await run('get_map_context', {})).camera, address.camera);
    assert.equal((await rank(true)).shown, true);
    assert.equal(await env.page.locator('#province').inputValue(), '14');
    const restored = await run('move_map', {direction:'back'});
    assert.equal(await env.page.locator('.assistant-comparison-key').count(), 0);
    assert.equal(restored.street_or_address, 'Forteczna 16');
    assert.deepEqual(restored.camera, address.camera);
  } finally {await env.close();}
});

test('weather metrics from the catalogue colour the national map even when another province was selected', {timeout:60000}, async () => {
  const env = await setup(8);
  try {
    const run = (name, args) => env.page.evaluate(([tool, input]) => window.WiciAssistantTools.execute(tool, input), [name, args]);
    await run('show_place', {place:'02'});
    const {datasets} = await run('list_comparison_data', {});
    const wind = datasets.find(d => d.dataset === 'weather');
    assert.ok(wind.available && wind.demo);
    const metric = wind.metrics.find(m => m.metric === 'wind_speed');
    assert.ok(metric.operations.includes('mean'));
    const result = await run('compare_provinces', {dataset:wind.dataset, metric:metric.metric,
      operation:'mean', order:'asc', display:'map'});
    assert.ok(result.shown && result.demo);
    assert.equal(result.ranking.length,16);
    assert.ok(result.ranking.some(r => r.value === null));
    assert.equal(await env.page.locator('#province').inputValue(), '');
    const key = env.page.locator('.assistant-comparison-key');
    assert.match(await key.innerText(), /Średnia.*wiatru/s);
    assert.match(await key.innerText(), /brak danych/);
    const context = (await run('get_map_context', {})).comparison;
    assert.equal(context.dataset, 'weather');
    assert.equal(context.metric, 'wind_speed');
    await key.getByRole('button', {name:'Zamknij'}).click();
    assert.equal(await key.count(), 0);
  } finally {await env.close();}
});
