'use strict';

window.WiciAssistantCatalog = (() => {
  const clean = (value, limit = 180) => String(value ?? '').replace(/\s+/gu, ' ').trim().slice(0, limit);
  const key = value => clean(value, 600).normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replaceAll('ł', 'l').replace(/[^a-z0-9]+/g, ' ').trim();
  const text = (element, limit) => clean(element?.textContent, limit);
  const byId = id => document.getElementById(id);
  const inputs = 'select[id], input[type="range"][id], input[type="search"][id], input[type="date"][id], input[type="checkbox"][id]:not([data-wici-layer]), input[type="number"][id][min][max]';

  function label(element) {
    if (element.getAttribute('aria-label')) return clean(element.getAttribute('aria-label'));
    const copy = element.labels?.[0]?.cloneNode(true);
    copy?.querySelectorAll('select, input, button, output, svg, [hidden]').forEach(child => child.remove());
    return text(copy) || element.id;
  }
  function queryTerms(query) {
    // Drop generic request words: "jakie warstwy" lists layers, "warstwy radar" filters them.
    const generic = /^(?:co|czy|sa|na|w|ma|mi|od|do|o|i|z|sie|ich|jest|dane|danych|mozesz|zrobic|pokaz\w*|jak[ia]\w*|status\w*|wszystk\w*|dostepn\w*|aktualn\w*|zrodl\w*|zrodel|dostawc\w*|sources?|providers?|warstw\w*|map[aye]?|opcje|funkcj\w*|wici)$/;
    return key(query).split(' ').filter(word => word && !generic.test(word));
  }
  function matches(terms, ...values) {
    const haystack = key(values.join(' '));
    return terms.every(term => haystack.includes(term));
  }
  function entries() {
    const panel = byId('layer-panel');
    if (!panel) return [];
    const registry = new Map(Array.from(panel.querySelectorAll('#layer-progress > [data-layer]'),
      row => [row.dataset.layer, row]));
    const result = [];
    for (const input of panel.querySelectorAll('[data-wici-layer][id]')) {
      if (!isOffered(input, panel)) continue;
      const group = input.closest('.layer-group'), scope = scopeOf(input);
      const mode = input.dataset.layerMode || 'map';
      result.push({input, scope, mode, row: registry.get(input.id), name: input.tagName === 'BUTTON' ? text(input) : label(input),
        group: text(group?.querySelector(':scope > summary'))});
    }
    return result;
  }
  function scopeOf(element) {
    return element.closest('[data-layer-scope], section, .layer-group-body');
  }
  function inScope(element, entry) {
    return scopeOf(element) === entry.scope && isOffered(element, entry.scope);
  }
  function isOffered(input, scope) {
    const hidden = input.closest('[hidden], [aria-hidden="true"], [inert]');
    return !(hidden && scope?.contains(hidden));
  }
  function available(input) {
    return !input.matches(':disabled, [aria-disabled="true"]');
  }
  function readoutText(el, limit) {
    return el?.dataset.layerReadout === 'summary' ? clean(el.dataset.layerSummary, limit) : text(el, limit);
  }
  function status(entry) {
    const {input, row, scope} = entry;
    if (entry.mode !== 'map') {
      const owned = Array.from(scope?.querySelectorAll('[data-layer-readout]') || []).find(el => inScope(el, entry));
      return readoutText(owned, 260);
    }
    const liveResult = input.checked && !row?.hidden && text(row?.querySelector('span'), 260);
    if (liveResult) return liveResult;
    const expected = byId(input.id.replace(/-enabled$/, '') + '-status');
    if (expected && scope?.contains(expected) && isOffered(expected, scope)) return text(expected, 260);
    return text(scope?.querySelector('[role=status]:not([hidden])'), 260);
  }
  function info(entry) {
    const {input, group, name} = entry;
    const operations = ['inspect_layer'];
    if (entry.mode === 'map' || input.hasAttribute('data-layer-toggle')) operations.push('set_layer');
    if (controls(entry).length) operations.push('set_layer_option');
    if (actions(entry).length) operations.push('run_layer_action');
    const supported = window.WiciAssistantTools?.functions || [];
    for (const id of [input.dataset.assistantTool, ...(input.dataset.layerTools || '').split(/\s+/)]) {
      if (id && supported.some(tool => tool.name === id)) operations.push(id);
    }
    return {id:input.id, name, group, enabled:input.type === 'checkbox' ? input.checked : null,
      available:available(input), kind:input.dataset.layerKind, area:input.dataset.layerArea,
      fields:input.dataset.layerFields, operations, status:status(entry)};
  }
  function selectOne(list, value, noun) {
    const exact = list.find(entry => entry.input.id === value);
    if (exact) return exact;
    const byName = list.filter(entry => key(entry.name) === key(value));
    if (byName.length !== 1) throw Error(byName.length ? `Niejednoznaczna nazwa: ${noun}. Wybierz identyfikator z katalogu.`
      : `Nie znaleziono w katalogu: ${noun}. Sprawdź dostępne identyfikatory.`);
    return byName[0];
  }
  function sources(terms) {
    const cards = document.querySelectorAll('#source-list .source-card');
    const summaries = [];
    for (const card of cards) {
      const name = text(card.querySelector('h3')), state = text(card.querySelector('.badge'));
      if (!name || !matches(terms, name, state)) continue;
      const last = Array.from(card.querySelectorAll('dt')).find(dt => text(dt) === 'Poprawny odczyt');
      summaries.push({name, status: state, last_checked: text(last?.nextElementSibling)});
    }
    return summaries;
  }
  function specialistTools(terms) {
    const definitions = window.WiciAssistantTools?.functions || [];
    const tools = [];
    for (const element of document.querySelectorAll('[data-assistant-tool]')) {
      const id = element.dataset.assistantTool, definition = definitions.find(tool => tool.name === id);
      if (!definition) continue;
      const name = clean(element.dataset.assistantToolLabel);
      if (!matches(terms, id, name, label(element), text(element.querySelector('.rail-label')), definition.description)) continue;
      const item = {id, name, description: clean(definition.description), available: available(element.control || element)};
      const state = element.dataset.assistantToolStatus;
      if (state && !item.available) item.status = text(byId(state));
      tools.push(item);
    }
    return tools;
  }
  function discover({query = ''} = {}) {
    const terms = queryTerms(query);
    const views = Array.from(document.querySelectorAll('nav .tab[data-view]'), tab => ({
      id: tab.dataset.view, name: text(tab.querySelector('.rail-label') || tab),
      active: tab.getAttribute('aria-current') === 'page',
    })).filter(view => matches(terms, view.id, view.name));
    const layers = entries().filter(entry => matches(terms, entry.input.id, entry.name, entry.group,
      entry.input.dataset.wiciLayer, entry.input.dataset.layerKind, entry.input.dataset.layerArea, entry.input.dataset.layerFields, entry.scope?.getAttribute('aria-label'))).map(info);
    const result = {views, layers, tools: specialistTools(terms)};
    if (/zrodl|zrodel|dostawc|source|provider/.test(key(query))) result.sources = sources(terms);
    return result;
  }
  function layerDialog(entry) {
    if (entry.mode !== 'action') return null;
    const dialog = byId(entry.input.getAttribute('aria-controls'));
    return dialog?.matches('dialog[open]') ? dialog : null;
  }
  function controls(entry) {
    const dialog = layerDialog(entry);
    if (dialog) return Array.from(dialog.querySelectorAll(inputs)).filter(input =>
      input.hasAttribute('data-layer-option') && !input.closest('form') && isOffered(input, dialog))
      .map(input => ({input, name:label(input)}));
    if (!entry.scope || !['map', 'summary'].includes(entry.mode)) return [];
    const selector = entry.mode === 'map' ? inputs : 'input[type="checkbox"][data-assistant-check-only][id]';
    return Array.from(entry.scope.querySelectorAll(selector)).filter(input =>
      inScope(input, entry)
      && !input.closest('form')).map(input => ({input, name: label(input)}));
  }
  function actions(entry) {
    if (!entry.scope) return [];
    if (entry.mode === 'action') {
      const dialog = layerDialog(entry);
      if (!dialog) return [{input:entry.input, name:entry.name}];
      return Array.from(dialog.querySelectorAll('button[data-assistant-action][id][type="button"]'))
        .filter(input => !input.form && isOffered(input, dialog)).map(input => ({input, name:text(input)}));
    }
    if (!['map', 'summary'].includes(entry.mode)) return [];
    return Array.from(entry.scope.querySelectorAll('button[data-assistant-action][id]')).filter(button => {
      const owner = button.dataset.assistantAction.trim();
      return inScope(button, entry)
        && (!button.form || button.type === 'button') && (!owner || owner.split(/\s+/).includes(entry.input.id));
    }).map(input => ({input, name: clean(input.getAttribute('aria-label')) || text(input)}));
  }
  function controlInfo({input, name}, query, layerAvailable, offset) {
    const type = input.tagName === 'SELECT' ? 'select' : input.type;
    const result = {id: input.id, name, type, value: clean(input.value), available: layerAvailable && available(input)};
    if (type === 'select') {
      const terms = key(query).split(' ').filter(Boolean);
      const all = Array.from(input.options);
      const filtered = all.filter(option => matches(terms, option.value, option.label));
      const end = offset + 24;
      Object.assign(result, {option_count: all.length, matches: filtered.length, option_offset: offset,
        next_option_offset: end < filtered.length ? end : null, options: filtered.slice(offset, end).map(option => ({
          value: clean(option.value), name: clean(option.label), available: available(option),
        }))});
    } else if (type === 'checkbox') {
      result.value = String(input.checked);
      if (input.hasAttribute('data-assistant-check-only')) result.allowed_values = ['true'];
    } else if (type === 'range' || type === 'number') {
      Object.assign(result, {min: input.min || '0', max: input.max || '100', step: input.step || '1'});
    } else if (type === 'date') {
      Object.assign(result, {min: input.min || null, max: input.max || null, format: 'YYYY-MM-DD'});
    }
    return result;
  }
  function inspectLayer({id, query = '', option_offset = 0}) {
    if (!Number.isSafeInteger(option_offset) || option_offset < 0) throw Error('Podaj nieujemne przesunięcie listy opcji.');
    const entry = selectOne(entries(), id, 'warstwa');
    const described = (entry.input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean).map(byId);
    const notes = entry.mode === 'map' ? entry.scope?.querySelectorAll('small, p:not([id]):not([role=status])') || [] : [];
    const snippets = [...described, ...notes].filter(el => el && inScope(el, entry)).map(el => text(el, 420));
    const description = clean([...new Set(snippets.filter(Boolean))].slice(0, 3).join(' '), 560);
    const layerAvailable = available(entry.input);
    const selector = entry.mode === 'map' ? 'output[id], [id$="-status"], [id$="-detail"], [id$="-results"]' : '[data-layer-readout]';
    const outputs = entry.scope?.querySelectorAll(selector) || [];
    const readouts = Array.from(outputs).filter(el => inScope(el, entry))
      .map(el => ({id: el.id, text: readoutText(el, 300)})).filter(item => item.text).slice(0, 8);
    const dialog = layerDialog(entry);
    if (dialog) for (const el of dialog.querySelectorAll('[data-layer-readout][id]')) {
      const value = readoutText(el, 300);
      if (value && isOffered(el, dialog)) readouts.push({id:el.id, text:value});
    }
    return {...info(entry), dialog:dialog?.id || null, description:description || entry.input.dataset.layerFields, readouts, controls: controls(entry).map(control => controlInfo(control, query, layerAvailable, option_offset)),
      actions: actions(entry).map(({input, name}) => ({id: input.id, name, available: (layerAvailable || entry.mode === 'summary') && available(input)}))};
  }
  async function onMap(id, isCurrent) {
    selectOne(entries(), id, 'warstwa');
    const check = () => {if (!isCurrent()) throw Error('Polecenie zostało przerwane.');};
    check();
    await window.WiciAssistantMapHost.openView('situation', check);
    check();
    return selectOne(entries(), id, 'warstwa');
  }
  async function setLayer({id, enabled}, isCurrent = () => true) {
    if (typeof enabled !== 'boolean') throw Error('Podaj stan włączenia warstwy.');
    const entry = await onMap(id, isCurrent);
    if (!available(entry.input)) throw Error(clean('Warstwa jest niedostępna w tym trybie. ' + status(entry), 320));
    let details;
    if (entry.input.hasAttribute('data-layer-toggle')) {
      if (typeof entry.input.wiciSetEnabled !== 'function') throw Error('Sterowanie warstwą nie jest jeszcze gotowe.');
      details = await entry.input.wiciSetEnabled(enabled);
      if (!isCurrent()) throw Error('Polecenie zostało przerwane.');
    } else {
      if (entry.mode !== 'map') throw Error('Wybierz działanie udostępnione przez inspect_layer.');
      if (entry.input.checked !== enabled) entry.input.click();
    }
    if (entry.input.checked !== enabled) throw Error(status(entry) || 'Nie udało się zmienić stanu warstwy.');
    return {...details, ...info(entry)};
  }
  function optionValue(input, value) {
    const options = Array.from(input.options);
    const exact = options.filter(item => item.value === value);
    const names = exact.length ? exact : options.filter(item => key(item.label) === key(value));
    if (names.length !== 1 || !available(names[0])) throw Error('Wybierz jedną z dostępnych opcji kontrolki.');
    return names[0].value;
  }
  function rangeValue(input, raw) {
    const value = Number(raw), min = Number(input.min || 0), max = Number(input.max || 100);
    const step = Number(input.step || 1), index = (value - min) / step;
    if (!raw.trim() || !Number.isFinite(value) || value < min || value > max ||
        (input.step !== 'any' && Math.abs(index - Math.round(index)) > 1e-7)) {
      throw Error(`Wybierz wartość suwaka od ${min} do ${max}, krok ${input.step || 1}.`);
    }
    return String(value);
  }
  function dateValue(input, value) {
    const time = Date.parse(value + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000') || !Number.isFinite(time)
        || new Date(time).toISOString().slice(0, 10) !== value) {
      throw Error('Podaj istniejącą datę w formacie YYYY-MM-DD.');
    }
    if ((input.min && value < input.min) || (input.max && value > input.max)) {
      throw Error('Data znajduje się poza zakresem udostępnionym przez kontrolkę.');
    }
    return value;
  }
  async function selectOption({id, control, value}, isCurrent = () => true) {
    if (typeof value !== 'string' || value.length > 200) throw Error('Podaj krótką wartość kontrolki.');
    const entry = await onMap(id, isCurrent);
    if (!available(entry.input)) throw Error(clean('Warstwa jest niedostępna w tym trybie. ' + status(entry), 320));
    const field = selectOne(controls(entry), control, 'kontrolka warstwy'), input = field.input;
    if (!available(input)) throw Error('Ta kontrolka jest obecnie niedostępna.');
    let target = value;
    if (input.type === 'checkbox') {
      if (input.hasAttribute('data-assistant-check-only') && value !== 'true') throw Error('Ta opcja udostępnia tylko zaznaczenie.');
      if (!['true','false'].includes(value)) throw Error('Podaj true lub false dla tej opcji.');
      if (String(input.checked) !== value) input.click();
      if (String(input.checked) !== value) throw Error('Nie udało się zmienić opcji.');
      return {id:entry.input.id, control:input.id, name:field.name, value:String(input.checked), status:status(entry)};
    }
    if (input.tagName === 'SELECT') target = optionValue(input, value);
    else if (input.type === 'range' || input.type === 'number') target = rangeValue(input, value);
    else if (input.type === 'date') target = dateValue(input, value);
    else if (input.maxLength >= 0 && value.length > input.maxLength) throw Error('Wartość przekracza limit pola.');
    if (input.value !== target) {
      input.value = target;
      input.dispatchEvent(new Event('input', {bubbles: true}));
      input.dispatchEvent(new Event('change', {bubbles: true}));
    }
    return {id: entry.input.id, control: input.id, name: field.name, value: clean(input.value), status: status(entry)};
  }
  async function runAction({id, action}, isCurrent = () => true) {
    const entry = await onMap(id, isCurrent);
    if (!available(entry.input) && entry.mode !== 'summary') throw Error(clean('Warstwa jest niedostępna w tym trybie. ' + status(entry), 320));
    const item = selectOne(actions(entry), action, 'działanie w warstwie');
    if (!available(item.input)) throw Error('To działanie jest obecnie niedostępne.');
    item.input.click();
    if (entry.mode === 'action' && item.input === entry.input && entry.input.hasAttribute('aria-controls') && !layerDialog(entry)) {
      throw Error('Nie udało się otworzyć widoku tej warstwy.');
    }
    return {id: entry.input.id, action: item.input.id, name: item.name, started: true, status: status(entry)};
  }
  const resolve = id => selectOne(entries(), id, 'warstwa');
  return {discover, inspectLayer, setLayer, selectOption, runAction,
    resolveLayerId: id => resolve(id).input.id, hasOpenDialog: id => !!layerDialog(resolve(id))};
})();
