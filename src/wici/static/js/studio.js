'use strict';
// A single registry for quick access, presets and the searchable layer drawer.
// Reuse each provider's own control so permissions, status and preference handling stay intact.
(() => {
  const panel = $('layer-panel'), search = $('layer-query'), results = $('layer-results');
  const dialog = $('command-palette'), query = $('command-query'), list = $('command-results');
  const normalize = value => String(value).toLocaleLowerCase('pl').replaceAll('ł','l')
    .normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ').trim();
  const matches = (entry, key) => {
    const text = normalize([entry.title, entry.subtitle, entry.keywords].join(' '));
    return key.split(' ').every(word=>text.includes(word));
  };
  const button = (text, fn) => {
    const b = el('button',text);
    b.type = 'button'; b.addEventListener('click',fn);
    return b;
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns,'svg');
    svg.setAttribute('class','icon'); svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
    const use = document.createElementNS(ns,'use');
    use.setAttribute('href','/static/icons.svg#'+name); svg.append(use);
    return svg;
  }
  const go = view => window.WiciAssistantMapHost.openView(view);
  async function situation() {
    await go('situation');
    if (window.WiciCartography.measuring()) $('measure-close').click();
    if ($('atlas3d-toggle').getAttribute('aria-pressed')==='true') window.WiciAtlas3D.close();
    window.WiciAtlas.resetDetails();
    $('map').scrollIntoView({block:'nearest'});
  }
  async function settings(input) {
    await situation();
    clearSearch();
    panel.open = true;
    const group = input.closest('.layer-group');
    if (group) group.open = true;
    const target = input.disabled ? group?.querySelector('summary') : input;
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'center'});
  }
  const groups = [...panel.querySelectorAll('.layer-group')];
  for (const group of groups) group.querySelector('summary').prepend(icon(group.dataset.symbol || 'stack'));
  function layers() {
    return [...panel.querySelectorAll('[data-wici-layer][id]')].map(input=>{
      const group = input.closest('.layer-group'), name = group?.querySelector('summary').textContent || 'Publikacje';
      const disabled = input.disabled ? ' · niedostępne' : input.checked ? ' · włączone' : '';
      return {input, title:input.dataset.wiciLayer, subtitle:name+disabled, symbol:group?.dataset.symbol || 'stack',
        keywords:[input.dataset.layerKind,input.dataset.layerArea,input.dataset.layerFields,input.id].join(' '),
        run:()=>settings(input)};
    });
  }
  const selected = b => b.getAttribute('aria-pressed') === 'true';
  function drawLayers() {
    const key = normalize(search.value), activeOnly = selected($('layer-active'));
    const filtering = activeOnly || Boolean(key);
    panel.classList.toggle('is-filtered',filtering);
    results.hidden = !filtering;
    const entries = layers();
    for (const group of groups) group.classList.toggle('has-data',
      entries.some(x=>x.input.checked && !x.input.disabled && group.contains(x.input)));
    if (!filtering) return;
    const controls = entries.filter(entry => matches(entry,key) &&
      (!activeOnly || (entry.input.checked && !entry.input.disabled && !entry.input.hasAttribute('data-layer-base'))));
    const focused = document.activeElement?.dataset.quick;
    results.replaceChildren();
    for (const {title,input,run} of controls) {
      const row = el('div',null,'layer-match');
      const open = button(title,run);
      open.dataset.quick = 'show-'+input.id;
      open.title = 'Otwórz ustawienia';
      row.append(open);
      if (input.checked && !input.disabled) {
        const status = el('small');
        status.dataset.progress = input.id;
        open.append(status);
      }
      if (input.type==='checkbox') {
        const toggle = button(input.disabled?'Niedostępna':input.checked?'Wyłącz':'Włącz',()=>input.click());
        toggle.dataset.quick = input.id;
        toggle.setAttribute('aria-pressed',String(input.checked && !input.disabled));
        toggle.setAttribute('aria-label',title);
        toggle.disabled = input.disabled;
        row.append(toggle);
      }
      results.append(row);
    }
    syncProgress();
    if (!controls.length) results.append(el('p',activeOnly?'Brak pasujących aktywnych warstw.':'Brak pasujących warstw.','muted'));
    if (focused) (results.querySelector('[data-quick="'+CSS.escape(focused)+'"]')||search).focus({preventScroll:true});
  }
  function syncProgress() {
    if (results.hidden) return;
    for (const status of results.querySelectorAll('[data-progress]')) {
      const row = $('layer-progress').querySelector('[data-layer="'+CSS.escape(status.dataset.progress)+'"]');
      const phase = row?.dataset.state || '';
      if (status.textContent !== phase) status.textContent = phase;
      status.classList.toggle('notice',['Niedostępna','Błąd odczytu','Dane częściowe'].includes(phase));
    }
  }
  new MutationObserver(syncProgress).observe($('layer-progress'),{subtree:true,attributes:true,attributeFilter:['data-state']});
  function clearSearch() {
    search.value = ''; $('layer-active').setAttribute('aria-pressed','false');
    drawLayers();
  }
  search.addEventListener('input',drawLayers);
  $('layer-active').addEventListener('click',event=>{
    event.currentTarget.setAttribute('aria-pressed',String(!selected(event.currentTarget)));
    drawLayers();
  });
  let dirty = false;
  function refresh() {
    if (dirty || !panel.open) return;
    dirty = true;
    queueMicrotask(()=>{dirty = false; if (panel.open) drawLayers();});
  }
  panel.addEventListener('toggle',()=>{if(panel.open) drawLayers(); else clearSearch();});
  // Blurring the search field also fires change between pointerdown and click.
  panel.addEventListener('change',event=>{
    if (event.target.matches('[data-wici-layer]')) refresh();
  },true);
  new MutationObserver(changes=>{
    if (changes.some(change=>change.target.matches('[data-wici-layer]'))) refresh();
  }).observe(panel,{subtree:true,attributes:true,attributeFilter:['disabled','checked']});
  const presets = [
    ['Pogoda','cloud',['radar-enabled','weather-wind','weather-rain']],
    ['Woda','water',['hydro-stations','hydro-warnings','gfm-enabled']],
    ['Podróż','road',['gddkia-enabled','trains-enabled','buses-enabled']],
    ['Pożary','scope',['fires-enabled','effis-enabled']],
    ['Powietrze','globe',['gios-enabled','weather-wind']],
    ['Niebo','plane',['aircraft-enabled','radar-enabled']]
  ];
  let undo = new Set(), applying = false;
  function apply(name,ids) {
    const controls = ids.map(layerControl).filter(Boolean);
    const added = controls.filter(input=>!input.disabled && !input.checked);
    const skipped = controls.filter(input=>input.disabled).map(input=>input.dataset.wiciLayer);
    if (added.length) {
      applying = true;
      try {for (const input of added) input.click();}
      finally {applying = false;}
      undo = new Set(added.filter(input=>input.checked));
      $('layer-undo').disabled = !undo.size;
    }
    $('preset-status').textContent = name+' · dodano '+added.filter(input=>input.checked).length+
      (skipped.length ? ' · niedostępne: '+skipped.join(', ') : '');
  }
  // Manually changed choices always win over an earlier preset.
  panel.addEventListener('change',e=>{
    if (!applying && undo.delete(e.target)) $('layer-undo').disabled = !undo.size;
  },true);
  $('layer-undo').addEventListener('click',()=>{
    for (const input of [...undo]) if (input.checked && !input.disabled) input.click();
    undo.clear(); $('layer-undo').disabled = true;
    $('preset-status').textContent = 'Cofnięto ostatni zestaw.';
  });
  for (const [name,symbol,ids] of presets) {
    const control = button(name,()=>apply(name,ids));
    control.title = ids.map(id=>$(id).dataset.wiciLayer).join(' · ');
    control.prepend(icon(symbol)); $('preset-options').append(control);
  }
  // Persist names and layer IDs only. Never replay a stored selector or a
  // general-purpose DOM action, even if the storage record has been edited.
  function layerControl(id) {
    const input = $(id);
    return input && panel.contains(input) && input.matches('input[type="checkbox"][data-wici-layer]:not([data-layer-base])') ? input : null;
  }
  const storageKey = 'wici.atlas.sets.v1';
  function savedPresets() {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey));
      if (!Array.isArray(stored)) return [];
      return stored.filter(row=>typeof row?.name==='string' && Array.isArray(row.ids)).map(row=>({
        name:row.name.slice(0,45),ids:[...new Set(row.ids.filter(id=>typeof id==='string' && layerControl(id)))]
      })).filter(row=>row.ids.length);
    } catch {return [];}
  }
  function savePresets(rows,message) {
    try {
      localStorage.setItem(storageKey,JSON.stringify(rows));
      $('preset-status').textContent = message;
      renderSaved();
      return true;
    } catch {
      $('preset-status').textContent = 'Przeglądarka zablokowała zapis zestawu.';
      return false;
    }
  }
  function renderSaved() {
    const list = $('preset-list');
    list.replaceChildren();
    for (const {name,ids} of savedPresets()) {
      const row = el('div',null,'layer-match');
      const add = button(name,()=>apply(name,ids));
      add.append(el('small',ids.map(id=>$(id).dataset.wiciLayer).join(' · ')));
      let armed = false;
      const remove = button('Usuń',()=>{
        if (!armed) {
          armed = true;
          remove.textContent = 'Potwierdź';
          remove.setAttribute('aria-label','Potwierdź usunięcie zestawu '+name);
          return;
        }
        savePresets(savedPresets().filter(row=>row.name!==name),'Usunięto zestaw „'+name+'”.');
        $('preset-name').focus();
      });
      remove.setAttribute('aria-label','Usuń zestaw '+name);
      remove.addEventListener('blur',()=>{
        armed=false; remove.textContent='Usuń'; remove.setAttribute('aria-label','Usuń zestaw '+name);
      });
      row.append(add,remove); list.append(row);
    }
  }
  $('preset-form').addEventListener('submit',event=>{
    event.preventDefault();
    const name = $('preset-name').value.trim(), rows = savedPresets();
    const ids = layers().map(entry=>entry.input).filter(input=>layerControl(input.id) && input.checked && !input.disabled).map(input=>input.id);
    if (!name || !ids.length) {
      $('preset-status').textContent = 'Podaj nazwę i włącz co najmniej jedną warstwę danych.';
    } else if (rows.some(row=>normalize(row.name)===normalize(name))) {
      $('preset-status').textContent = 'Zestaw o tej nazwie już istnieje.';
    } else if (savePresets([...rows,{name,ids}],'Zapisano zestaw „'+name+'”.')) {
      $('preset-name').value = '';
    }
  });
  $('own-presets').addEventListener('toggle',()=>{if ($('own-presets').open) renderSaved();});
  window.addEventListener('storage',event=>{if (event.key===storageKey) renderSaved();});
  $('reset-filters').addEventListener('click',async()=>{
    $('filters').elements.category.value = '';
    $('filters').elements.communication_type.value = '';
    $('include-active').checked = false;
    window.WiciPreferences.remember($('include-active'));
    window.WiciRegion?.select('');
    try {await changeDay(serverDay());} catch (err) {error(err);}
  });
  $('sample-open').addEventListener('click',e=>window.WiciFlightReplay.open(e.currentTarget,'/api/flight-replay/sample'));
  $('sky-open').addEventListener('click',e=>window.WiciMeteorNight.open(e.currentTarget));
  async function analysis(id) {
    await go('analysis');
    const target = $(id);
    if (target.closest('#analysis-tools')) $('analysis-tools').open = true;
    if (target.tagName === 'DETAILS') {
      target.open = true; target.querySelector('summary').focus();
    } else {target.focus(); target.click();}
  }
  function commands(key) {
    const views = [
      ['Sytuacja','map',()=>go('situation'),'Widok mapy'],
      ['Analiza','scope',()=>go('analysis'),'Eksplorator obiektów'],
      ['Źródła','database',()=>go('sources'),'Aktualność i błędy odczytu'],
      ['Symulacja lotu 3D','plane',async()=>{await situation(); $('sample-open').click();},'Scena demonstracyjna'],
      ['Noc meteorów','night',async()=>{await situation(); $('sky-open').click();},'Scena 3D'],
      ['Pomiar odległości','ruler',async()=>{await situation(); if(!selected($('map-measure'))) $('map-measure').click();},'Narzędzia mapy'],
      ['Zmień motyw','globe',()=>$('theme-toggle').click(),'Atlas i WICI Noc'],
      ['Asystent głosowy','scope',()=>{if($('assistant-panel').hidden)$('assistant-toggle').click();},'Sterowanie głosem']
    ].map(([title,symbol,run,subtitle])=>({title,subtitle,symbol,run}));
    const tools = [['Teczki analiz','dossiers'],['Graf powiązań','view-graph'],['Własne obszary','areas-open'],
      ['Reguły monitoringu','rules-open'],['Skrzynka zdarzeń','events-open'],['Obserwowane','watchlist'],
      ['Zapisane widoki','save-view']].map(([title,id])=>({title,symbol:'folder',subtitle:'Analiza',run:()=>analysis('analysis-'+id)}));
    const records = state.communications.map(item=>({title:item.title,subtitle:'Komunikat · '+item.source_name,
      keywords:locationText(item),symbol:'map',run:async()=>{await situation(); await selectCommunication(item.id);}}));
    const provinces = [...$('province').options].filter(o=>o.value).map(o=>({title:o.textContent,subtitle:'Filtr województwa',symbol:'pin',
      run:async()=>{await situation(); await window.WiciAssistantMapHost.setProvince(o.value,true);}}));
    const saved = savedPresets().map(({name,ids})=>({title:'Dodaj zestaw „'+name+'”',symbol:'stack',
      subtitle:ids.map(id=>$(id).dataset.wiciLayer).join(' · '),run:async()=>{
        await situation(); clearSearch(); panel.open=true; apply(name,ids);
        $('layer-panel').querySelector('summary').focus();
      }}));
    return [...views,...tools,...saved,...layers().filter(x=>x.input.type==='checkbox'),...provinces,...records]
      .filter(item=>matches(item,key)).slice(0,40);
  }
  function placeLabel(place) {
    const kind = {city:'Miasto',locality:'Miejscowość',district:'Część miasta'}[place.kind];
    const area = [place.parent || place.municipality,place.county,place.province].filter(part=>part && part!==place.name);
    return [kind,...new Set(area)].filter(Boolean).join(' · ');
  }
  async function mark(place,data) {
    await situation();
    const latlng = [place.lat,place.lon];
    const box = el('div',null,'place-pin');
    box.append(el('strong',place.name),el('p',placeLabel(place)),
      el('small',data.source+' · '+data.as_of));
    if (!window.WiciRegion.contains(...latlng)) box.append(el('p','Poza wybranym regionem danych.','notice'));
    state.map.setView(latlng,place.kind==='city'?11:13,{animate:false});
    L.popup({className:'place-result'}).setLatLng(latlng).setContent(box).openOn(state.map);
    $('map').focus({preventScroll:true});
  }
  let choices=[], index=0, timer, pending;
  function select(indexToShow) {
    if (!choices.length) {query.removeAttribute('aria-activedescendant'); return;}
    list.children[index]?.setAttribute('aria-selected','false');
    index=(indexToShow+choices.length)%choices.length;
    const node=list.children[index];
    query.setAttribute('aria-activedescendant',node.id);
    node.setAttribute('aria-selected','true');
    node.scrollIntoView({block:'nearest'});
  }
  function pick(i) {
    const entry = choices[i];
    if (!entry) return;
    dialog.close();
    Promise.resolve().then(entry.run).catch(error);
  }
  function render(rows,status) {
    const keep = index > 0 ? choices[index] : null;
    choices=rows; list.replaceChildren();
    for (const [i,row] of rows.entries()) {
      const option = el('div',null,'command-option');
      option.id='command-option-'+i; option.setAttribute('role','option');
      option.append(icon(row.symbol),el('strong',row.title),el('small',row.subtitle));
      option.addEventListener('click',()=>pick(i)); list.append(option);
    }
    if (!choices.length) list.append(el('p',status || 'Nie znaleziono wyników.','empty'));
    $('command-status').textContent = status || 'Wyniki · '+choices.length;
    select(Math.max(0,rows.indexOf(keep)));
  }
  function cancel() {clearTimeout(timer); pending?.abort();}
  function find() {
    cancel(); index=0;
    const key = normalize(query.value), local = commands(key);
    const suggest = key.length>=2;
    list.scrollTop = 0;
    render(local,suggest?'Szukam miejsc w PRNG…':'WICI · wyszukiwanie lokalne');
    if (!suggest) return;
    const controller = pending = new AbortController();
    timer = setTimeout(async()=>{
      try {
        const data = await api('/places/suggest?q='+encodeURIComponent(key),null,{signal:controller.signal});
        if (controller.signal.aborted) return;
        const places = data.items.map(place=>{
          const duplicate = data.items.some(other=>other!==place && other.name===place.name && placeLabel(other)===placeLabel(place));
          const position = duplicate ? ' · '+place.lat.toFixed(3)+'°N '+place.lon.toFixed(3)+'°E' : '';
          return {title:place.name,symbol:'pin',subtitle:placeLabel(place)+position,run:()=>mark(place,data)};
        });
        const first = local.filter(x=>normalize(x.title)===key);
        render([...first,...places,...local.filter(x=>!first.includes(x))]);
      } catch {
        if (!controller.signal.aborted) render(local,'Lokalny rejestr miejsc jest niedostępny.');
      }
    },170);
  }
  function open() {
    if (document.querySelector('dialog[open]')) return;
    query.value=''; dialog.showModal(); query.focus(); find();
  }
  $('command-open').querySelector('kbd').textContent = /Mac/.test(navigator.platform)?'⌘ K':'Ctrl K';
  $('command-open').addEventListener('click',open);
  $('assistant-search').addEventListener('click',()=>{
    $('assistant-close').click();
    open();
  });
  $('command-close').addEventListener('click',()=>dialog.close());
  query.addEventListener('input',find);
  dialog.addEventListener('close',()=>{if (!dialog.open) cancel();});
  dialog.addEventListener('keydown',e=>{
    if (e.key==='Escape') {e.preventDefault(); e.stopPropagation();dialog.close();}
    if (e.target!==query || e.isComposing) return;
    if (e.key==='ArrowDown' || e.key==='ArrowUp') {e.preventDefault(); select(index+(e.key==='ArrowDown'?1:-1));}
    if (e.key==='Enter') {e.preventDefault(); pick(index);}
  });
  document.addEventListener('keydown',e=>{
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='k') {e.preventDefault(); open();}
  });
})();

// Let the original players own frame selection, buffering, network access and
// visibility. Mirror the time of the displayed image, not the next radar request.
(() => {
  for (const [prefix,name] of [['radar','Radar'],['weather','Prognoza']]) {
    const source = $(prefix+'-hour'), player = $(prefix+'-play'), output = $(prefix+'-time');
    const row = el('div',null,'map-time'), play = el('button'), slider = el('input'), label = el('span');
    row.id = prefix+'-scrubber';
    play.type = 'button';
    slider.type = 'range'; slider.min = source.min; slider.step = source.step;
    slider.setAttribute('aria-label',source.getAttribute('aria-label')+' na mapie');
    row.append(play,label,slider);
    $('map-times').append(row);
    function sync() {
      row.hidden = source.disabled || Number(source.max) < 1;
      if (row.hidden) return;
      const active = player.getAttribute('aria-pressed') === 'true';
      play.textContent = active ? 'Ⅱ' : '▶';
      play.setAttribute('aria-pressed',String(active));
      play.setAttribute('aria-label',(active?'Wstrzymaj':'Odtwarzaj')+' · '+name);
      play.disabled = player.disabled;
      slider.max = source.max; slider.value = source.value;
      const stamp = output.textContent.replace(/^Klatka: /,'');
      slider.setAttribute('aria-valuetext',stamp);
      label.textContent = name+' · '+stamp.replace(' · Warszawa','');
      label.title = stamp;
    }
    const observer = new MutationObserver(sync);
    observer.observe(output,{childList:true});
    observer.observe(source,{attributes:true,attributeFilter:['disabled','max']});
    observer.observe(player,{attributes:true,attributeFilter:['aria-pressed','disabled']});
    play.addEventListener('click',()=>player.click());
    slider.addEventListener('input',()=>{
      source.value = slider.value;
      source.dispatchEvent(new Event('input',{bubbles:true}));
    });
    sync();
  }
})();
