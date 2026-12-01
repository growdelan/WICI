// The voice assistant can call these validated application actions.
window.WiciAssistantTools = (() => {
  const choice = (...values) => ({type: 'string', enum: values});
  const phrase = (description) => ({type: 'string', minLength: 1, maxLength: 200, description});
  const integer = (minimum, maximum) => ({type: 'integer', minimum, maximum});
  const functions = [];
  function define(name, description, properties = {}, required = []) {
    functions.push({type: 'function', name, description,
      parameters: {type: 'object', additionalProperties: false, properties, required}});
  }
  define('get_map_context', 'Odczytaj rzeczywisty widok, zaznaczone miasto i dzielnicę, region, warstwy i wybrany obiekt WICI.');
  define('discover_wici', 'Sprawdź, co WICI udostępnia teraz. Zwraca widoki, warstwy, powiązane narzędzia i informacje o źródłach. Pomiń query, aby przejrzeć katalog.',
    {query: phrase('Opcjonalna nazwa warstwy, źródła lub funkcji')});
  define('inspect_layer', 'Odczytaj aktualny stan, dane widoczne w panelu i dostępne opcje warstwy. Jeśli lista jest długa, filtruj opcje po nazwie lub wartości.',
    {id: phrase('Identyfikator warstwy z discover_wici'), query: phrase('Szukany tekst, np. numer linii autobusowej'),
      option_offset: {type: 'integer', minimum: 0, maximum: 2147483647, description: 'Dla kolejnej strony opcji przekaż next_option_offset i zachowaj query.'}}, ['id']);
  define('set_layer_option', 'Ustaw opcję poznaną przez inspect_layer, np. miasto, linię lub godzinę. Przy zmianie miasta ponownie odczytaj listę linii.',
    {id: phrase('Identyfikator warstwy'), control: phrase('Identyfikator kontrolki z inspect_layer'),
      value: {type: 'string', maxLength: 200, description: 'Wartość lub nazwa opcji, data YYYY-MM-DD, tekst wyszukiwania lub wartość suwaka.'}}, ['id', 'control', 'value']);
  define('run_layer_action', 'Uruchom dostępną akcję warstwy, np. wyszukanie obserwacji w bieżącym kadrze. Następnie sprawdź stan i wyniki przez inspect_layer.',
    {id: phrase('Identyfikator warstwy'), action: phrase('Identyfikator akcji z inspect_layer')}, ['id', 'action']);
  define('open_view', 'Otwórz zakładkę aplikacji.', {view: phrase('Identyfikator widoku z discover_wici')}, ['view']);
  define('show_place', 'Znajdź i przybliż miejsce w Polsce. Dla dzielnicy użyj district, dla ulicy street, dla ulicy z numerem budynku address. Przy kolejnym poleceniu można korzystać z miasta na mapie.',
    {place: phrase('Nazwa miejsca lub ulica w formie podstawowej, z numerem budynku dla adresu'), city: phrase('Miejscowość dla ulicy, adresu lub dzielnicy'),
      municipality: phrase('Opcjonalna nazwa gminy do rozróżnienia miejsc o tej samej nazwie'),
      kind: choice('auto', 'city', 'district', 'locality', 'street', 'address'), zoom: integer(4, 18),
      refresh: {type: 'boolean', description: 'Wymuś nowy odczyt rejestru online pomimo niedawnego zapytania.'}}, ['place']);
  define('move_map', 'Przesuń, przybliż albo oddal mapę 2D lub wróć do poprzedniego kadru.',
    {direction: choice('north', 'south', 'east', 'west', 'zoom_in', 'zoom_out', 'back'), steps: integer(1, 3)}, ['direction']);
  define('set_layer', 'Włącz lub wyłącz wskazaną warstwę mapy Sytuacji.',
    {layer: phrase('Identyfikator lub jednoznaczna nazwa z discover_wici. Dla pasażerskich rejsów użyj aircraft.'),
    enabled: {type: 'boolean'}}, ['layer', 'enabled']);
  define('search_objects', 'Przeszukaj rzeczywiste obiekty w Analizie po nazwie. Do nowego wyszukiwania podaj query. Pomiń kind przy ogólnym pytaniu. Wskaż rodzaj stacji, aby pobrać także jej aktualny katalog. Do pobrania kolejnej strony wystarczy cursor.',
    {kind: choice('hydro_station', 'air_quality_station', 'communication', 'area'),
      query: {type: 'string', maxLength: 200}, province: phrase('Opcjonalne województwo'),
      cursor: {type: 'string', minLength: 1, maxLength: 4096, description: 'next_cursor z poprzedniej strony wyników.'}});
  define('open_object', 'Zaznacz znaleziony obiekt w Analizie i otwórz jego kartę.',
    {ref: phrase('Identyfikator z katalogu lub kontekstu widoku')}, ['ref']);
  define('station_readings', 'Pobierz rzeczywiste pomiary stacji i ich zmianę w podanym przedziale. Sprawdź daty, jednostki i braki.',
    {ref: phrase('Identyfikator stacji z katalogu lub bieżącego wyboru'), metric: phrase('IMGW: water_level, discharge lub temperature. GIOŚ: nazwa parametru z katalogu czujników.'),
      sensor_id: phrase('Identyfikator czujnika GIOŚ'), hours: integer(1, 336)}, ['ref']);
  define('list_comparison_data', 'Odkryj zbiory WICI do porównania województw, ich dostępność, miary, operacje i jednostki progów.');
  define('compare_provinces', 'Porównaj województwa w całym kraju dla miary z list_comparison_data. Opcjonalny próg dotyczy pojedynczych obserwacji przed agregacją. Zwraca wyniki, remisy i liczbę próbek.',
    {dataset: phrase('Identyfikator zbioru z katalogu'), metric: phrase('Identyfikator miary lub records'),
      operation: choice('count', 'max', 'min', 'mean'), order: choice('asc', 'desc'),
      display: choice('none', 'leader', 'map'), condition: choice('gt', 'gte', 'lt', 'lte'),
      threshold: {type:'number', description:'Wartość w jednostce miary. Wymaga condition.'}},
    ['dataset','metric','operation','order','display']);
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
      else if (field.type === 'number') valid = Number.isFinite(value);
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
    const catalog = window.WiciAssistantCatalog;
    if (name === 'discover_wici') return catalog.discover(args);
    if (name === 'inspect_layer') return catalog.inspectLayer(args);
    if (name === 'list_comparison_data') return window.WiciAssistantMapHost.api('/comparisons/datasets');
    if (name === 'compare_provinces') {
      const {display, ...query} = args;
      if (display !== 'none') map.clearComparison();
      const result = await window.WiciAssistantMapHost.api('/comparisons/provinces?' + new URLSearchParams(query));
      if (!isActive()) throw new Error('Rozmowa została zakończona.');
      if (display === 'none' || !result.ok) return {...result, shown:false};
      if (display === 'leader' && result.leaders.length !== 1) return {...result, shown:false};
      if (!result.ranking.some(row => row.value !== null)) return {...result, shown:false};
      const place = display === 'map' ? 'PL' : result.leaders[0].code;
      await map.execute('show_place', {place});
      if (!isActive()) throw new Error('Rozmowa została zakończona.');
      leaveMapDialog();
      map.showComparison(result, display, query);
      return {...result, shown:true, display};
    }
    if (name === 'set_layer_option' || name === 'run_layer_action') {
      const result = await (name === 'set_layer_option' ? catalog.selectOption(args, isActive) : catalog.runAction(args, isActive));
      if (isActive()) leaveMapDialog();
      return result;
    }
    if (name === 'get_map_context') return {...map.context(),
      flight: {...flights.context(), enabled: !!window.document?.getElementById('aircraft-enabled')?.checked},
      dialog: window.document?.querySelector('dialog[open]')?.id || null};
    if (name === 'set_layer') {
      if (['aircraft', 'aircraft-enabled'].includes(args.layer)) {
        leaveMapDialog();
        await map.execute('open_view', {view: 'situation'});
        if (!isActive()) throw new Error('Rozmowa została zakończona.');
        return args.enabled ? flights.list({scope: 'viewport'}) : flights.hide();
      }
      const result = await catalog.setLayer({id: map.layerId(args.layer) || args.layer, enabled: args.enabled}, isActive);
      if (isActive()) leaveMapDialog();
      return result;
    }
    if (name === 'control_flight') {
      const {place, offset_seconds, action} = args;
      if ((action === 'replay_seek') !== (offset_seconds !== undefined)) throw new Error('Dla przewijania podaj sekundę od początku zapisu.');
      if ((action === 'replay_focus') !== (place !== undefined)) throw new Error('Dla zbliżenia w odtwarzaczu podaj nazwę miejsca.');
      if (place) {
        const center = await map.resolveNamedPlace(place);
        if (!isActive()) throw new Error('Polecenie zostało przerwane.');
        return flights.control({action, ref: args.ref, center});
      }
      return flights.control(args);
    }
    if (name !== 'list_flights') {
      const result = await map.execute(name, args);
      if (isActive() && ['open_view', 'show_place', 'move_map', 'open_object'].includes(name)) leaveMapDialog();
      return result;
    }
    const {scope, place, radius_km, limit} = args;
    if (scope === 'radius' && !radius_km) throw new Error('Podaj promień w kilometrach.');
    if (scope !== 'radius' && radius_km !== undefined) throw new Error('Promień wymaga wyboru zakresu radius.');
    if (scope === 'viewport' && place) throw new Error('Wybierz zakres region lub radius dla nazwanego miejsca.');
    const center = place ? await map.resolveNamedPlace(place) : null;
    if (!isActive()) throw new Error('Polecenie zostało przerwane.');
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
