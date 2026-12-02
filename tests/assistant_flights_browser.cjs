// End-to-end tool dispatch on real Leaflet/Cesium, with synthetic local ADS-B responses.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {environment, aircraft, snapshot} = require('./helpers/vehicle3d_browser.cjs');

test('conversational selection, camera, history lookup and return use the same civil flight', {timeout:90000}, async () => {
  const env = await environment({name:'assistant-flight'});
  const {page} = env;
  const invoke = (name, args) => page.evaluate(([tool, input]) => window.WiciAssistantTools.execute(tool, input), [name, args]);
  try {
    const item = aircraft(Date.now() - 1500, {id:'LOT123', registration:'SP-LAB'});
    const excluded = {...item, hex:'48beef', military:true};
    const outside = {...item, hex:'48dead', id:'LOT789', registration:'SP-LAC', longitude:18};
    await env.next(snapshot([outside, excluded, item]));
    await page.waitForFunction(() => !!document.querySelector('[title="LOT789"]'));
    const result = await invoke('list_flights', {scope:'radius', place:'Warszawa', radius_km:30});
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.deepEqual(result.flights.map(row => row.callsign), ['LOT123']);
    const ref = result.flights[0].ref;
    assert.equal(await page.locator('.aircraft-marker').count(), 1);
    assert.equal((await invoke('control_flight', {action:'details', ref})).altitude_m, item.altitude_m);
    assert.equal(await page.locator('.map-popup strong').last().textContent(), 'LOT123');
    const followed = await invoke('control_flight', {action:'follow', ref});
    assert.equal(followed.ok, true, JSON.stringify(followed));
    await page.waitForFunction(() => document.getElementById('aircraft3d-pov').disabled === false);
    assert.equal((await invoke('control_flight', {action:'camera_first_person'})).camera, 'pov');
    assert.equal((await invoke('control_flight', {action:'zoom_out'})).distance_m, 2900);
    assert.equal((await invoke('control_flight', {action:'back'})).ok, true);
    assert.equal(await page.locator('#aircraft3d-dialog').isVisible(), false);
    await page.route('**/api/flight-replay/aircraft/48abcd/prepare', route =>
      route.fulfill({json:{icao:'48abcd', callsign:item.id, status:'no_history', message:'Brak zapisu.'}}));
    assert.equal((await invoke('control_flight', {action:'replay'})).replay_status, 'no_history');
    const url = '/api/flight-replay/aircraft/48abcd/episode?revision=' + 'a'.repeat(20);
    await page.route('**/api/flight-replay/aircraft/48abcd/collect', route => {
      assert.equal(route.request().postDataJSON().callsign, item.id);
      return route.fulfill({json:{icao:'48abcd', callsign:item.id, status:'ready', episode_url:url}});
    });
    const points = [0,30,60].map((time, i) => ({time:1780000000 + time, lat:52.14 + i * .01,
      lon:20.9 + i * .01, alt_m:1000, heading:75}));
    await page.route(request => request.pathname === '/api/flight-replay/aircraft/48abcd/episode', route =>
      route.fulfill({json:{label:'Syntetyczny lot testowy', points, frames:[], demo:true}}));
    assert.equal((await invoke('control_flight', {action:'replay_collect'})).ok, true);
    await page.waitForFunction(() => document.getElementById('flight-replay-dialog').dataset.state === 'ready');
    assert.equal((await invoke('control_flight', {action:'replay_seek', offset_seconds:20})).offset_seconds, 20);
    assert.equal((await invoke('control_flight', {action:'replay_play'})).playing, true);
    assert.equal((await invoke('control_flight', {action:'replay_pause'})).playing, false);
    assert.equal((await invoke('control_flight', {action:'replay_follow'})).view, 'follow');
    assert.equal((await invoke('control_flight', {action:'replay_focus', place:'WAW'})).view, 'overview');
    const location = await page.evaluate(() => {
      const position = window.__aircraftViewers.at(-1).camera.positionCartographic;
      return [Cesium.Math.toDegrees(position.latitude), Cesium.Math.toDegrees(position.longitude)];
    });
    assert.ok(Math.abs(location[0] - 52.17) < .02 && Math.abs(location[1] - 20.97) < .02);
    assert.equal((await invoke('control_flight', {action:'replay_route'})).view,'overview');
    assert.equal((await invoke('control_flight', {action:'back'})).ok, true);
    // A prepared episode can arrive during the user's next utterance. Keep
    // their current view and selection; the ready episode remains actionable.
    let started, release;
    const preparing = new Promise(resolve => {started = resolve;});
    const gate = new Promise(resolve => {release = resolve;});
    await page.route('**/api/flight-replay/aircraft/48abcd/prepare', async route => {
      started(); await gate;
      return route.fulfill({json:{icao:'48abcd', callsign:item.id, status:'ready', episode_url:url}});
    });
    const lastLookup = invoke('control_flight', {action:'replay'});
    await preparing;
    await page.evaluate(() => window.WiciAssistantFlights.invalidatePending());
    release();
    assert.equal((await lastLookup).ok, false);
    assert.equal(await page.locator('#flight-replay-dialog').isVisible(), false);
    assert.equal(await page.locator('#aircraft-replay-saved').isVisible(), true);
    assert.equal((await invoke('control_flight', {action:'back'})).ok, true);
    await env.next(snapshot([{...item, military:true, position_at:new Date().toISOString()}]));
    await page.waitForFunction(() => document.querySelectorAll('.aircraft-marker').length === 0);
    assert.equal((await invoke('control_flight', {action:'details', ref})).ok, false);
    assert.equal((await invoke('set_layer', {layer:'aircraft', enabled:false})).enabled, false);
    assert.equal(await page.locator('#aircraft-enabled').isChecked(), false);
    await env.clean();
  } finally { await env.stop(); }
});
