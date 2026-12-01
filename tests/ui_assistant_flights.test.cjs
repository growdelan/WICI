'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function harness() {
  let now = Date.parse('2026-02-13T10:00:00Z'), filter, pending, popup;
  const items = [];
  class Clock extends Date {static now() {return now;}}
  const bounds = {getCenter:() => ({lat:52, lng:20}), contains:([lat,lon]) => lat >= 51 && lat <= 54 && lon >= 18 && lon <= 23};
  const map = {getBounds:() => bounds, getZoom:() => 6, getCenter:bounds.getCenter, setView(){},
    distance:(center,[lat,lon]) => 100000 * Math.hypot(center.lat - lat, center.lng - lon)};
  const marker = item => ({aircraft:item,getLatLng:() => [item.latitude,item.longitude],openPopup(){}});
  const window = {
    WiciAircraft:{
      mapForAssistant:() => map,
      filterForAssistant:fn => {filter = fn;},
      openItemForAssistant:() => popup,
      snapshotForAssistant:async () => {if (pending) await pending; return {status:'ready',items};},
      markerForAssistant:hex => {const item = items.find(row => row.hex === hex); return item && (!filter || filter(item)) ? marker(item) : null;}
    },
    WiciRegion:{contains:(lat,lon) => lon <= 20.25, bounds:() => bounds, code:() => '14'}
  };
  vm.runInNewContext(fs.readFileSync('src/wici/static/js/assistant-flights.js','utf8'), {window, Date:Clock});
  const row = (hex,id,delta,other = {}) => ({hex,id, registration:'SP-LAB', military:false, type_code:'E190', latitude:52,
    longitude:20 + delta, position_at:new Date(now - 2000).toISOString(),altitude_m:5000, speed_kmh:700,...other});
  return {api:window.WiciAssistantFlights, items,row, select:item => {popup = item;},
    refresh:() => items.forEach(item => filter?.(item)),
    later:ms => {now += ms;}, now:() => now, hold:promise => {pending = promise;}};
}

test('spatial scope returns recognized passenger flights, with distance, units, age and bounded stable references', async () => {
  const h = harness();
  h.items.push(h.row('abc001','LOT105',.2), h.row('abc002','LOT102',.05), h.row('abc003','LOT106',.6),
    h.row('abc004','LOT999',0,{military:true}), h.row('abc005','PRV123',0), h.row('abc006','RYR124',0),
    h.row('abc007','LOT721',0,{type_code:'UNKNOWN'}), h.row('abc008','LOT123',0,{military:undefined}),
    h.row('abc009','LOT333',0,{position_at:new Date(h.now() - 150000).toISOString()}));
  const result = await h.api.list({scope:'region', limit:1});
  assert.equal(result.total, 2);
  assert.equal(result.flights.length, 1);
  const closest = result.flights[0];
  assert.equal(closest.callsign, 'LOT102');assert.equal(closest.age_seconds, 2);assert.equal(closest.distance_km, 5);
  assert.ok(!('hex' in closest));
  assert.equal((await h.api.list({scope:'viewport'})).flights[0].ref, closest.ref);
  assert.equal((await h.api.control({action:'focus',ref:'abc002'})).ok, false);
  assert.equal((await h.api.control({action:'details',ref:closest.ref})).altitude_m, 5000);
  assert.equal((await h.api.control({action:'details'})).ref, closest.ref);
  assert.equal(h.api.context().selected_ref, closest.ref);
});

test('a changed identity or a long gap invalidates old selection including after later reacquisition', async () => {
  const h = harness(), item = h.row('abc002','LOT102',.05);
  h.items.push(item);
  const first = (await h.api.list()).flights[0].ref;
  item.military = true; h.refresh(); item.military = false;
  assert.equal((await h.api.control({action:'details',ref:first})).ok, false);
  const second = (await h.api.list()).flights[0].ref;
  assert.notEqual(first, second);
  h.later(180000); item.position_at = new Date(h.now() - 2000).toISOString(); h.refresh();
  assert.equal((await h.api.control({action:'details',ref:second})).ok, false);
  const third = (await h.api.list()).flights[0].ref;
  assert.notEqual(second, third);
  item.id = 'LOT204'; h.refresh();
  assert.equal((await h.api.control({action:'details',ref:third})).ok, false);
});

test('a manually opened civil flight supplies context without carrying over the next callsign on its marker', async () => {
  const h = harness(), item = h.row('abc002','LOT102',.05);
  h.items.push(item); h.select(item);
  assert.equal(h.api.context().callsign, item.id);
  assert.equal((await h.api.control({action:'details'})).altitude_m, 5000);
  item.id = 'LOT204';
  assert.equal(h.api.context().selected_ref, null);
  assert.equal((await h.api.control({action:'details'})).ok, false);
  h.select(h.row('abc003','GOV987',.05,{military:true}));
  assert.equal(h.api.context().selected_ref, null);
});

test('session reset invalidates in-flight searches and actions without reusing previous tokens', async () => {
  const h = harness();h.items.push(h.row('abc002','LOT102',.05));
  const ref = (await h.api.list()).flights[0].ref;
  let finish;
  h.hold(new Promise(resolve => {finish = resolve;}));
  const control = h.api.control({action:'details',ref}), list = h.api.list();
  h.api.reset(); finish();
  assert.equal((await control).ok, false);assert.equal((await list).ok, false);
  assert.equal((await h.api.control({action:'details',ref})).ok, false);
  assert.notEqual((await h.api.list()).flights[0].ref, ref);
});

test('a new utterance cancels an outstanding action and preserves the selected result', async () => {
  const h = harness();h.items.push(h.row('abc002','LOT102',.05));
  const ref = (await h.api.list()).flights[0].ref;
  assert.equal((await h.api.control({action:'focus',ref})).ok, true);
  let release;
  h.hold(new Promise(resolve => {release = resolve;}));
  const pending = h.api.control({action:'follow',ref});
  h.api.invalidatePending(); release();
  assert.equal((await pending).ok, false);
  assert.equal((await h.api.control({action:'details'})).ref, ref);
});
