'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('src/wici/static/js/assistant-map.js', 'utf8');
const units = JSON.parse(fs.readFileSync('src/wici/static/geo/administrative-units.json')).units;
function knownCity(path) {
  const {q} = Object.fromEntries(new URLSearchParams(path.split('?')[1]));
  const entries = {
    Krakowie:['Kraków',50.062,19.937,'12'], Wrocław:['Wrocław',51.108,17.038,'02'],
    Toruń:['Toruń',53.014,18.598,'04'],
    'we Wrocławiu':['Wrocław',51.108,17.038,'02'],
    'Gorzowa Wielkopolskiego':['Gorzów Wielkopolski',52.73,15.23,'08'],
  };
  if (!entries[q]) throw Error('Unexpected API call: ' + path);
  const [name,lat,lon,province] = entries[q];
  return {lookup:'local',source:'PRNG test',total:1,items:[{name,lat,lon,province,kind:'city'}]};
}
function setup(api = knownCity) {
  const geometries = new Map(Object.entries(units).map(([code, name]) => [code, {properties: {name}}]));
  geometries.set('PL', {});
  const controls = new Map([['hydro-stations', {checked: false, changes: 0, dispatchEvent() {this.changes++;}}]]);
  const bounds = {getCenter() {return {lat: 51, lng: 20};}, contains: () => false};
  let view = 'situation', region = '', center = {lat: 52.05,lng: 19.2}, zoom = 6;
  const listeners = new Map();
  const map = {getCenter: () => center, getZoom: () => zoom, getSize: () => ({x: 900,y: 600}),
    on(event, fn) {listeners.set(event, fn);},
    distance(a,[lat,lng]) {return Math.hypot((a.lat-lat)*111000, (a.lng-lng)*70000);},
    setView([lat,lng], scale) {listeners.get('movestart')?.(); center = {lat,lng}; zoom = scale; listeners.get('moveend')?.();},
    setZoom(scale) {this.setView([center.lat,center.lng], scale);},
    fitBounds(b) {const c=b.getCenter(); this.setView([c.lat,c.lng], 9);},
    panBy([x,y]) {this.setView([center.lat-y/600, center.lng+x/900], zoom);}};
  const workspace = {getData: () => null, getState: () => ({detailOpen:false}), selectObject(ref) {this.selected = ref;}};
  const markers = new Set();
  const L = {circleMarker(coords) {return {coords, bindTooltip(element, options) {this.label=element.textContent; this.permanent=options.permanent; return this;},
    addTo() {markers.add(this); return this;}, remove() {markers.delete(this);}};}};
  const window = {L, WiciWorkspace: workspace, WiciAssistantMapHost: {
    api, geometries, map: () => map, view: () => view, mode: () => 'demo', day: () => '2026-11-05', province: () => region,
    featureBounds: () => bounds, async openView(next) {view = next;}, async setProvince(next) {region = next;},
  }};
  const tabs = ['situation','analysis','sources'].map(view => ({
    dataset:{view}, getAttribute: () => null, closest: () => null,
  }));
  vm.runInNewContext(source, {window, Event, URLSearchParams, document: {
    createElement: () => ({}), getElementById: id => controls.get(id),
    querySelectorAll: selector => selector === 'nav .tab[data-view]' ? tabs : [],
  }});
  return {tools: window.WiciAssistantMap, controls, workspace, map, markers, window, tabs};
}

test('resolves spoken city forms through PRNG, and PRG areas and civil airports locally', async () => {
  const {tools} = setup();
  assert.equal((await tools.resolveNamedPlace('we Wrocławiu')).name, 'Wrocław');
  assert.equal((await tools.resolveNamedPlace('Gorzowa Wielkopolskiego')).province, '08');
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
  assert.equal(tools.layerId('water_stations'),'hydro-stations');
  assert.equal(tools.layerId('constructor'),null);
  assert.equal(tools.layerId('private-layer'),null);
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
    if (path === '/workspace/query' && body.q === 'w Warszawie') return {items:[],total:0,as_of:asOf};
    if (path.startsWith('/places/search?')) return {total:1,items:[{kind:'city',name:'Warszawa',lat:52.23,lon:21.03,province:'14'}]};
    if (path === '/workspace/query') return {items:[hydro,unwanted], total:1, as_of:asOf};
    return {object: hydro, as_of:asOf};
  });
  const result = await tools.execute('search_objects',{kind:'hydro_station',query:'w Warszawie',province:'mazowieckie'});
  assert.equal(result.items.length,1); assert.equal(calls[1].body.q,'w Warszawie');
  assert.equal(new URLSearchParams(calls[2].path.split('?')[1]).get('kind'),'city');
  assert.equal(calls[3].body.q,'Warszawa'); assert.equal(calls[3].body.province,'14'); assert.equal(result.query,'Warszawa');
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
  const {tools,workspace} = setup(path => path.startsWith('/places/search') ? knownCity(path) : new Promise(resolve => {finish = resolve;}));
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

// Local PRNG result shapes; the map must use the city's point, not the envelope of its city county.
const walbrzych = {name:'Wałbrzych', kind:'city', city:'Wałbrzych', province:'02', lat:50.77, lon:16.28};
const podzamcze = {name:'Podzamcze', kind:'district', city:'Wałbrzych', province:'02', lat:50.82, lon:16.27};
function namedPlaces() {
  const calls = [];
  const h = setup(async path => {
    assert.match(path, /^\/places\/search\?/);
    const params = new URLSearchParams(path.split('?')[1]), req = Object.fromEntries(params);
    calls.push(req);
    if (req.q === 'Wrocław') return knownCity(path);
    let items = [];
    if (!req.city && ['Wałbrzych','Wałbrzychu','Wałbrzycha'].includes(req.q)) items = [walbrzych];
    if (['Wałbrzych','Wałbrzychu','Wałbrzycha'].includes(req.city) &&
        ['Podzamcze','Podzamczu','Podzamcza','dzielnicę Podzamcze','dzielnica Podzamcze','na Podzamczu','na osiedlu Podzamcze'].includes(req.q)) items = [podzamcze];
    if (!req.city && req.q === 'Podzamcze') items = [podzamcze,{...podzamcze, city:'Chęciny',province:'26'}];
    return {items,total:items.length};
  });
  return {...h, calls};
}
test('Wałbrzych → dzielnica Podzamcze uses locality points and labels the selected district', async () => {
  const {tools,calls,markers} = namedPlaces();
  const first = await tools.execute('show_place', {place:'Wałbrzych'});
  assert.equal(first.kind,'city'); assert.equal(first.city,'Wałbrzych');
  assert.equal(first.camera.lat,walbrzych.lat); assert.equal(first.camera.zoom,11); assert.equal(markers.size,0);
  assert.equal(tools.resolvePlace('powiat Wałbrzych').kind,'county');
  const second = await tools.execute('show_place', {place:'Podzamcze'});
  assert.equal(second.city,'Wałbrzych'); assert.equal(second.district,'Podzamcze');
  assert.equal(second.camera.lat,podzamcze.lat); assert.equal(second.camera.zoom,15);
  assert.equal(calls.at(-1).city,'Wałbrzych'); assert.equal(calls.at(-1).kind,'district');
  assert.deepEqual([...markers].map(m=>m.label),['Podzamcze · Wałbrzych']); assert.equal([...markers][0].permanent,true);
  await tools.execute('show_place',{place:'Wrocław'}); assert.equal(tools.context().district,null); assert.equal(markers.size,0);
  assert.equal(tools.context().city,'Wrocław');
  await tools.execute('move_map',{direction:'back'}); assert.equal(tools.context().district,'Podzamcze'); assert.equal(markers.size,1);
  await tools.execute('move_map',{direction:'back'}); assert.equal(tools.context().city,'Wałbrzych'); assert.equal(markers.size,0);
  tools.reset(); assert.equal(tools.context().city,null);
});
test('explicit city or a natural district/city phrase works without map context, including Polish inflections', async () => {
  const {tools,calls} = namedPlaces();
  for (const [spoken,options] of [
    ['dzielnicę Podzamcze w Wałbrzychu',{}], ['Podzamcze, Wałbrzych',{}], ['Wałbrzych – dzielnica Podzamcze',{}], ['Wałbrzych Podzamcze',{}],
    ['na osiedlu Podzamcze',{city:'Wałbrzych'}], ['Podzamcza',{city:'Wałbrzycha',kind:'district'}],
    ['na Podzamczu',{city:'Wałbrzych',kind:'district'}],
  ]) {
    const found = await tools.resolveNamedPlace(spoken,options);
    assert.equal(found.name,'Podzamcze'); assert.equal(found.city,'Wałbrzych'); assert.equal(found.kind,'district');
    assert.equal(calls.at(-1).kind,'district');
  }
  assert.equal(tools.context().city,null,'a lookup alone must not change the active camera context');
  await assert.rejects(tools.execute('show_place',{place:'Podzamcze'}), /niejednoznaczna.*Wałbrzych.*Chęciny/);
  assert.equal(tools.context().camera.zoom,6);
  await assert.rejects(tools.resolveNamedPlace('Podzamcze',{city:'Wrocław'}),/Nie znaleziono.*Wrocław/);
  assert.equal(calls.at(-1).city,'Wrocław','an explicit city must not fall through to a national match');
});
test('a late geocoder response cannot move the map or add a marker after reset', async () => {
  let finish, started;
  const waiting = new Promise(resolve => {started=resolve;});
  const {tools,markers} = setup(() => new Promise(resolve => {finish=resolve; started();}));
  const pending = tools.execute('show_place', {place:'Podzamcze',kind:'district',city:'Wałbrzych'});
  await waiting; tools.reset(); finish({items:[podzamcze],total:1});
  await assert.rejects(pending,/Zakończono sesję/);
  assert.equal(tools.context().camera.zoom,6); assert.equal(markers.size,0); assert.equal(tools.context().city,null);
});

test('search preserves registered prefixes, handles independent localities and disambiguates by PRNG id', async () => {
  const calls = [];
  const h = setup(async path => {
    const params = new URLSearchParams(path.split('?')[1]), req = Object.fromEntries(params);
    calls.push(req);
    if (req.q === 'Toruń') return knownCity(path);
    if (['Na Skarpie','Osiedle Leśne'].includes(req.q)) return {total:1,items:[{...podzamcze,name:req.q,city:'Toruń'}]};
    const village = {kind:'locality',name:'Dąbrówka',id:'14',lat:51,lon:17,province:'02',municipality:'A',county:'B'};
    if (req.q === '14') return {total:1,items:[village]};
    return {total:2,items:[village,{...village,id:'15',municipality:'C'}]};
  });
  const {tools} = h;
  await tools.execute('show_place',{place:'Toruń'});
  for (const q of ['Na Skarpie','Osiedle Leśne']) {
    const found = await tools.resolveNamedPlace(q);
    assert.equal(found.name,q); assert.equal(calls.at(-1).q,q); assert.equal(calls.at(-1).city,'Toruń');
  }
  await assert.rejects(tools.resolveNamedPlace('Dąbrówka',{kind:'locality'}),/gm. A.*pow. B.*PRNG 14.*gm. C.*PRNG 15/);
  assert.equal(calls.at(-1).kind,'locality'); assert.equal(calls.at(-1).city,undefined);
  const picked = await tools.resolveNamedPlace('PRNG 14');
  assert.equal(calls.at(-1).q,'14'); assert.equal(picked.kind,'locality'); assert.equal(picked.id,'14');
});

test('all named cities use registered coordinates; refresh requests and lookup mode reach the caller', async () => {
  const calls = [];
  const {tools} = setup(async path => {
    const req = Object.fromEntries(new URLSearchParams(path.split('?')[1]));
    calls.push(req);
    if (req.q === 'Warszawa') return {source:'GUGiK — test online',lookup:'online',total:1,
      items:[{name:'Warszawa',kind:'city',province:'14',lat:52.25,lon:21.08}]};
    return {source:'GUGiK PRNG',lookup:'fallback',warning:'Usługa aktualnego rejestru jest niedostępna.',total:0,items:[]};
  });
  const result = await tools.execute('show_place',{place:'Warszawa',refresh:true});
  assert.equal(calls[0].refresh,'true'); assert.equal(result.lookup,'online'); assert.equal(result.source,'GUGiK — test online');
  assert.equal(result.camera.lat,52.25);
  await assert.rejects(tools.resolveNamedPlace('Nowa dzielnica',{city:'Kraków',kind:'district'}),/Nie znaleziono.*Kraków.*lokalny rejestr.*niedostępna/);
  assert.equal(calls.length,2); assert.equal(calls[1].city,'Kraków'); assert.equal(calls[1].refresh,undefined);
});

test('broad search reads the existing catalogue once across public types and reports its scope', async () => {
  const calls = [];
  const {tools} = setup(async (path, body) => {
    calls.push({path,body});
    return {items:[hydro,{ref:'area:prg:02',type:'area',label:'Dolnośląskie',source_id:'prg'},
      {ref:'custom_area:private',type:'custom_area',label:'Prywatna',source_id:'custom'}],total:2,as_of:asOf};
  });
  const result = await tools.execute('search_objects',{query:'Wisła'});
  assert.equal(calls.length,1); assert.equal(calls[0].path,'/workspace/query');
  assert.deepEqual([...calls[0].body.types].sort(),['air_quality_station','area','communication','hydro_station']);
  assert.deepEqual([...calls[0].body.source_ids].sort(),['gios','imgw','imgw_meteo','prg','rcb','rso']);
  assert.equal(result.items.length,2); assert.match(result.scope,/lokalnym katalogu.*już pobranych/);
});

test('the register can identify both orders of a city and district outside the PRG city-county list', async () => {
  const calls = [];
  const {tools} = setup(async path => {
    const req = Object.fromEntries(new URLSearchParams(path.split('?')[1]));
    calls.push(req);
    return req.q === 'Przylesie' && req.city === 'Lubin' && req.kind === 'district'
      ? {items:[{kind:'district',name:'Przylesie',city:'Lubin',province:'02',lat:51.38,lon:16.21}],total:1}
      : {items:[],total:0};
  });
  assert.equal((await tools.resolveNamedPlace('Lubin, Przylesie')).city,'Lubin');
  assert.equal((await tools.resolveNamedPlace('Przylesie, Lubin')).city,'Lubin');
  assert.ok(calls.every(req => req.kind === 'district'));
});

test('PRNG inflections for an arbitrary city repair empty station searches; a river hit needs no place request', async () => {
  const calls = [];
  const obj = {ref:'hydro_station:imgw:7',type:'hydro_station',source_id:'imgw',label:'Stacja w mieście testowym'};
  const {tools} = setup(async (path, body) => {
    calls.push({path,body});
    if (path === '/hydro?kind=stations') return {status:'ready'};
    if (path === '/workspace/query') return ['Bystrzyca Kłodzka','Nysa'].includes(body.q) ? {items:[obj],total:1} : {items:[],total:0};
    const req = Object.fromEntries(new URLSearchParams(path.split('?')[1]));
    assert.equal(req.q,'w Bystrzycy Kłodzkiej');
    return {items:[{name:'Bystrzyca Kłodzka',kind:'city',province:'02',lat:50.3,lon:16.65}],total:1};
  });
  const result = await tools.execute('search_objects',{kind:'hydro_station',query:'w Bystrzycy Kłodzkiej'});
  assert.equal(result.query,'Bystrzyca Kłodzka'); assert.equal(result.items.length,1);
  calls.length=0;
  await tools.execute('search_objects',{kind:'hydro_station',query:'Nysa'});
  assert.deepEqual(calls.map(call=>call.path),['/hydro?kind=stations','/workspace/query']);
});

test('current enabled layers come from discover and a far manual pan clears location until the old frame is restored', async () => {
  const {tools,map,markers,window} = namedPlaces();
  window.WiciAssistantCatalog = {discover: () => ({layers:[
    {enabled:true,id:'new-public-layer',name:'Dane dodane po starcie'},
    {enabled:false,id:'closed-layer',name:'Wyłączone'},
  ]})};
  const active = tools.context().active_layers;
  assert.equal(active.length,1); assert.equal(active[0].id,'new-public-layer'); assert.equal(active[0].name,'Dane dodane po starcie');
  await tools.execute('show_place',{place:'Wałbrzych'});
  await tools.execute('show_place',{place:'Podzamcze'});
  map.setView([50.81,16.28],16);
  assert.equal(tools.context().district,'Podzamcze'); assert.equal(markers.size,1);
  map.setView([51.11,17.04],13); // Wrocław, still the same province.
  assert.equal(tools.context().province,'02'); assert.equal(tools.context().city,null); assert.equal(markers.size,0);
  await tools.execute('move_map',{direction:'back'});
  assert.equal(tools.context().city,'Wałbrzych'); assert.equal(tools.context().district,'Podzamcze'); assert.equal(markers.size,1);
});

test('municipality searches the whole register even with a different previous city and more than a page of namesakes', async () => {
  const calls = [];
  const {tools} = setup(async path => {
    const req = Object.fromEntries(new URLSearchParams(path.split('?')[1]));
    calls.push(req);
    if (req.q === 'Wrocław') return knownCity(path);
    const village = {name:'Nowa Wieś',kind:'locality',province:'28',lat:54.04,lon:19.68,municipality:'Pasłęk',county:'elbląski',id:'65555'};
    if (req.municipality === 'Pasłęk') return {total:1,items:[village]};
    if (req.municipality) return {total:0,items:[]};
    return {total:140,items:Array.from({length:15},(_,i)=>({...village,id:String(i+1),municipality:'Gmina '+i}))};
  });
  await tools.execute('show_place',{place:'Wrocław'});
  await assert.rejects(tools.resolveNamedPlace('Nowa Wieś',{kind:'locality'}),/140.*pierwsze 15.*nazwy gminy.*całym rejestrze/);
  const target = await tools.execute('show_place',{place:'Nowa Wieś',municipality:'Pasłęk',refresh:true});
  assert.equal(target.kind,'locality'); assert.equal(target.municipality,'Pasłęk'); assert.equal(target.county,'elbląski');
  assert.equal(calls.at(-1).city,undefined); assert.equal(calls.at(-1).municipality,'Pasłęk'); assert.equal(calls.at(-1).refresh,'true');
  await assert.rejects(tools.resolveNamedPlace('Nowa Wieś',{municipality:'Inna'}),/Nie znaleziono.*w gminie Inna/);
  assert.equal(calls.at(-1).municipality,'Inna');
});

test('subsequent catalogue pages reuse canonical filters, original province and snapshot without touching station services', async () => {
  const calls = [];
  const {tools,window} = setup(async (path, body) => {
    calls.push({path,body});
    if (path === '/hydro?kind=stations') return {status:'ready'};
    if (path.startsWith('/places/search?')) return {total:1,items:[{kind:'city',name:'Warszawa',lat:52.23,lon:21.03,province:'14'}]};
    if (body.q === 'w Warszawie') return {items:[],total:0};
    return {items:[{...hydro,ref:'hydro_station:imgw:'+(body.cursor ? '2' : '1')}],total:2,
      next_cursor:body.cursor ? null : 'signed.next',as_of:asOf};
  });
  await window.WiciAssistantMapHost.setProvince('14');
  const first = await tools.execute('search_objects',{kind:'hydro_station',query:'w Warszawie'});
  assert.equal(first.next_cursor,'signed.next');
  const exactFilters = calls.at(-1).body;
  calls.length=0;
  await window.WiciAssistantMapHost.setProvince('12');
  await assert.rejects(tools.execute('search_objects',{cursor:first.next_cursor,query:'inna rzeka'}),/innych filtrów/);
  const second = await tools.execute('search_objects',{cursor:first.next_cursor});
  assert.equal(calls.length,1); assert.equal(calls[0].path,'/workspace/query');
  assert.deepEqual({...calls[0].body},{...exactFilters,cursor:first.next_cursor});
  assert.equal(second.province,'14'); assert.equal(second.query,'Warszawa'); assert.equal(second.source_status,'ready');
  assert.equal(second.next_cursor,null); assert.equal(second.more,false);
  assert.notEqual(first.items[0].ref,second.items[0].ref);
  tools.reset(); await assert.rejects(tools.execute('search_objects',{cursor:first.next_cursor}),/bieżącej rozmowie/);
});

test('expired server snapshot is surfaced without silently relaunching page one', async () => {
  const paths = [];
  const {tools} = setup(async (path,body) => {
    paths.push(path);
    if (body.cursor) throw Object.assign(new Error('Dane zmieniły się; odśwież cały wynik'),{status:409});
    return {total:20,items:[hydro],next_cursor:'dated'};
  });
  await tools.execute('search_objects',{query:''});
  await assert.rejects(tools.execute('search_objects',{cursor:'dated'}),/Dane zmieniły/);
  await assert.rejects(tools.execute('search_objects',{cursor:'dated'}),/bieżącej rozmowie/);
  assert.deepEqual(paths,['/workspace/query','/workspace/query']);
});

test('open_view resolves current navigation tabs and rejects disabled, hidden or unknown IDs', async () => {
  const {tools,tabs} = setup();
  const tab = {dataset:{view:'added-today'},getAttribute:()=>null,closest:()=>null};
  tabs.push(tab);
  assert.equal((await tools.execute('open_view',{view:'added-today'})).view,'added-today');
  await tools.execute('open_view',{view:'situation'});
  tab.disabled=true;
  await assert.rejects(tools.execute('open_view',{view:'added-today'}),/Brak dostępnej zakładki/);
  tab.disabled=false; tab.closest=()=>({});
  await assert.rejects(tools.execute('open_view',{view:'added-today'}),/Brak dostępnej zakładki/);
  await assert.rejects(tools.execute('open_view',{view:'unknown'}),/Brak dostępnej zakładki/);
  assert.equal(tools.context().view,'situation');
});
