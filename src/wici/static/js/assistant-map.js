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
  const cities = [
    ['Warszawa|Warszawie|Warszawy|Warszawę|Warszawą', 52.230, 21.012, '14'],
    ['Kraków|Krakowie|Krakowa|Krakowem', 50.062, 19.937, '12'],
    ['Łódź|Łodzi|Łodzią', 51.759, 19.456, '10'],
    ['Wrocław|Wrocławiu|Wrocławia|Wrocławiem', 51.108, 17.038, '02'],
    ['Poznań|Poznaniu|Poznania|Poznaniem', 52.408, 16.934, '30'],
    ['Gdańsk|Gdańsku|Gdańska|Gdańskiem', 54.352, 18.646, '22'],
    ['Gdynia|Gdyni|Gdynię|Gdynią', 54.519, 18.531, '22'],
    ['Szczecin|Szczecinie|Szczecina|Szczecinem', 53.428, 14.552, '32'],
    ['Bydgoszcz|Bydgoszczy|Bydgoszczą', 53.124, 18.008, '04'],
    ['Lublin|Lublinie|Lublina|Lublinem', 51.247, 22.568, '06'],
    ['Białystok|Białymstoku|Białegostoku|Białymstokiem', 53.132, 23.169, '20'],
    ['Katowice|Katowicach|Katowic|Katowicami', 50.260, 19.021, '24'],
    ['Gorzów Wielkopolski|Gorzowie Wielkopolskim|Gorzowa Wielkopolskiego|Gorzów|Gorzowie', 52.732, 15.237, '08'],
    ['Zielona Góra|Zielonej Górze|Zielonej Góry|Zieloną Górę', 51.935, 15.507, '08'],
    ['Opole|Opolu|Opola|Opolem', 50.669, 17.923, '16'],
    ['Rzeszów|Rzeszowie|Rzeszowa|Rzeszowem', 50.042, 22.005, '18'],
    ['Olsztyn|Olsztynie|Olsztyna|Olsztynem', 53.779, 20.481, '28'],
    ['Toruń|Toruniu|Torunia|Toruniem', 53.014, 18.598, '04'],
    ['Kielce|Kielcach|Kielc|Kielcami', 50.867, 20.629, '26'],
    ['Kłodzko|Kłodzku|Kłodzka|Kłodzkiem', 50.438, 16.654, '02'],
  ];
  const normalize = value => String(value ?? '').toLocaleLowerCase('pl').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replaceAll('ł', 'l').replace(/[-.,]/g, ' ').replace(/\s+/g, ' ').trim();
  const cityNames = new Map();
  for (const [forms, lat, lon, province] of cities) {
    const [name] = forms.split('|');
    for (const form of forms.split('|')) cityNames.set(placeKey(form), {name, lat, lon, province, kind: 'city'});
  }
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
  function resolvePlace(place) {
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
    const administrative = provinceOnly || countyOnly;
    const city = !administrative && cityNames.get(key);
    if (city) return {...city};
    const matches = [];
    for (const [code, feature] of geometries) {
      if (code === 'PL') {
        if (country) matches.push({code, feature, name: 'Polska', kind: 'country'});
        continue;
      }
      if ((provinceOnly && code.length !== 2) || (countyOnly && code.length !== 4)) continue;
      const name = feature.properties.name;
      if (raw === code || regionCode === code || placeKey(name) === key) {
        matches.push({code, feature, name, kind: code.length === 2 ? 'province' : 'county'});
      }
    }
    if (!countyOnly && matches.some(m => m.kind === 'province')) {
      const province = matches.find(m => m.kind === 'province'); matches.splice(0, matches.length, province);
    }
    if (matches.length > 1) throw new Error('Nazwa jest niejednoznaczna. Wybierz kod PRG: ' +
      matches.map(m => m.name + ' (' + (geometries.get(m.code.slice(0,2))?.properties.name || '') + ', ' + m.code + ')').join(', '));
    if (!matches.length) throw new Error('Brak takiego miejsca w lokalnym katalogu miast, powiatów i województw.');
    const {name, kind, code, feature} = matches[0], center = host().featureBounds(feature).getCenter();
    return {name, kind, code, lat: center.lat, lon: center.lng, province: code === 'PL' ? '' : code.slice(0, 2)};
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
    return {view: app.view(), mode: app.mode() || null, publication_day: app.day(), camera: camera(),
      province: region || null, province_name: app.geometries.get(region)?.properties?.name || null,
      analysis_time: time ? {mode: time.mode, from: time.filter_range?.from || null, to: time.filter_range?.to || null, cursor_at: analysis.cursorAt || null} : null,
      layers: Object.keys(layers).filter(key => document.getElementById(layers[key])?.checked),
      selected_object: allowed(selection) ? {ref: selection.ref, label: selection.label, type: selection.type} : null};
  }
  const frames = [];
  let followedMap = null, suppressHistory = false, generation = 0, lastOpened = null;
  function invalidatePending() {generation++; suppressHistory = false;}
  function reset() {invalidatePending(); frames.length = 0; lastOpened = null;}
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
    const map = await mapView(run), place = resolvePlace(args.place);
    const zoom = args.zoom == null ? null : int(args.zoom, 4, 18, 'Powiększenie');
    remember();
    suppressHistory = true;
    try {
      await host().setProvince(place.province, false); check(run);
      if (zoom !== null || ['airport','city'].includes(place.kind)) {
        map.setView([place.lat, place.lon], zoom ?? (place.kind === 'airport' ? 13 : 11), {animate: false});
      }
      else map.fitBounds(host().featureBounds(host().geometries.get(place.code)), {padding: [35, 55], maxZoom: place.kind === 'province' ? 9 : 12, animate: false});
    } finally { if (run === generation) suppressHistory = false; }
    return {place: place.name, ...context()};
  }
  async function move(args, run) {
    const map = await mapView(run), steps = int(args.steps ?? 1, 1, 3, 'Liczba kroków'), direction = args.direction;
    if (direction === 'back') {
      if (!frames.length) throw new Error('Brak poprzedniego kadru.');
      const frame = frames.pop(); suppressHistory = true;
      try {
        await host().setProvince(frame.province, false); check(run);
        map.setView([frame.lat, frame.lon], frame.zoom, {animate: false});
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
  async function searchObjects({kind, query, province}) {
    if (!Object.hasOwn(sources, kind) || typeof query !== 'string' || query.length > 200) throw new Error('Nieprawidłowy typ lub zapytanie do katalogu.');
    const region = province ? resolvePlace(province).province : host().province();
    const city = cityNames.get(placeKey(query));
    const filters = {types: [kind], source_ids: sources[kind], country: 'PL', province: region || null,
      q: city?.name || query.trim(), page_size: 15};
    if (kind === 'communication') filters.sort = {field: 'published_at', direction: 'desc'};
    // Acquire the catalogue on demand just as the corresponding map layer does.
    let sourceStatus;
    if (kind === 'hydro_station' || kind === 'air_quality_station') {
      try {
        const response = await host().api(kind === 'hydro_station' ? '/hydro?kind=stations' : '/gios?kind=stations');
        sourceStatus = response.status;
      } catch { sourceStatus = 'error'; }
    }
    const result = await host().api('/workspace/query', filters);
    return {items: result.items.filter(allowed).map(describe), total: result.total, as_of: result.as_of,
      source_status: sourceStatus, province: region || null, more: !!result.next_cursor};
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
    } else if (object.type === 'area' && host().geometries.has(object.native_id)) {
      host().map().fitBounds(host().featureBounds(host().geometries.get(object.native_id)), {padding: [35, 55], animate: false});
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
      case 'open_view':
        if (!['situation','analysis','sources'].includes(args.view)) throw new Error('Nieznany widok.');
        await openView(args.view, run); return context();
      case 'show_place': return showPlace(args, run);
      case 'move_map': return move(args, run);
      case 'set_layer': return setLayer(args, run);
      case 'search_objects': return searchObjects(args);
      case 'open_object': return openObject(args, run);
      case 'station_readings': return stationReadings(args);
      default: throw new Error('Nieznane polecenie mapy.');
    }
  }
  return {context, execute, resolvePlace, observeMap, invalidatePending, reset};
})();
