const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function tools() {
  const calls = [];
  const place = {name: 'Kraków', lat: 50.062, lon: 19.937, kind: 'city'};
  const window = {
    WiciAssistantMap: {
      async resolveNamedPlace(value) { return value === place.name ? place : null; },
      async execute(name, args) { calls.push([name, {...args}]); return {ok: true}; },
    },
    WiciAssistantFlights: {
      exitViews() {},
      async list(args) { calls.push(['flights', {...args}]); return {items: [{ref: 'flight-1'}]}; },
      async control(args) { calls.push(['control', {...args}]); return {ok: true}; },
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/wici/static/js/assistant-tools.js'), 'utf8'), {window});
  return {api: window.WiciAssistantTools, calls, place};
}

test('model actions pass only named, validated application arguments', async () => {
  const {api, calls} = tools();
  for (const [name, args] of [
    ['fetch', {url: '/api/health'}], ['constructor', {}], ['move_map', {direction: 'west', steps: 99}],
    ['set_layer', {layer: 'rain', enabled: 'true'}], ['control_flight', {action: 'follow', hex: '123456'}],
    ['open_view', {view: 'analysis', other: 42}], ['open_view', {}],
    ['list_flights', {scope: 'radius', radius_km: 300, center: {lat: 51, lon: 20}}],
    ['list_flights', {scope: 'radius'}], ['control_flight', {action: 'follow', offset_seconds: 10}],
  ]) await assert.rejects(api.execute(name, args));
  assert.deepEqual(calls, []);
});

test('nearby civil flights use the local place catalogue and open the ordinary situation map', async () => {
  const {api, calls, place} = tools();
  const result = await api.execute('list_flights', {scope: 'radius', radius_km: 30, place: 'Kraków', limit: 3});
  assert.equal(result.items[0].ref, 'flight-1');
  assert.deepEqual(calls, [
    ['open_view', {view: 'situation'}], ['flights', {scope: 'radius', radius_km: 30, limit: 3, center: place}],
  ]);
  await api.execute('control_flight', {action: 'follow', ref: result.items[0].ref});
  assert.deepEqual(calls.at(-1), ['control', {action: 'follow', ref: 'flight-1'}]);
});
