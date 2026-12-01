// Only these application actions are available to a Realtime session.
window.WiciAssistantTools = (() => {
  const choice = (...values) => ({type: 'string', enum: values});
  const phrase = (description) => ({type: 'string', minLength: 1, maxLength: 200, description});
  const integer = (minimum, maximum) => ({type: 'integer', minimum, maximum});
  const functions = [];
  function define(name, description, properties = {}, required = []) {
    functions.push({type: 'function', name, description,
      parameters: {type: 'object', additionalProperties: false, properties, required}});
  }
  define('get_map_context', 'Odczytaj rzeczywisty widok, region, warstwy i wybrany obiekt WICI.');
  define('open_view', 'Otwórz zakładkę aplikacji.', {view: choice('situation', 'analysis', 'sources')}, ['view']);
  define('show_place', 'Ustaw obszar danych lub przybliż na mapie nazwane miejsce w Polsce.',
    {place: phrase('Nazwa miejscowości, powiatu lub województwa'), zoom: integer(4, 18)}, ['place']);
  define('move_map', 'Przesuń, przybliż albo oddal mapę 2D lub wróć do poprzedniego kadru.',
    {direction: choice('north', 'south', 'east', 'west', 'zoom_in', 'zoom_out', 'back'), steps: integer(1, 3)}, ['direction']);
  define('set_layer', 'Włącz lub wyłącz wskazaną warstwę mapy Sytuacji.',
    {layer: choice('communications', 'water_stations', 'hydro_warnings', 'air_quality', 'rain_radar',
      'rain', 'wind', 'lightning', 'floods', 'fire_risk', 'fires', 'traffic', 'road_incidents', 'buses', 'trains', 'aircraft'),
    enabled: {type: 'boolean'}}, ['layer', 'enabled']);
  define('search_objects', 'Wyszukaj w katalogu Analizy i odczytaj identyfikatory obiektów.',
    {kind: choice('hydro_station', 'air_quality_station', 'communication', 'area'),
      query: {type: 'string', maxLength: 200}, province: phrase('Opcjonalne województwo')}, ['kind', 'query']);
  define('open_object', 'Zaznacz znaleziony obiekt w Analizie i otwórz jego kartę.',
    {ref: phrase('Identyfikator z katalogu lub kontekstu widoku')}, ['ref']);
  define('station_readings', 'Pobierz rzeczywiste pomiary stacji i ich zmianę w podanym przedziale. Sprawdź daty, jednostki i braki.',
    {ref: phrase('Identyfikator stacji z katalogu lub bieżącego wyboru'), metric: phrase('IMGW: water_level, discharge lub temperature. GIOŚ: nazwa parametru z katalogu czujników.'),
      sensor_id: phrase('Identyfikator czujnika GIOŚ'), hours: integer(1, 336)}, ['ref']);
  define('list_flights', 'Pokaż świeże, rozpoznane rejsy linii cywilnych w Polsce. Użyj viewport dla obecnej mapy, region dla województwa, radius dla okolicy miasta lub lotniska. Wyniki według odległości od środka.',
    {scope: choice('viewport', 'region', 'radius'), place: phrase('Nazwa województwa dla region lub środka dla radius'),
      radius_km: integer(1, 300), limit: integer(1, 15)}, ['scope']);
  define('control_flight', 'Otwórz kartę, przybliż lub śledź wybrany rejs. Steruj bieżącą kamerą 3D albo odtwarzaczem. Bez ref użyj ostatniego wyboru.',
    {action: choice('details', 'focus', 'follow', 'camera_external', 'camera_first_person', 'zoom_in', 'zoom_out',
      'back', 'replay', 'replay_play', 'replay_pause', 'replay_route', 'replay_follow', 'replay_focus', 'replay_seek', 'replay_collect'),
    place: phrase('Nazwane miejsce dla replay_focus'), offset_seconds: integer(0, 86400),
    ref: phrase('Odnośnik flight-… otrzymany z list_flights')}, ['action']);

  function validate(schema, args) {
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Błędne argumenty polecenia.');
    for (const key of schema.required) {
      if (!Object.hasOwn(args, key)) throw new Error('Brakuje argumentu ' + key + '.');
    }
    for (const [key, value] of Object.entries(args)) {
      if (!Object.hasOwn(schema.properties, key)) throw new Error('Nieznany argument polecenia.');
      const field = schema.properties[key];
      let valid;
      if (field.type === 'integer') valid = Number.isInteger(value) && value >= field.minimum && value <= field.maximum;
      else if (field.type === 'boolean') valid = typeof value === 'boolean';
      else valid = typeof value === 'string' && (!field.enum || field.enum.includes(value))
        && (field.maxLength === undefined || value.length <= field.maxLength) && (!field.minLength || !!value.trim());
      if (!valid) throw new Error('Niepoprawna wartość argumentu ' + key + '.');
    }
  }
  const modalExits = {
    'aircraft3d-dialog': 'aircraft3d-close', 'aircraft-replay-dialog': 'aircraft-replay-close',
    'flight-replay-dialog': 'flight-replay-close', 'meteor-night-dialog': 'meteor-night-close',
  };
  function leaveMapDialog() {
    window.WiciAssistantFlights.exitViews();
    const dialog = window.document?.querySelector('dialog[open]');
    if (dialog && Object.hasOwn(modalExits, dialog.id)) window.document.getElementById(modalExits[dialog.id]).click();
  }

  async function execute(name, args, isActive = () => true) {
    const tool = functions.find(item => item.name === name);
    if (!tool) throw new Error('WICI nie obsługuje tego polecenia.');
    validate(tool.parameters, args);
    const map = window.WiciAssistantMap, flights = window.WiciAssistantFlights;
    if (name === 'get_map_context') return {...map.context(),
      flight: {...flights.context(), enabled: !!window.document?.getElementById('aircraft-enabled')?.checked},
      dialog: window.document?.querySelector('dialog[open]')?.id || null};
    if (name === 'set_layer' && args.layer === 'aircraft') {
      leaveMapDialog();
      await map.execute('open_view', {view: 'situation'});
      if (!isActive()) throw new Error('Rozmowa została zakończona.');
      return args.enabled ? flights.list({scope: 'viewport'}) : flights.hide();
    }
    if (name === 'control_flight') {
      const {place, offset_seconds, action} = args;
      if ((action === 'replay_seek') !== (offset_seconds !== undefined)) throw new Error('Dla przewijania podaj sekundę od początku zapisu.');
      if ((action === 'replay_focus') !== (place !== undefined)) throw new Error('Dla zbliżenia w odtwarzaczu podaj nazwę miejsca.');
      if (place) return flights.control({action, ref: args.ref, center: map.resolvePlace(place)});
      return flights.control(args);
    }
    if (name !== 'list_flights') {
      const result = await map.execute(name, args);
      if (isActive() && ['open_view', 'show_place', 'move_map', 'set_layer', 'open_object'].includes(name)) leaveMapDialog();
      return result;
    }
    const {scope, place, radius_km, limit} = args;
    if (scope === 'radius' && !radius_km) throw new Error('Podaj promień w kilometrach.');
    if (scope !== 'radius' && radius_km !== undefined) throw new Error('Promień wymaga wyboru zakresu radius.');
    if (scope === 'viewport' && place) throw new Error('Wybierz zakres region lub radius dla nazwanego miejsca.');
    const center = place ? map.resolvePlace(place) : null;
    if (place && !center) throw new Error('Nie znaleziono miejsca.');
    if (scope === 'region' && place && !['province', 'country'].includes(center.kind)) throw new Error('Dla miasta użyj promienia lub bieżącego kadru mapy.');
    leaveMapDialog();
    await map.execute('open_view', {view: 'situation'});
    if (!isActive()) throw new Error('Rozmowa została zakończona.');
    if (scope === 'region' && place) await map.execute('show_place', {place});
    if (!isActive()) throw new Error('Rozmowa została zakończona.');
    return flights.list({scope, radius_km, limit, center});
  }
  return {functions, execute};
})();
