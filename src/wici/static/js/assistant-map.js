'use strict';

window.WiciAssistantMap = (() => {
  const host = () => window.WiciAssistantMapHost;
  const layers = {
    communications: 'communications-enabled', water_stations: 'hydro-stations', hydro_warnings: 'hydro-warnings',
    air_quality: 'gios-enabled', rain_radar: 'radar-enabled', rain: 'weather-rain', wind: 'weather-wind',
    lightning: 'lightning-enabled', floods: 'gfm-enabled', fire_risk: 'effis-enabled', fires: 'fires-enabled',
    traffic: 'traffic-enabled', road_incidents: 'gddkia-enabled', buses: 'buses-enabled', trains: 'trains-enabled',
  };
  const sources = {communication: ['imgw_meteo', 'rso', 'rcb'], hydro_station: ['imgw'], air_quality_station: ['gios'], area: ['prg']};
  const sourceNames = {imgw_meteo: 'IMGW', imgw: 'IMGW', rso: 'RSO', rcb: 'RCB', gios: 'GIOŚ', prg: 'GUGiK PRG'};
  const refTypes = [
    [/^hydro_station:imgw:[a-zA-Z0-9_-]{1,80}$/, 'hydro_station'],
    [/^air_quality_station:gios:[0-9]{1,15}$/, 'air_quality_station'],
    [/^communication:[0-9]{1,15}$/, 'communication'], [/^area:prg:(?:\d{2}|\d{4})$/, 'area'],
  ];
  const normalize = value => String(value ?? '').toLocaleLowerCase('pl').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replaceAll('ł', 'l').replace(/[-.,]/g, ' ').replace(/\s+/g, ' ').trim();
  function placeKey(value) {
    // PRG supplies nominative names. Normalize the administrative noun and
    // adjective in common spoken forms such as „w powiecie kłodzkim”.
    return normalize(value).replace(/^(?:we?|do|nad|pod|na|okolice|okolica) /, '')
      .replace(/^(?:wojewodztw(?:ie|a|o)|woj|powi(?:at|atu|ecie)|miasto|m st|m) /, '')
      .replace(/(sk|ck)(?:ie|iego|im|i|a|iej|ich)$/, '$1');
  }
  // Approximate map centers for the public passenger terminals (WAW, KRK and GDN).
  const airports = [
    {name: 'Lotnisko Chopina w Warszawie', code: 'WAW', lat: 52.17, lon: 20.97, province: '14',
      aliases: ['waw','okecie','okeciu','okecia','chopina','chopina w warszawie','warszawa chopina','w warszawie']},
    {name: 'Kraków-Balice', code: 'KRK', lat: 50.07, lon: 19.80, province: '12',
      aliases: ['krk','balice','balicach','balic','krakow balice','krakowie balicach','w krakowie']},
    {name: 'Port Lotniczy Gdańsk im. Lecha Wałęsy', code: 'GDN', lat: 54.38, lon: 18.47, province: '22',
      aliases: ['gdn','rebiechowo','rebiechowie','rebiechowa','gdansk rebiechowo','lecha walesy','w gdansku']},
  ];
  const regionAliases = new Map([
    ['dolny slask','02'], ['dolnego slaska','02'], ['dolnym slasku','02'],
    ['malopolska','12'], ['malopolsce','12'], ['malopolski','12'], ['malopolske','12'],
    ['mazowsze','14'], ['mazowszu','14'], ['mazowsza','14'],
    ['wielkopolska','30'], ['wielkopolsce','30'], ['wielkopolski','30'], ['wielkopolske','30'],
    ['podkarpacie','18'], ['podkarpaciu','18'], ['podkarpacia','18'],
  ]);
  function localPlace(place) {
    const raw = String(place ?? '').trim();
    if (!raw || raw.length > 120) throw new Error('Podaj nazwę miejscowości, powiatu lub województwa w Polsce.');
    const key = placeKey(raw), geometries = host().geometries;
    const country = ['polsk','polske','polsce','cala polsk','cala polske','pl'].includes(key);
    const prefix = normalize(raw).replace(/^(?:we?|do|na) /, '');
    const provinceOnly = /^(?:woj\b|wojewodztw)/.test(prefix), countyOnly = /^powi(?:at|ecie)/.test(prefix);
    const airportName = prefix.replace(/^(?:lotnisk(?:o|a|u|iem)|port(?:u|em)? lotnicz(?:y|ego|ym))(?: im)?(?: |$)/, '');
    if (!airportName) throw new Error('Które lotnisko? Podaj nazwę lub kod, np. WAW, KRK albo GDN.');
    const airportLocality = airportName !== prefix ? airportName.replace(/^(?:we?|do|na) /, '') : airportName;
    const airport = airports.find(item => item.aliases.includes(airportName) || item.aliases.includes(airportLocality) || normalize(item.name) === prefix);
    if (airport) return {name: airport.name, code: airport.code, lat: airport.lat, lon: airport.lon, province: airport.province, kind: 'airport'};
    const regionCode = regionAliases.get(prefix);
    const matches = [];
    for (const [code, feature] of geometries) {
      if (code === 'PL') {
        if (country) matches.push({code, feature, name: 'Polska', kind: 'country'});
        continue;
      }
      if ((provinceOnly && code.length !== 2) || (countyOnly && code.length !== 4)) continue;
      const name = feature.properties.name;
      // City counties share their city's name. Only an explicit county request
      // or PRG code selects the polygon; a city request uses a locality point.
      if (code.length === 4 && !countyOnly && raw !== code) continue;
      if (raw === code || regionCode === code || placeKey(name) === key) {
        matches.push({code, feature, name, kind: code.length === 2 ? 'province' : 'county'});
      }
    }
    if (!countyOnly && matches.some(m => m.kind === 'province')) {
      const province = matches.find(m => m.kind === 'province'); matches.splice(0, matches.length, province);
    }
    if (matches.length > 1) throw new Error('Nazwa jest niejednoznaczna. Wybierz kod PRG: ' +
      matches.map(m => m.name + ' (' + (geometries.get(m.code.slice(0,2))?.properties.name || '') + ', ' + m.code + ')').join(', '));
    if (!matches.length) return null;
    const {name, kind, code, feature} = matches[0], center = host().featureBounds(feature).getCenter();
    return {name, kind, code, lat: center.lat, lon: center.lng, province: code === 'PL' ? '' : code.slice(0, 2)};
  }
  function resolvePlace(place) {
    const local = localPlace(place);
    if (!local) throw new Error('Brak takiego obszaru PRG lub lotniska.');
    return local;
  }
  const districtPrefix = /^(?:dzielnic(?:a|y|ę|e|ą)|osiedl(?:e|a|u|em))(?=\s|$)\s*/iu;
  function stripPreposition(text) {return text.replace(/^(?:we?|do|na)\s+/iu, '').trim();}
  function cityName(text) {
    return stripPreposition(text).replace(/^(?:mieście|miasta|miasto)\s+/iu, '');
  }
  function isKnownCity(name) {
    if (activePlace?.city && normalize(activePlace.city) === normalize(cityName(name))) return true;
    for (const [code, feature] of host().geometries) {
      if (code.length === 4 && Number(code.slice(2)) >= 60 && placeKey(feature.properties.name) === placeKey(name)) return true;
    }
    return false;
  }
  function placeParts(spoken) {
    const text = stripPreposition(spoken);
    const district = districtPrefix.test(text);
    if (!text.replace(districtPrefix, '')) throw new Error('Podaj nazwę dzielnicy lub osiedla.');
    // Preserve the registered name („Na Skarpie”, „Osiedle Leśne”). The PRNG
    // tries its exact and inflected forms before stripping descriptive prefixes.
    const inCity = /^(.+?)\s+(?:we?|na terenie miasta)\s+(.+)$/iu.exec(spoken);
    if (inCity) return {name: inCity[1], city: cityName(inCity[2]), district: true};
    // Accept both „Podzamcze, Wałbrzych” and „Wałbrzych – dzielnica Podzamcze”.
    const pair = spoken.split(/\s*[,–—]\s*|\s+-\s+/u);
    if (pair.length === 2 && pair.every(Boolean)) {
      const [first, second] = pair;
      if (isKnownCity(first) || districtPrefix.test(second)) return {name: second, city: cityName(first), district: true};
      if (isKnownCity(second) || districtPrefix.test(first)) return {name: first, city: cityName(second), district: true};
      return {name: first, city: cityName(second), district: true, reverse: {name: second, city: cityName(first)}};
    }
    const parts = text.split(/\s+/u);
    for (let i = 1; i < parts.length; i++) {
      const first = parts.slice(0, i).join(' '), second = parts.slice(i).join(' ');
      if (isKnownCity(first)) return {name: second, city: cityName(first), district: true};
      if (isKnownCity(second) && !district) return {name: first, city: cityName(second), district: true};
    }
    return {name: spoken, district};
  }
  async function searchPlaces(name, city, kind, refresh, municipality) {
    const params = new URLSearchParams({q: name, kind});
    if (city) params.set('city', city);
    if (municipality) params.set('municipality', municipality.trim());
    if (refresh) params.set('refresh', 'true');
    const result = await host().api('/places/search?' + params);
    const origin = {source: result.source || 'GUGiK PRNG', lookup: result.lookup || 'local', warning: result.warning || null,
      suggestions: result.suggestions || []};
    const items = result.items || [];
    if ((result.total ?? items.length) > 1 || items.length > 1) {
      const labels = items.map(item =>
        [item.name, item.city !== item.name && item.city, item.municipality && 'gm. ' + item.municipality,
          item.county && 'pow. ' + item.county, item.province_name,
          item.id && (['street','address'].includes(kind) ? item.id : 'PRNG ' + item.id)].filter(Boolean).join(', '));
      const total = result.total ?? items.length;
      const more = total > items.length ? ' Pokazano pierwsze ' + items.length + ' wyników. Podanie nazwy gminy zawęzi wyszukiwanie w całym rejestrze.' : '';
      throw new Error('Nazwa jest niejednoznaczna. Doprecyzuj miasto lub gminę. Liczba dopasowań: ' +
        total + '.' + more + ' Warianty: ' + labels.join('; ') + (origin.warning ? ' ' + origin.warning : ''));
    }
    const item = items[0];
    if (!item) return {origin, place: null};
    if (!['city','district','locality','street','address'].includes(item.kind) || !item.name || !Number.isFinite(item.lat) ||
        !Number.isFinite(item.lon) || !/^\d{2}$/.test(item.province) || (kind !== 'auto' && kind !== item.kind)) {
      throw new Error('Brak poprawnego położenia dla podanego miejsca.');
    }
    return {origin, place: {...origin, id: item.id, name: item.name, city: item.kind === 'city' ? item.name : item.city || null,
      kind: item.kind, province: item.province, municipality: item.municipality || null, county: item.county || null, lat: item.lat, lon: item.lon}};
  }
  function noPlace(message, {source, lookup, warning, suggestions}) {
    const checked = lookup === 'online' ? 'Sprawdzono aktualny rejestr' : 'Sprawdzono lokalny rejestr';
    const hint = suggestions?.length ? ' Zapytaj o podobną nazwę z lokalnego rejestru: ' + suggestions.join(', ') + '.' : '';
    return new Error(message + ' ' + checked + ' (' + source + ').' + hint + (warning ? ' ' + warning : ''));
  }
  async function resolveNamedPlace(place, {city, municipality, kind = 'auto', refresh = false} = {}) {
    const raw = typeof place === 'string' ? place.trim() : '';
    const invalidScope = [city, municipality].some(value => value !== undefined && (typeof value !== 'string' || !value.trim() || value.length > 120));
    if (!raw || raw.length > 120 || invalidScope || typeof refresh !== 'boolean' || !['auto','city','district','locality','street','address'].includes(kind)) throw new Error('Podaj nazwę miejsca i poprawny rodzaj lokalizacji.');
    if (kind === 'auto' && /^(?:miasto|mieście|miasta)\s+/iu.test(stripPreposition(raw))) kind = 'city';
    const identifier = /^PRNG[:\s]+(\d+)$/iu.exec(raw);
    if (identifier) {
      const result = await searchPlaces(identifier[1], city, kind, refresh, municipality);
      if (result.place) return result.place;
      throw noPlace('Nie znaleziono miejsca o tym identyfikatorze PRNG.', result.origin);
    }
    if (kind === 'auto' && !city && !municipality) {
      const area = localPlace(raw);
      if (area) return {...area, lookup: 'local', warning: null,
        source: area.kind === 'airport' ? 'Lokalny wykaz terminali pasażerskich' : 'GUGiK PRG'};
      if (isKnownCity(raw)) kind = 'city';
    }
    const parsed = ['city','locality'].includes(kind) ? {name: raw} : placeParts(raw);
    const requestedCity = city ? cityName(city) : parsed.city;
    const district = kind === 'district' || (kind === 'auto' && Boolean(parsed.district || requestedCity));
    const cityContext = activePlace?.province === host().province() ? activePlace.city : null;
    const scope = requestedCity || (!municipality && cityContext);
    if (kind === 'auto' && /\s\d+[a-z]?(?:[-/]\d+[a-z]?)?$/iu.test(parsed.name)) kind = 'address';
    if (kind === 'auto' && /^ul(?:\.|ic[aeęyą])\s/iu.test(parsed.name)) kind = 'street';
    if (kind === 'address' || kind === 'street') {
      if (!scope) throw new Error('W którym mieście szukać tej ulicy?');
      const result = await searchPlaces(parsed.name, scope, kind, refresh, municipality);
      if (result.place) return result.place;
      throw noPlace('Brak potwierdzenia ' + (kind === 'address' ? 'adresu' : 'ulicy') +
        ' „' + parsed.name + '” w miejscowości ' + scope + '.', result.origin);
    }
    if (scope && (district || kind === 'auto')) {
      const result = await searchPlaces(parsed.name, scope, 'district', refresh, municipality);
      if (result.place) return result.place;
      if (parsed.reverse && !city) {
        const alternate = await searchPlaces(parsed.reverse.name, parsed.reverse.city, 'district', refresh, municipality);
        if (alternate.place) return alternate.place;
      }
      if (district) {
        throw noPlace('Nie znaleziono dzielnicy lub osiedla „' + parsed.name + '” w mieście ' + scope + '.', result.origin);
      }
    }
    const result = await searchPlaces(parsed.name, requestedCity, district ? 'district' : kind, refresh, municipality);
    if (result.place) return result.place;
    const area = municipality ? ' w gminie ' + municipality : '';
    throw noPlace('Nie znaleziono miejsca „' + parsed.name + '”' + area + '.', result.origin);
  }
  const refType = ref => typeof ref === 'string' && refTypes.find(([pattern]) => pattern.test(ref))?.[1];
  function allowed(item) {
    return !!item && refType(item.ref) === item.type && Object.hasOwn(sources, item.type) && sources[item.type].includes(item.source_id);
  }
  function camera() {
    const map = host()?.map();
    if (!map) return null;
    const center = map.getCenter();
    return {lat: +center.lat.toFixed(5), lon: +center.lng.toFixed(5), zoom: map.getZoom()};
  }
  function context() {
    const app = host();
    if (!app) return {view: null, camera: null};
    const workspace = window.WiciWorkspace, analysis = app.view() === 'analysis' ? workspace?.getState() : null;
    let selection;
    if (analysis?.detailOpen) {
      selection = workspace.getSelectedObject?.() || workspace.getData()?.items?.find(i => i.ref === analysis.selectedRef);
      if (!selection && lastOpened?.ref === analysis.selectedRef) selection = lastOpened;
    } else if (app.view() === 'situation') selection = app.selectedCommunication?.();
    const time = analysis?.query?.time;
    const region = app.province();
    const offeredLayers = window.WiciAssistantCatalog?.discover().layers || [];
    return {view: app.view(), mode: app.mode() || null, publication_day: app.day(), camera: camera(),
      comparison: comparison?.context || null,
      city: activePlace?.province === region ? activePlace.city || null : null, district: activePlace?.province === region && activePlace.kind === 'district' ? activePlace.name : null,
      street_or_address: activePlace?.province === region && ['street','address'].includes(activePlace?.kind) ? activePlace.name : null,
      province: region || null, province_name: app.geometries.get(region)?.properties?.name || null,
      analysis_time: time ? {mode: time.mode, from: time.filter_range?.from || null, to: time.filter_range?.to || null, cursor_at: analysis.cursorAt || null} : null,
      layers: Object.keys(layers).filter(key => document.getElementById(layers[key])?.checked),
      publication_day: document.getElementById('selected-day')?.value || null,
      active_layers: offeredLayers.filter(layer => layer.enabled).map(({id, name}) => ({id, name})),
      selected_object: allowed(selection) ? {ref: selection.ref, label: selection.label, type: selection.type} : null};
  }
  const frames = [];
  const searchPages = new Map();
  let followedMap = null, suppressHistory = false, generation = 0, lastOpened = null;
  let activePlace = null, districtMarker = null;
  let comparison = null;
  function clearComparison() {
    if (!comparison) return;
    comparison.group.remove();
    comparison.legend.remove();
    comparison = null;
  }
  function showComparison(result, display, query) {
    clearComparison();
    const app = host(), map = app.map(), unit = result.unit;
    const rows = display === 'map' ? result.ranking : result.leaders;
    const values = result.ranking.map(r => r.value).filter(Number.isFinite);
    const low = Math.min(...values), high = Math.max(...values);
    const palette = ['#d4ece8','#a2d4c9','#62b2a1','#2c877c','#125b57'];
    const format = new Intl.NumberFormat('pl-PL', {maximumFractionDigits: 2});
    const group = window.L.layerGroup().addTo(map);
    for (const row of rows) {
      const feature = app.geometries.get(row.code);
      if (!feature) continue;
      const index = high === low ? 2 : Math.round((row.value - low) / (high - low) * (palette.length - 1));
      const label = document.createElement('span');
      label.textContent = row.name + ' · ' + (row.value === null ? 'brak danych' : format.format(row.value) + ' ' + unit);
      window.L.geoJSON(feature, {style:{color:'#345450', weight:1.3, fillOpacity:0.72,
        fillColor:row.value === null ? '#aab0b3' : palette[index]}})
        .bindTooltip(label, {sticky:true}).addTo(group);
    }
    const legend = window.L.control({position:'bottomleft'});
    legend.onAdd = () => {
      const el = document.createElement('section');
      el.className = 'assistant-comparison-key';
      const title = document.createElement('strong'), scale = document.createElement('div'), ramp = document.createElement('i');
      const info = document.createElement('small'), close = document.createElement('button');
      const operation = {count:'Liczba obserwacji', max:'Maksimum', min:'Minimum', mean:'Średnia'}[result.operation];
      const condition = {gt:'>', gte:'≥', lt:'<', lte:'≤'}[result.condition];
      title.textContent = operation + ' · ' + result.metric + (condition ? ' ' + condition + ' ' +
        format.format(result.threshold) + ' ' + result.threshold_unit : '');
      const details = document.createElement('span');
      const first = result.leaders;
      details.textContent = first.length ? first.map(row => row.name).join(', ') + ' · ' + format.format(first[0].value) + ' ' + unit : 'Brak lidera';
      if (display === 'map') {
        if (low === high) scale.append(format.format(low) + ' ' + unit);
        else scale.append('Od ' + format.format(low), ramp, 'do ' + format.format(high) + ' ' + unit);
        if (result.ranking.some(row => row.value === null)) scale.append(' · szary — brak danych');
      }
      info.textContent = result.source + ' · ' + new Date(result.as_of).toLocaleString('pl-PL', {timeZone:'Europe/Warsaw'});
      if (result.valid_at) info.append(' · prognoza na ' + new Date(result.valid_at).toLocaleString('pl-PL', {timeZone:'Europe/Warsaw'}));
      if (result.date) info.append(' · dzień publikacji ' + result.date);
      if (result.window_start && result.window_end) {
        const formatDate = value => new Date(value).toLocaleString('pl-PL', {timeZone:'Europe/Warsaw'});
        info.append(' · okres ' + formatDate(result.window_start) + ' – ' + formatDate(result.window_end));
      }
      const gaps = [];
      if (result.missing_values) gaps.push('brak pomiaru dla ' + result.missing_values + ' rekordów');
      if (result.unmapped) gaps.push('rekordy poza podziałem wojewódzkim (' + result.unmapped + ')');
      if (gaps.length) info.append(' · ' + gaps.join(' · '));
      close.type = 'button'; close.textContent = 'Zamknij'; close.onclick = clearComparison;
      el.append(title, details, scale, info, close);
      window.L.DomEvent.disableClickPropagation(el);
      return el;
    };
    legend.addTo(map);
    comparison = {group, legend, context:{...query, display, source:result.source, as_of:result.as_of}};
  }
  function selectPlace(place) {
    districtMarker?.remove();
    districtMarker = null;
    activePlace = place;
    if (!['district','street','address'].includes(place?.kind)) return;
    const label = document.createElement('span');
    label.textContent = place.city ? place.name + ' · ' + place.city : place.name;
    districtMarker = window.L.circleMarker([place.lat, place.lon], {
      pane: 'markerPane', radius: 5, weight: 2, color: '#ffffff', fillColor: '#146e68', fillOpacity: 1, interactive: false,
    }).bindTooltip(label, {permanent: true, direction: 'top', offset: [0,-5], className: 'assistant-place-label'}).addTo(host().map());
  }
  function invalidatePending() {generation++; suppressHistory = false;}
  function reset() {invalidatePending(); frames.length = 0; searchPages.clear(); lastOpened = null; selectPlace(null);}
  function check(run) {if (run !== generation) throw new Error('Zakończono sesję asystenta.');}
  async function openView(view, run) {
    await host().openView(view, () => check(run));
    check(run);
  }
  function remember() {
    if (suppressHistory) return;
    const frame = camera();
    if (!frame) return;
    frame.province = host().province();
    frame.place = activePlace?.province === frame.province ? activePlace : null;
    const previous = frames.at(-1);
    if (!previous || Object.keys(frame).some(key => frame[key] !== previous[key])) {
      frames.push(frame);
      if (frames.length > 30) frames.shift();
    }
  }
  function observeMap(map) {
    if (map === followedMap) return;
    followedMap = map;
    map.on('movestart', remember);
    map.on('moveend', () => {
      if (suppressHistory || !activePlace?.city) return;
      const center = map.getCenter();
      // Keep local pans/zoom in city context. For a distant frame, also honor
      // large municipal envelopes when PRG supplies a city-county geometry.
      if (map.distance(center, [activePlace.lat, activePlace.lon]) <= 25000) return;
      for (const [code, feature] of host().geometries) {
        if (code.length === 4 && Number(code.slice(2)) >= 60 && placeKey(feature.properties.name) === placeKey(activePlace.city)
            && host().featureBounds(feature).contains(center)) return;
      }
      selectPlace(null);
    });
  }
  function int(value, min, max, label) {
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(label + ' poza zakresem ' + min + '–' + max + '.');
    return value;
  }
  async function mapView(run) {
    const app = host();
    await openView(app.view() === 'analysis' ? 'analysis' : 'situation', run);
    if (app.view() === 'analysis') window.WiciWorkspace?.showMap?.();
    const map = app.map(); observeMap(map); return map;
  }
  async function showPlace(args, run) {
    const map = await mapView(run);
    const place = await resolveNamedPlace(args.place, args);
    check(run);
    const zoom = args.zoom == null ? null : int(args.zoom, 4, 18, 'Powiększenie');
    remember();
    suppressHistory = true;
    try {
      await host().setProvince(place.province, false); check(run);
      const defaultZoom = {airport: 13, city: 11, district: 15, locality: 13, street: 16, address: 18}[place.kind];
      if (zoom !== null || defaultZoom) {
        map.setView([place.lat, place.lon], zoom ?? defaultZoom, {animate: false});
      }
      else map.fitBounds(host().featureBounds(host().geometries.get(place.code)), {padding: [35, 55], maxZoom: place.kind === 'province' ? 9 : 12, animate: false});
      clearComparison();
      selectPlace(place);
    } finally { if (run === generation) suppressHistory = false; }
    return {place: place.name, kind: place.kind, id: place.id, municipality: place.municipality || null,
      county: place.county || null, source: place.source, lookup: place.lookup, warning: place.warning, ...context()};
  }
  async function move(args, run) {
    const map = await mapView(run), steps = int(args.steps ?? 1, 1, 3, 'Liczba kroków'), direction = args.direction;
    if (direction === 'back') {
      if (!frames.length) throw new Error('Brak poprzedniego kadru.');
      const frame = frames.pop(); suppressHistory = true;
      try {
        await host().setProvince(frame.province, false); check(run);
        map.setView([frame.lat, frame.lon], frame.zoom, {animate: false});
        clearComparison();
        selectPlace(frame.place);
      } finally { if (run === generation) suppressHistory = false; }
    } else if (['zoom_in','zoom_out'].includes(direction)) {
      map.setZoom(Math.max(4, Math.min(18, map.getZoom() + steps * (direction === 'zoom_in' ? 1 : -1))), {animate: false});
    } else {
      const vectors = {north:[0,-1], south:[0,1], west:[-1,0], east:[1,0]};
      if (!Object.hasOwn(vectors, direction)) throw new Error('Nieznany kierunek mapy.');
      const [x,y] = vectors[direction], size = map.getSize();
      map.panBy([x * size.x * steps / 3, y * size.y * steps / 3], {animate: false});
    }
    return context();
  }
  async function setLayer({layer, enabled}, run) {
    if (!Object.hasOwn(layers, layer) || typeof enabled !== 'boolean') throw new Error('Nieznana warstwa lub niepoprawny stan.');
    await openView('situation', run);
    const control = document.getElementById(layers[layer]);
    if (!control || control.disabled) throw new Error('Warstwa nie jest dostępna w bieżącym trybie lub konfiguracji.');
    if (control.checked !== enabled) {
      control.checked = enabled;
      control.dispatchEvent(new Event('change', {bubbles: true}));
    }
    return {layer, enabled: control.checked, view: host().view()};
  }
  function describe(item) {
    return {ref: item.ref, label: String(item.label).slice(0, 250), type: item.type, source: sourceNames[item.source_id],
      region: item.metadata?.province || null, river: item.metadata?.river || null, published_at: item.published_at || null};
  }
  function searchPage(result, search, run) {
    check(run);
    const {filters, kind, sourceStatus} = search;
    if (result.next_cursor) {
      // The server binds each opaque cursor to the original filters, revision and clock.
      // Keep several result sets so a user can return to an earlier search in this conversation.
      searchPages.set(result.next_cursor, search);
      if (searchPages.size > 32) searchPages.delete(searchPages.keys().next().value);
    }
    return {items: result.items.filter(allowed).map(describe), total: result.total, as_of: result.as_of, query: filters.q,
      source_status: sourceStatus, province: filters.province, more: !!result.next_cursor, next_cursor: result.next_cursor || null, types: filters.types,
      scope: kind === undefined ? 'Dostępne publiczne obiekty w lokalnym katalogu Analizy. Zapytanie korzysta z już pobranych danych.' : 'Wybrany typ obiektów w katalogu Analizy.'};
  }
  async function searchObjects({kind, query, province, cursor}, run) {
    if (cursor !== undefined) {
      const search = typeof cursor === 'string' && cursor.length <= 4096 && searchPages.get(cursor);
      if (!search) throw new Error('Nie znaleziono tej strony wyników w bieżącej rozmowie. Zacznij wyszukiwanie od początku.');
      if ((query !== undefined && query !== search.input && query !== search.filters.q) ||
          (kind !== undefined && kind !== search.kind) ||
          (province !== undefined && province !== search.province && province !== search.filters.province)) {
        throw new Error('Kursor dotyczy innych filtrów. Do nowego wyszukiwania pomiń kursor.');
      }
      try {
        const result = await host().api('/workspace/query', {...search.filters, cursor});
        return searchPage(result, search, run);
      } catch (error) {
        if (error.status === 409) searchPages.delete(cursor);
        throw error;
      }
    }
    if ((kind !== undefined && !Object.hasOwn(sources, kind)) || typeof query !== 'string' || query.length > 200) {
      throw new Error('Nieprawidłowy typ lub zapytanie do katalogu.');
    }
    const types = kind === undefined ? Object.keys(sources) : [kind];
    const region = province ? resolvePlace(province).province : host().province();
    let filters = {types, source_ids: types.flatMap(type => sources[type]), country: 'PL', province: region || null,
      q: query.trim(), page_size: 15};
    if (kind === 'communication') filters.sort = {field: 'published_at', direction: 'desc'};
    // Acquire the catalogue on demand just as the corresponding map layer does.
    let sourceStatus;
    if (kind === 'hydro_station' || kind === 'air_quality_station') {
      try {
        const response = await host().api(kind === 'hydro_station' ? '/hydro?kind=stations' : '/gios?kind=stations');
        sourceStatus = response.status;
      } catch { sourceStatus = 'error'; }
      check(run);
    }
    let result = await host().api('/workspace/query', filters);
    check(run);
    // A station may be indexed as „Warszawa” while speech used „w Warszawie”.
    // Read the register only for an unsuccessful catalogue search that could be a place name.
    if (!result.items.length && filters.q.length <= 120 && /^[\p{L}][\p{L}\s.-]*$/u.test(filters.q)) {
      let city;
      try { city = (await searchPlaces(filters.q, null, 'city', false)).place; }
      catch { /* An ambiguous or unavailable gazetteer does not invalidate the catalogue result. */ }
      check(run);
      if (city && normalize(city.name) !== normalize(filters.q)) {
        filters = {...filters, q: city.name};
        result = await host().api('/workspace/query', filters);
      }
    }
    return searchPage(result, {filters, kind, sourceStatus, input: query, province}, run);
  }
  async function detailFor(ref) {
    if (!refType(ref)) throw new Error('Wybierz stację środowiskową, jednostkę PRG lub komunikat z katalogu WICI.');
    const detail = await host().api('/workspace/objects/' + encodeURIComponent(ref));
    if (detail.object?.ref !== ref || !allowed(detail.object)) throw new Error('Obiekt spoza katalogu asystenta.');
    return detail;
  }
  async function openObject({ref}, run) {
    const {object, communication} = await detailFor(ref);
    check(run); await openView('analysis', run);
    window.WiciWorkspace.showMap?.();
    window.WiciWorkspace.selectObject(ref);
    lastOpened = {ref, label: object.label, type: object.type, source_id: object.source_id};
    if (Number.isFinite(object.latitude) && Number.isFinite(object.longitude)) {
      host().map().setView([object.latitude, object.longitude], 12, {animate: false});
      selectPlace(null);
    } else if (object.type === 'area' && host().geometries.has(object.native_id)) {
      host().map().fitBounds(host().featureBounds(host().geometries.get(object.native_id)), {padding: [35, 55], animate: false});
      selectPlace(null);
    }
    const result = describe(object);
    if (communication) {
      result.summary = String(communication.summary || '').slice(0, 800);
      result.warning_status = object.warning_status;
      result.published_at = communication.source_published_at || communication.source_published_date || result.published_at;
      result.updated_at = communication.source_updated_at || null;
    }
    return result;
  }
  async function stationReadings({ref, metric, sensor_id, hours = 24}) {
    int(hours, 1, 336, 'Zakres godzin');
    const kind = refType(ref);
    if (!['hydro_station','air_quality_station'].includes(kind)) throw new Error('Historia wymaga identyfikatora stacji z katalogu.');
    const api = host().api, gios = kind === 'air_quality_station';
    let selectedMetric = metric || 'water_level', sourceStatus;
    const refresh = async path => {
      try { sourceStatus = (await api(path)).status; } catch { sourceStatus = 'error'; }
    };
    if (gios) await refresh('/gios?kind=sensors&id=' + ref.split(':').at(-1));
    else {
      if (sensor_id || !['water_level','discharge','temperature'].includes(selectedMetric)) throw new Error('Wybierz stan wody, przepływ lub temperaturę.');
      await refresh('/hydro?kind=stations');
    }
    const detail = await detailFor(ref);
    if (gios) {
      const matching = detail.sensors.filter(s => (!sensor_id || String(s.sensor_id) === String(sensor_id)) &&
        (!metric || normalize(s.parameter) === normalize(metric)));
      if (matching.length !== 1) return {ref, label: detail.object.label, source: 'GIOŚ', status: 'choose_sensor',
        sensors: (matching.length ? matching : detail.sensors).slice(0, 40).map(({sensor_id, parameter, unit}) => ({sensor_id, parameter, unit})),
        source_status: sourceStatus, message: 'Wybierz stanowisko pomiarowe dostępne na tej stacji.'};
      sensor_id = String(matching[0].sensor_id); selectedMetric = matching[0].parameter;
      await refresh('/gios?kind=data&id=' + encodeURIComponent(sensor_id));
    }
    const now = Date.parse(detail.as_of), end = now + 1;
    const start = (hours === 336 ? end : now) - hours * 3600000;
    const params = new URLSearchParams({metric: selectedMetric, from: new Date(start).toISOString(), to: new Date(end).toISOString(), limit: '2000'});
    if (gios) params.set('sensor_id', sensor_id);
    const path = '/workspace/objects/' + encodeURIComponent(ref) + '/timeline?';
    const history = await api(path + params);
    // Keep the latest revision of each measured instant, including a correction to null.
    const observations = new Map();
    for (const row of history.items) {
      if (row.metric !== selectedMetric || (gios && String(row.sensor_id) !== sensor_id)) continue;
      const previous = observations.get(row.observed_at);
      if (!previous || row.revision >= previous.revision) observations.set(row.observed_at, row);
    }
    const rows = [...observations.values()].sort((a,b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));
    const valid = rows.filter(r => Number.isFinite(r.value));
    const sample = row => row ? {value: row.value, unit: row.unit, observed_at: row.observed_at, fetched_at: row.fetched_at} : null;
    const first = valid[0], last = valid.at(-1), latest = rows.at(-1);
    const truncated = !!history.next_cursor, usable = !truncated && first !== last && first?.unit === last?.unit && first && last;
    const freshness = !latest || truncated ? 'unknown' : !Number.isFinite(latest.value) ? 'missing' :
      end - 1 - Date.parse(latest.observed_at) > 3 * 3600000 ? 'stale' : 'fresh';
    return {ref, label: detail.object.label, source: sourceNames[detail.object.source_id], source_status: sourceStatus,
      mode: host().mode(), metric: selectedMetric, sensor_id: sensor_id || null, as_of: history.as_of, range: history.range, timezone: history.timezone || 'Europe/Warsaw',
      sample_count: rows.length, valid_count: valid.length, explicit_missing: rows.length - valid.length,
      partial: truncated, freshness, first_valid: sample(first), last_valid: sample(last),
      latest: truncated ? null : sample(latest), difference: usable ? +(last.value - first.value).toFixed(4) : null,
      warning_level_cm: !truncated && selectedMetric === 'water_level' ? latest?.thresholds?.warning_level_cm ?? null : null,
      alarm_level_cm: !truncated && selectedMetric === 'water_level' ? latest?.thresholds?.alarm_level_cm ?? null : null,
      history_note: 'Historia lokalnych odczytów. Różnica dotyczy pierwszej i ostatniej dostępnej wartości w okresie. Brakujące momenty bez interpolacji.'};
  }
  async function execute(name, args = {}) {
    const run = generation;
    switch (name) {
      case 'get_map_context': return context();
      case 'open_view': {
        const tabs = Array.from(document.querySelectorAll('nav .tab[data-view]'));
        const tab = tabs.find(item => item.dataset.view === args.view);
        if (!tab || tab.disabled || tab.getAttribute('aria-disabled') === 'true' || tab.closest('[hidden], [inert], [aria-hidden="true"]')) {
          throw new Error('Brak dostępnej zakładki o tym identyfikatorze. Sprawdź widoki w katalogu WICI.');
        }
        await openView(tab.dataset.view, run);
        return context();
      }
      case 'show_place': return showPlace(args, run);
      case 'move_map': return move(args, run);
      case 'set_layer': return setLayer(args, run);
      case 'search_objects': return searchObjects(args, run);
      case 'open_object': return openObject(args, run);
      case 'station_readings': return stationReadings(args);
      default: throw new Error('Nieznane polecenie mapy.');
    }
  }
  document.addEventListener?.('wici:regionchange', () => {
    if (!suppressHistory) clearComparison();
    if (!suppressHistory && activePlace && activePlace.province !== host().province()) selectPlace(null);
  });
  const layerId = key => Object.hasOwn(layers, key) ? layers[key] : null;
  return {context, execute, showComparison, clearComparison, resolvePlace, resolveNamedPlace, observeMap, invalidatePending, reset, layerId};
})();
