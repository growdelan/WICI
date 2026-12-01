'use strict';

window.WiciAssistantFlights = (() => {
  // A deliberately partial local index of passenger airlines. The public feed
  // has no timetables. A matching callsign alone cannot establish the operator.
  // ICAO operator codes: FAA Order JO 7340.2, chapter 3.
  const operators = new Map([
    ['LOT', ['LOT', /^SP-L[A-Z]{2}$/]],
    ['RYR', ['Ryanair', /^EI-[A-Z]{3}$/]],
    ['RYS', ['Buzz', /^SP-R[A-Z]{2}$/]],
    ['MAY', ['Malta Air', /^9H-[A-Z]{3}$/]],
    ['WZZ', ['Wizz Air', /^HA-L[A-Z]{2}$/]],
    ['WMT', ['Wizz Air Malta', /^9H-W[A-Z]{2}$/]],
    ['DLH', ['Lufthansa', /^D-A[A-Z]{3}$/]],
    ['SWR', ['Swiss', /^HB-[IJ][A-Z]{2}$/]],
    ['AUA', ['Austrian Airlines', /^OE-L[A-Z]{2}$/]],
    ['KLM', ['KLM', /^PH-[A-Z]{3}$/]],
    ['AFR', ['Air France', /^F-[GH][A-Z]{3}$/]],
    ['BAW', ['British Airways', /^G-[A-Z]{4}$/]],
    ['THY', ['Turkish Airlines', /^TC-[A-Z]{3}$/]],
    ['FIN', ['Finnair', /^OH-[A-Z]{3}$/]],
  ]);
  const airliners = new Set(('AT72 AT75 AT76 DH8D E170 E190 E195 E290 E295 E75L E75S ' +
    'BCS1 BCS3 A318 A319 A320 A321 A19N A20N A21N A332 A333 A339 A343 A346 A359 A35K A388 ' +
    'B737 B738 B739 B38M B39M B744 B748 B752 B753 B763 B764 B772 B773 B77W B788 B789 B78X').split(' '));
  const cameraActions = new Set(['camera_external', 'camera_first_person', 'zoom_in', 'zoom_out']);
  const replayActions = new Set(['replay_play', 'replay_pause', 'replay_route', 'replay_follow', 'replay_focus', 'replay_seek']);
  const maxAge = 120000;
  let nextRef = 1, generation = 0, selected = null;
  let references = new Map(), byHex = new Map(), listed = new Set();

  function eligible(item, now = Date.now()) {
    if (!item || item.military !== false || !/^[0-9a-f]{6}$/.test(item.hex) || !airliners.has(item.type_code)) return false;
    const match = /^([A-Z]{3})[0-9][A-Z0-9]{0,3}$/.exec(item.id);
    const operator = match && operators.get(match[1]);
    if (!operator || !operator[1].test(item.registration)) return false;
    const age = now - Date.parse(item.position_at);
    return age >= 0 && age <= maxAge && Number.isFinite(item.latitude) && Number.isFinite(item.longitude);
  }

  // Never reuse a result token for a different callsign, airframe or a new
  // observation after a long gap, even if the source recycles an identifier.
  function matches(record, item) {
    if (!record || record.expired || !item || item.hex !== record.hex) return false;
    const time = Date.parse(item.position_at);
    if (!eligible(item) || record.id !== item.id || record.registration !== item.registration ||
        record.type !== item.type_code || time - record.lastSeen > maxAge) {
      record.expired = true;
      return false;
    }
    if (time < record.lastSeen) return false;
    record.lastSeen = time;
    return true;
  }
  function remember(item) {
    const existing = byHex.get(item.hex);
    if (matches(existing, item)) return existing;
    const record = {ref:`flight-${nextRef++}`, hex:item.hex, id:item.id, type:item.type_code,
      registration:item.registration, lastSeen:Date.parse(item.position_at)};
    return record;
  }
  function currentSelection() {
    const item = window.WiciAircraft?.openItemForAssistant?.();
    if (!item) return selected;
    if (!eligible(item)) return null;
    if (selected?.hex === item.hex && !matches(selected, item)) return null;
    const record = remember(item);
    if (selected && !listed.has(selected.ref)) {
      references.delete(selected.ref); byHex.delete(selected.hex);
    }
    selected = record;
    references.set(record.ref, record); byHex.set(record.hex, record);
    return record;
  }
  function summary(item, record) {
    return {ref:record.ref, callsign:item.id, operator:operators.get(item.id.slice(0, 3))[0],
      aircraft_type:item.type_code, altitude_m:item.altitude_m, speed_kmh:item.speed_kmh,
      position_at:item.position_at, age_seconds:Math.floor((Date.now() - Date.parse(item.position_at)) / 1000)};
  }

  function areaFor(map, {scope = 'viewport', center, radius_km}) {
    const region = window.WiciRegion;
    if (scope === 'radius') {
      if (!Number.isFinite(radius_km) || radius_km < 1 || radius_km > 300) throw Error('Podaj promień od 1 do 300 km.');
      if (center && (!Number.isFinite(center.lat) || !Number.isFinite(center.lon) ||
          Math.abs(center.lat) > 90 || Math.abs(center.lon) > 180)) throw Error('Nie udało się rozpoznać środka obszaru.');
      const origin = center ? L.latLng(center.lat, center.lon) : map.getCenter();
      map.fitBounds(origin.toBounds(radius_km * 2000), {padding:[16,16], maxZoom:13, animate:false});
      return {origin, includes:(point) => map.distance(origin, point) <= radius_km * 1000};
    }
    if (scope !== 'viewport' && scope !== 'region') throw Error('Nieznany zakres wyszukiwania lotów.');
    const bounds = scope === 'viewport' ? map.getBounds() : region?.bounds();
    return {origin:bounds?.getCenter() || map.getCenter(), includes:(point) =>
      (!bounds || bounds.contains(point)) && (!region || region.contains(point[0], point[1]))};
  }

  async function list(options = {}) {
    try {
      const atlas = window.WiciAircraft, map = atlas?.mapForAssistant();
      if (!map) throw Error('Mapa lotnicza nie jest jeszcze gotowa.');
      const limit = options.limit ?? 8;
      if (!Number.isInteger(limit) || limit < 1 || limit > 15) throw Error('Wybierz od 1 do 15 wyników.');
      const run = ++generation;
      exitViews();
      if (options.scope === 'radius' && window.WiciRegion?.code()) {
        await window.WiciAssistantMapHost.setProvince('', false);
        if (run !== generation) throw Error('Wyszukiwanie zostało zastąpione.');
      }
      const area = areaFor(map, options);
      const inArea = item => area.includes([item.latitude, item.longitude]);
      atlas.filterForAssistant(item => {
        matches(byHex.get(item.hex), item);
        return eligible(item) && inArea(item);
      });
      const snapshot = await atlas.snapshotForAssistant({enable:true});
      if (run !== generation) throw Error('Wyszukiwanie zostało zastąpione.');
      const rows = snapshot.items.filter(item => eligible(item) && inArea(item)).map(item =>
        ({item, distance:map.distance(area.origin, [item.latitude,item.longitude])}));
      rows.sort((a,b) => a.distance - b.distance || a.item.id.localeCompare(b.item.id) || a.item.hex.localeCompare(b.item.hex));
      const keep = new Map(), flights = [];
      if (selected && !selected.expired) keep.set(selected.ref, selected);
      for (const {item, distance} of rows.slice(0, limit)) {
        const record = remember(item);
        keep.set(record.ref, record);
        flights.push({...summary(item, record), distance_km:Math.round(distance / 100) / 10});
      }
      references = keep;
      byHex = new Map(Array.from(references.values(), record => [record.hex, record]));
      listed = new Set(flights.map(item => item.ref));
      return {ok:true, source:'adsb.fi', total:rows.length, flights,
        message:'Rozpoznane rejsy linii pasażerskich, od najbliższego względem środka obszaru.'};
    } catch (error) {
      return {ok:false, message:error.message};
    }
  }

  function exitViews() {
    const vehicle = window.WiciAircraft3D, lookup = window.WiciAircraftReplay, replay = window.WiciFlightReplay;
    let closed = false;
    if (vehicle?.assistantSelection()) {vehicle.close(); closed = true;}
    if (lookup?.assistantState()) {lookup.close(); closed = true;}
    if (replay?.assistantSelection()) {replay.close(); closed = true;}
    return closed;
  }

  async function control({action, ref, center, offset_seconds} = {}) {
    try {
      if (action === 'back') {
        if (!exitViews()) throw Error('Widok lotu asystenta jest już zamknięty.');
        return {ok:true, message:'Powrót do mapy.'};
      }
      const historical = replayActions.has(action);
      const record = ref ? references.get(ref) : historical ? selected : currentSelection();
      if (!record) throw Error('Najpierw wybierz rejs z wyników wyszukiwania.');
      const vehicle = window.WiciAircraft3D, lookup = window.WiciAircraftReplay, replay = window.WiciFlightReplay;
      if (historical) {
        if (replay?.assistantSelection() !== record.ref) throw Error('Odtwórz zapis tego rejsu, aby kontrolować odtwarzacz.');
        return {ok:true, ref:record.ref, ...replay.assistantControl(action, {center, offset_seconds})};
      }
      const atlas = window.WiciAircraft, run = generation;
      const snapshot = await atlas.snapshotForAssistant();
      if (run !== generation) throw Error('Wybór rejsu uległ zmianie.');
      const item = snapshot.items.find(candidate => candidate.hex === record.hex);
      if (!matches(record, item)) throw Error('Brak aktualnego potwierdzenia wybranego rejsu. Wyszukaj loty ponownie.');
      const result = summary(item, record);
      if (action === 'replay_collect') {
        const status = await lookup.assistantCollect(record.ref, () => run === generation);
        if (run !== generation) throw Error('Wybór rejsu uległ zmianie.');
        return {ok:true, ...result, replay_status:status};
      }
      if (cameraActions.has(action)) {
        if (vehicle?.assistantSelection() !== item.hex) throw Error('Najpierw włącz podążanie w 3D za tym rejsem.');
        return {ok:true, ...result, ...vehicle.assistantCamera(action)};
      }
      if (!['details','focus','follow','replay'].includes(action)) throw Error('Nieznana czynność dla rejsu.');
      const marker = atlas.markerForAssistant(item.hex);
      if (!marker) throw Error('Wybrany rejs jest poza obszarem wyszukiwania. Wyszukaj loty ponownie.');
      if (action === 'follow' && (Date.now() - Date.parse(item.position_at) > 30000 || !Number.isFinite(item.altitude_m))) {
        throw Error('Podążanie w 3D wymaga pozycji z ostatnich 30 sekund i wysokości.');
      }
      exitViews();
      const map = atlas.mapForAssistant();
      map.setView(marker.getLatLng(), Math.max(9, map.getZoom()), {animate:false});
      marker.openPopup();
      selected = record;
      if (action === 'follow') {
        await vehicle.open(item, snapshot, marker.getElement(), marker.getPopup(), {acceptFlight:report => matches(record, report)});
        if (run !== generation) throw Error('Polecenie zostało zastąpione.');
        if (vehicle.assistantSelection() !== item.hex ||
            document.getElementById('aircraft3d-dialog').dataset.state === 'error') throw Error('Nie udało się otworzyć śledzenia 3D.');
      }
      if (action === 'replay') {
        await lookup.open(item.hex, item.id, marker.getElement(), false, record.ref, () => run === generation);
        if (run !== generation) throw Error('Polecenie zostało zastąpione.');
        const state = lookup.assistantState();
        if (state?.ref === record.ref) return {ok:true, ...result, replay_status:state.status};
        if (replay?.assistantSelection() !== record.ref) throw Error('Nie udało się otworzyć odtwarzacza wybranego rejsu.');
        return {ok:true, ...result, replay_status:document.getElementById('flight-replay-dialog').dataset.state};
      }
      return {ok:true, ...result};
    } catch (error) {
      return {ok:false, message:error.message};
    }
  }

  function reset() {
    generation++;
    references.clear(); byHex.clear(); listed.clear(); selected = null;
    exitViews();
    window.WiciAircraft?.filterForAssistant(null);
  }
  function context() {
    const ref = window.WiciFlightReplay?.assistantSelection() || window.WiciAircraftReplay?.assistantState()?.ref;
    if (ref) return {view:'replay', selected_ref:ref, callsign:references.get(ref)?.id || null};
    const record = currentSelection();
    const item = record && window.WiciAircraft?.markerForAssistant(record.hex)?.aircraft;
    const current = item && matches(record, item);
    return {view:window.WiciAircraft3D?.assistantSelection() ? 'follow' : 'map',
      selected_ref:current ? record.ref : null, callsign:current ? record.id : null};
  }
  function invalidatePending() {
    generation++;
  }
  function hide() {
    const control = document.getElementById('aircraft-enabled');
    if (control.checked) {
      control.checked = false;
      control.dispatchEvent(new Event('change', {bubbles:true}));
    }
    reset();
    return {ok:true, layer:'aircraft', enabled:false};
  }
  return {list, control, reset, hide, exitViews, context, invalidatePending};
})();
