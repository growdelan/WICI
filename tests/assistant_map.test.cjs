'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('src/wici/static/js/assistant-map.js', 'utf8');
const units = JSON.parse(fs.readFileSync('src/wici/static/geo/administrative-units.json')).units;
function setup(api = async () => { throw Error('unexpected API call'); }) {
  const geometries = new Map(Object.entries(units).map(([code, name]) => [code, {properties: {name}}]));
  geometries.set('PL', {});
  const controls = new Map([['hydro-stations', {checked: false, changes: 0, dispatchEvent() {this.changes++;}}]]);
  const bounds = {getCenter() {return {lat: 51, lng: 20};}};
  let view = 'situation', region = '', center = {lat: 52.05,lng: 19.2}, zoom = 6;
  let movestart;
  const map = {getCenter: () => center, getZoom: () => zoom, getSize: () => ({x: 900,y: 600}),
    on(event, fn) {if (event === 'movestart') movestart = fn;},
    setView([lat,lng], scale) {movestart?.(); center = {lat,lng}; zoom = scale;},
    setZoom(scale) {this.setView([center.lat,center.lng], scale);},
    fitBounds(b) {const c=b.getCenter(); this.setView([c.lat,c.lng], 9);},
    panBy([x,y]) {this.setView([center.lat-y/600, center.lng+x/900], zoom);}};
  const workspace = {getData: () => null, getState: () => ({detailOpen:false}), selectObject(ref) {this.selected = ref;}};
  const window = {WiciWorkspace: workspace, WiciAssistantMapHost: {
    api, geometries, map: () => map, view: () => view, mode: () => 'demo', day: () => '2026-11-05', province: () => region,
    featureBounds: () => bounds, async openView(next) {view = next;}, async setProvince(next) {region = next;},
  }};
  vm.runInNewContext(source, {window, Event, URLSearchParams, document: {getElementById: id => controls.get(id)}});
  return {tools: window.WiciAssistantMap, controls, workspace, map};
}

test('resolves spoken case forms, city names, PRG areas and ambiguous counties', () => {
  const {tools} = setup();
  assert.equal(tools.resolvePlace('we Wrocławiu').name, 'Wrocław');
  assert.equal(tools.resolvePlace('Gorzowa Wielkopolskiego').province, '08');
  assert.equal(tools.resolvePlace('w województwie dolnośląskim').code, '02');
  assert.equal(tools.resolvePlace('w lubelskim').code, '06');
  assert.equal(tools.resolvePlace('w powiecie lubelskim').code, '0609');
  assert.equal(tools.resolvePlace('całą Polskę').code, 'PL');
  assert.equal(tools.resolvePlace('Polska').code, 'PL');
  assert.equal(tools.resolvePlace('na Dolnym Śląsku').code, '02');
  assert.equal(tools.resolvePlace('Mazowsze').code, '14');
  assert.equal(tools.resolvePlace('w Małopolsce').code, '12');
  assert.equal(tools.resolvePlace('na lotnisku Chopina').code, 'WAW');
  assert.equal(tools.resolvePlace('w Balicach').code, 'KRK');
  assert.equal(tools.resolvePlace('lotnisko w Balicach').code, 'KRK');
  assert.equal(tools.resolvePlace('GDN').kind, 'airport');
  assert.throws(() => tools.resolvePlace('lotnisko'), /Które lotnisko/);
  assert.equal(tools.resolvePlace('powiat Radom').code, '1463');
  assert.throws(() => tools.resolvePlace('powiat ostrowski'), /niejednoznaczna/);
  assert.throws(() => tools.resolvePlace('Obiekt spoza katalogu'), /Brak/);
});

test('place, pan, zoom and back restore camera and data region; layer toggling is idempotent', async () => {
  const {tools, controls} = setup();
  const original = tools.context();
  await tools.execute('show_place', {place:'Krakowie',zoom:13});
  assert.equal(tools.context().province,'12');
  await tools.execute('move_map',{direction:'north'});
  assert.ok(tools.context().camera.lat > 50.062);
  await tools.execute('move_map',{direction:'zoom_in',steps:2});
  assert.equal(tools.context().camera.zoom,15);
  for (let i=0;i<3;i++) await tools.execute('move_map',{direction:'back'});
  assert.equal(tools.context().province,null);
  assert.deepEqual(tools.context().camera,original.camera);
  for (let i=0;i<2;i++) await tools.execute('set_layer',{layer:'water_stations',enabled:true});
  assert.equal(controls.get('hydro-stations').changes,1);
  await assert.rejects(tools.execute('set_layer',{layer:'ukraine-enabled',enabled:true}),/Nieznana/);
  await assert.rejects(tools.execute('move_map',{direction:'north',steps:20}),/zakresem/);
});

const ref = 'hydro_station:imgw:demo-wisla', asOf = '2026-11-05T12:00:00Z';
const hydro = {ref, label:'Wisła', type:'hydro_station', source_id:'imgw',latitude:52.23, longitude:21.03};
test('catalogue and card use the real API shapes and exclude unrelated records', async () => {
  const calls = [], unwanted = {ref:'custom_area:private', label:'Osobisty obszar',type:'custom_area',source_id:'custom'};
  const {tools,workspace} = setup(async (path, body) => {
    calls.push({path,body});
    if (path === '/hydro?kind=stations') return {status:'ready'};
    if (path === '/workspace/query') return {items:[hydro,unwanted], total:1, as_of:asOf};
    return {object: hydro, as_of:asOf};
  });
  const result = await tools.execute('search_objects',{kind:'hydro_station',query:'w Warszawie',province:'mazowieckie'});
  assert.equal(result.items.length,1); assert.equal(calls[1].body.q,'Warszawa'); assert.equal(calls[1].body.province,'14');
  await tools.execute('open_object',{ref}); assert.equal(workspace.selected,ref);
  assert.equal(calls.at(-1).path, '/workspace/objects/' + encodeURIComponent(ref));
  await assert.rejects(tools.execute('open_object',{ref:unwanted.ref}),/Wybierz/);
  workspace.getData = () => ({items:[unwanted]}); workspace.getState = () => ({detailOpen:true,selectedRef:unwanted.ref});
  assert.equal(tools.context().selected_object, null);
});

test('summarizes measured endpoints, corrections, explicit gaps, original units and times', async () => {
  const sample = (hour,value,revision=1) => ({metric:'water_level',unit:'cm',observed_at:'2026-11-05T'+hour+':00:00Z',revision,value});
  const data = [sample('04',17), sample('04',20,2), sample('05',null), sample('11',30)];
  let received;
  const {tools} = setup(async path => {
    if (path === '/hydro?kind=stations') return {status:'error'};
    if (path.includes('/timeline?')) {
      received = new URLSearchParams(path.split('?')[1]); return {as_of:asOf, items:data,range:{from:received.get('from'),to:received.get('to')}};
    }
    return {object:hydro,as_of:asOf};
  });
  const result = await tools.execute('station_readings',{ref,hours:12});
  assert.equal(received.get('metric'),'water_level'); assert.equal(received.get('from'),'2026-11-05T00:00:00.000Z');
  assert.equal(result.first_valid.value,20); assert.equal(result.latest.unit,'cm');
  assert.equal(result.freshness,'fresh'); assert.equal(result.difference,10); assert.equal(result.source_status,'error');
  assert.equal(result.explicit_missing,1); assert.equal(result.source,'IMGW'); assert.equal(result.mode,'demo');
  data.push(sample('11',null,2));
  const missing = await tools.execute('station_readings',{ref});
  assert.equal(missing.freshness,'missing'); assert.equal(missing.difference,null);
});

test('asks for a GIOŚ sensor when ambiguous; prevents cross-station or mixed-parameter comparisons', async () => {
  const air = {type:'air_quality_station',source_id:'gios',ref:'air_quality_station:gios:111',label:'Stacja GIOŚ'};
  const calls=[];
  const {tools} = setup(async path => {
    calls.push(path);
    if (path.startsWith('/gios?')) return {status:'ready'};
    if (path.includes('/timeline?')) return {items:[], as_of:asOf, range:{}};
    return {object:air,as_of:asOf,sensors:[{sensor_id:'1',parameter:'PM10'},{sensor_id:'2',parameter:'PM10'}]};
  });
  const choices = await tools.execute('station_readings',{ref:air.ref,metric:'PM10'});
  assert.equal(choices.status,'choose_sensor'); assert.equal(choices.sensors.length,2);
  assert.ok(!calls.some(path=>path.includes('/timeline?')));
  await tools.execute('station_readings',{ref:air.ref,sensor_id:'7'});
  assert.ok(!calls.some(path=>path.includes('kind=data')));
  const result = await tools.execute('station_readings',{ref:air.ref,sensor_id:'2'});
  assert.equal(result.difference,null); assert.equal(result.freshness,'unknown');
  assert.equal(result.valid_count,0); assert.match(calls.at(-1),/sensor_id=2/);
});

test('reset invalidates a deferred card read before it can switch views or move the map', async () => {
  let finish;
  const {tools,workspace} = setup(() => new Promise(resolve => {finish = resolve;}));
  const pending = tools.execute('open_object', {ref});
  tools.reset();
  finish({object:hydro,as_of:asOf});
  await assert.rejects(pending,/Zakończono sesję/);
  assert.equal(tools.context().view,'situation');
  assert.equal(workspace.selected,undefined);
});

test('interruption cancels the previous turn and keeps the previous camera for the next command', async () => {
  let finish;
  const {tools,workspace} = setup(() => new Promise(resolve => {finish = resolve;}));
  const before = tools.context().camera;
  await tools.execute('show_place', {place: 'Wrocław'});
  const pending = tools.execute('open_object', {ref});
  tools.invalidatePending();
  finish({object:hydro,as_of:asOf});
  await assert.rejects(pending,/Zakończono sesję/);
  assert.equal(workspace.selected,undefined);
  await tools.execute('move_map', {direction:'back'});
  assert.deepEqual(tools.context().camera,before);
});
