'use strict';
window.WiciFlightReplay = (() => {
  const $ = name => document.getElementById(`flight-replay-${name}`);
  const D = window.WiciFlightReplayData;
  const timeOfDay = new Intl.DateTimeFormat('pl-PL', {timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit'});
  const day = new Intl.DateTimeFormat('pl-PL', {timeZone: 'UTC', dateStyle: 'medium'});
  const clock = seconds => `${timeOfDay.format(seconds * 1000)} UTC`;
  const duration = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const color = value => window.Cesium.Color.fromCssColorString(value);
  const modes = ['overview','follow','orbit'];
  const controls = ['time','speed','play','back','next',...modes];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const metres = new Intl.NumberFormat('pl-PL',{maximumFractionDigits:0});
  const vertical = new Intl.NumberFormat('pl-PL',{maximumFractionDigits:1,signDisplay:'exceptZero'});
  let active = null;

  function pause(run) {
    cancelAnimationFrame(run.raf);
    run.playing = false;
    $('play').textContent = 'Odtwórz';
    $('play').setAttribute('aria-pressed', 'false');
    $('dialog').dataset.playing = 'false';
  }
  function release(run) {
    run.abort.abort();
    run.radarAbort?.abort();
    run.stopOrthophoto?.(); run.stopOrthophoto = null;
    $('basemap').hidden = true;
    pause(run);
    run.removeError?.();
    if (run.viewer && !run.viewer.isDestroyed()) {
      try { run.viewer.destroy(); } catch { /* An already lost WebGL context may not cleanly destroy. */ }
    }
    run.viewer = null;
    $('scene').replaceChildren();
  }
  function close() {
    const run = active;
    if (!run) return;
    active = null;
    release(run);
    if ($('dialog').open) $('dialog').close();
    const target = run.trigger?.isConnected && run.trigger.getClientRects().length ? run.trigger : document.getElementById('map');
    target?.focus({preventScroll: true});
  }
  function fail(run, message) {
    if (active !== run || run.failed) return;
    run.failed = true;
    release(run);
    $('dialog').dataset.state = 'error';
    controls.forEach(id => { $(id).disabled = true; });
    $('status').textContent = message;
  }
  function position(point) {
    return window.Cesium.Cartesian3.fromDegrees(point.lon, point.lat, point.alt_m);
  }
  function addTerrainContext(run) {
    const C = window.Cesium, viewer = run.viewer;
    const land = viewer.imageryLayers.addImageryProvider(new C.UrlTemplateImageryProvider({
      url: '/static/vendor/cesium/Assets/Textures/NaturalEarthII/{z}/{x}/{reverseY}.jpg',
      tilingScheme: new C.GeographicTilingScheme(), minimumLevel: 0, maximumLevel: 2,
      credit: new C.Credit('Natural Earth')
    }));
    land.brightness = .43;
    land.saturation = .53;
    const rectangle = C.Rectangle.fromDegrees(13,48,25,56);
    const satellite = viewer.imageryLayers.addImageryProvider(new C.UrlTemplateImageryProvider({
      url:'/static/geo/flight-satellite/{x}-{y}.webp', rectangle,
      tilingScheme:new C.GeographicTilingScheme({rectangle, numberOfLevelZeroTilesX:6, numberOfLevelZeroTilesY:4}),
      minimumLevel:0, maximumLevel:0, tileWidth:1024, tileHeight:1024,
      credit:new C.Credit('© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.')
    }));
    satellite.brightness = .91;
    satellite.saturation = .85;
    const cities = [['Warszawa',21.0122,52.2297], ['Łódź',19.456,51.7592], ['Poznań',16.9252,52.4064],
      ['Płock',19.7064,52.5468], ['Radom',21.1471,51.4027], ['Siedlce',22.2905,52.1677],
      ['Kraków',19.945,50.0647], ['Gdańsk',18.6466,54.352], ['Wrocław',17.0385,51.1079], ['Szczecin',14.5528,53.4285]];
    run.context = cities.map(([label, lon, lat]) => viewer.entities.add({position:C.Cartesian3.fromDegrees(lon, lat, 15),
      point:{pixelSize:3, color:color('#d6e3df')}, label:{text:label, font:'13px sans-serif', fillColor:color('#e1e9e6'),
        outlineColor:color('#0a1720'), outlineWidth:3, style:C.LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin:C.VerticalOrigin.BOTTOM, pixelOffset:new C.Cartesian2(0,-6),
        distanceDisplayCondition:new C.DistanceDisplayCondition(0,1250000)}}));
    loadBoundaries(run).catch(() => { /* The local raster and route remain available. */ });
  }
  async function loadBoundaries(run) {
    const res = await fetch('/static/geo/provinces.geojson', {signal: run.abort.signal});
    if (!res.ok) return;
    const geo = await res.json(), C = window.Cesium;
    if (active !== run || run.failed) return;
    for (const feature of geo.features) {
      const rings = feature.geometry.type === 'MultiPolygon' ? feature.geometry.coordinates.flat() : feature.geometry.coordinates;
      for (const ring of rings) run.context.push(run.viewer.entities.add({show:run.mode==='overview',polyline:{positions:C.Cartesian3.fromDegreesArray(ring.flat()),
        width:1, material:color('#aabcd0').withAlpha(.42), arcType:C.ArcType.NONE}}));
    }
    run.viewer.scene.requestRender();
  }
  function initScene(run, C) {
    // Force the separately vendored ESM workers. The bundle's classic worker
    // calls importScripts(blob:), which is outside WICI's script-src 'self'.
    window.CESIUM_WORKERS = undefined;
    const viewer = run.viewer = new C.Viewer($('scene'), {
      animation:false, timeline:false, baseLayerPicker:false, fullscreenButton:false, vrButton:false, geocoder:false,
      homeButton:false, infoBox:false, sceneModePicker:false, navigationHelpButton:false, selectionIndicator:false,
      baseLayer:false, terrainProvider:new C.EllipsoidTerrainProvider(), scene3DOnly:true, shouldAnimate:false,
      requestRenderMode:true, maximumRenderTimeChange:Infinity, skyBox:false, showRenderLoopErrors:false
    });
    viewer.resolutionScale = Math.min(1, 1.5 / (window.devicePixelRatio || 1));
    viewer.scene.globe.baseColor = color('#263e45');
    viewer.scene.globe.enableLighting = false;
    viewer.scene.globe.depthTestAgainstTerrain = false;
    viewer.scene.backgroundColor = color('#18334a');
    viewer.scene.globe.showGroundAtmosphere = true;
    viewer.scene.screenSpaceCameraController.minimumZoomDistance = 120;
    // Use a fixed daylight scene for legibility across recordings and playback speeds.
    viewer.scene.light = new C.DirectionalLight({direction:C.Cartesian3.normalize(new C.Cartesian3(-1,-.6,-.9),new C.Cartesian3()),intensity:2});
    run.removeError = viewer.scene.renderError.addEventListener(() => queueMicrotask(() => fail(run, 'Przerwano renderowanie 3D. Zamknij i ponownie otwórz odtworzenie.')));
    viewer.canvas.addEventListener('webglcontextlost', () => fail(run, 'Utracono dostęp do grafiki 3D. Zamknij i ponownie otwórz odtworzenie.'));
    addTerrainContext(run);
    run.positions = run.data.points.map(position);
    const legs = D.legs(run.data.points);
    const pathMaterial = new C.PolylineDashMaterialProperty({color:color('#e8f2f0').withAlpha(.85),dashLength:14});
    run.paths = legs.filter(leg=>leg.length>1).map(leg=>viewer.entities.add({polyline:{positions:leg.map(position),
      width:2, arcType:C.ArcType.NONE, material:pathMaterial}}));
    run.sphere = C.BoundingSphere.fromPoints(run.positions);
    run.routeGlow = new C.PolylineGlowMaterialProperty({color:color('#51ffdc'),glowPower:.23});
    run.trail = viewer.entities.add({id:'flight-replay-trail', polyline:{positions:[], width:9, arcType:C.ArcType.NONE,
      material:run.routeGlow}});
    run.vertical = viewer.entities.add({polyline:{positions:[], width:1.5, arcType:C.ArcType.NONE,
      material:new C.PolylineDashMaterialProperty({color:color('#ffc771').withAlpha(.88),dashLength:9})}});
    run.aircraft = viewer.entities.add({id:'flight-replay-aircraft', name:run.data.label,
      model:{uri:'/static/models/aircraft.gltf', minimumPixelSize:50, maximumScale:2300,
        silhouetteColor:color('#f0c781'), silhouetteSize:1.3},
      point:{pixelSize:5,color:color('#fff1bd')}, label:{text:run.data.label, font:'bold 13px sans-serif',
        pixelOffset:new C.Cartesian2(0,-36), fillColor:color('#ffe8bb'),outlineColor:color('#15232a'),
        outlineWidth:4, style:C.LabelStyle.FILL_AND_OUTLINE}});
    setView(run, run.data.sample ? 'follow' : 'overview');
    run.stopOrthophoto = window.WiciReplayOrthophoto.attach(C, viewer, {
      enabled:run.data.orthophoto_enabled === true && !run.data.demo,
      emptyTile:run.emptyTile, decode:decodeTileImage, report:basemap
    });
  }
  function setView(run, mode) {
    if (!run.viewer) return;
    run.mode = mode;
    const close = mode !== 'overview';
    run.aircraft.model.minimumPixelSize = close ? Math.min(395,run.viewer.canvas.clientWidth*.55) : 57;
    run.aircraft.model.silhouetteSize = close ? 0 : 1.3;
    for (const path of run.paths) path.show = !close;
    for (const mark of run.context) mark.show = !close;
    run.trail.polyline.width = close ? 2 : 8;
    run.trail.polyline.material = close ? color('#ebfffc').withAlpha(.55) : run.routeGlow;
    run.aircraft.label.show = !close;
    run.aircraft.point.show = !close;
    $('dialog').dataset.camera = mode;
    run.aircraft.label.pixelOffset = new window.Cesium.Cartesian2(0, mode === 'follow' ? -58 : -36);
    for (const id of modes) $(id).setAttribute('aria-pressed', String(mode === id));
    const C = window.Cesium, camera = run.viewer.camera;
    run.viewer.scene.screenSpaceCameraController.enableInputs = mode === 'overview';
    if (mode === 'overview') {
      camera.lookAtTransform(C.Matrix4.IDENTITY);
      const aspect = run.viewer.canvas.clientWidth / Math.max(1, run.viewer.canvas.clientHeight);
      const halfVertical = camera.frustum.fovy / 2;
      const halfHorizontal = Math.atan(Math.tan(halfVertical) * aspect);
      const distance = run.sphere.radius * 1.12 / Math.sin(Math.min(halfVertical, halfHorizontal));
      camera.viewBoundingSphere(run.sphere, new C.HeadingPitchRange(C.Math.toRadians(-18), C.Math.toRadians(-53), Math.max(14000, distance)));
      camera.lookAtTransform(C.Matrix4.IDENTITY);
    }
    draw(run);
  }
  function paintFlight(run, point, motion) {
    const C = window.Cesium;
    run.aircraft.show = run.trail.show = Boolean(point);
    run.vertical.show = Boolean(point) && run.mode === 'overview';
    if (!point) return;
    const pos = position(point);
    const heading = Number.isFinite(point.heading) ? point.heading : 0;
    run.aircraft.position = pos;
    run.aircraft.model.show = Number.isFinite(point.heading);
    run.aircraft.point.show = run.mode === 'overview' || !Number.isFinite(point.heading);
    // Cesium's glTF axis correction aligns this authored +X nose to north at zero heading.
    run.aircraft.orientation = C.Transforms.headingPitchRollQuaternion(pos, new C.HeadingPitchRoll(
      C.Math.toRadians(heading),reduced.matches ? 0 : -(motion?.bank || 0),motion?.pitch || 0));
    run.vertical.polyline.positions = [C.Cartesian3.fromDegrees(point.lon, point.lat), pos];
    const points = run.data.points, trail = [pos];
    for (let i = point.index; i >= 0 && point.time - points[i].time <= 300; i--) {
      if (i < point.index && points[i + 1].time - points[i].time > D.MAX_POSITION_GAP) break;
      if (points[i].time !== point.time) trail.push(run.positions[i]);
    }
    run.trail.polyline.positions = trail.reverse();
    if (run.mode !== 'overview') {
      // Frame the aircraft obliquely from the rear so its shape, the route and
      // horizon survive both the wide desktop viewport and a tall phone screen.
      const range = Math.min(22000, 3800 + Math.max(0,point.alt_m) * 1.2);
      const fovy = run.viewer.camera.frustum.fovy || C.Math.toRadians(40);
      const pitch = -Math.min(C.Math.toRadians(13), fovy * .22);
      const orbit = run.mode === 'orbit';
      const phase = reduced.matches ? 0 : (run.time-run.start) * Math.PI / 240;
      const azimuth = orbit ? 110 + C.Math.toDegrees(phase) : heading + 30;
      const elevation = orbit ? C.Math.toRadians(-29 - Math.sin(phase)*12) : pitch;
      run.viewer.camera.lookAt(pos, new C.HeadingPitchRange(C.Math.toRadians(azimuth), elevation, range));
    }
  }
  function setText(id, value) {if ($(id).textContent !== value) $(id).textContent = value;}
  function draw(run) {
    if (!run.viewer || run.failed) return;
    const point = D.sample(run.data.points, run.time);
    const motion = D.motion(run.data.points,point);
    paintFlight(run, point, motion);
    $('playhead').style.left = (100 * (run.time-run.start) / (run.end-run.start)) + '%';
    setText('velocity',motion ? metres.format(motion.speed * 3.6)+' km/h' : '—');
    setText('climb',motion ? vertical.format(motion.climb)+' m/s' : '—');
    $('time').value = String(Math.floor(run.time));
    const displayTime = clock(run.time);
    if ($('time').getAttribute('aria-valuetext') !== displayTime) $('time').setAttribute('aria-valuetext', displayTime);
    setText('clock', displayTime);
    setText('elapsed', `${duration(run.time - run.start)} / ${duration(run.end - run.start)}`);
    setText('date', day.format(run.time * 1000));
    setText('altitude', point ? `${metres.format(point.alt_m)} m` : '—');
    setText('heading', Number.isFinite(point?.heading) ? `${Math.round(point.heading) % 360}°` : '—');
    setText('status', run.data.sample ? 'Symulacja lotu' : !point ? 'Luka w zapisie pozycji.' : point.measured ? 'Pozycja z zapisu.' : 'Pozycja między zapisanymi pomiarami.');
    if (!run.data.sample) updateRadar(run);
    else setText('radar-time','Bez radaru · trasa demonstracyjna');
    run.viewer.scene.requestRender();
  }
  function tick(run, now) {
    if (active !== run || !run.playing || document.hidden) return;
    const delta = Math.max(0, (now - run.last) / 1000);
    run.last = now;
    run.time = Math.min(run.end, run.time + delta * Number($('speed').value));
    draw(run);
    if (run.time >= run.end) pause(run);
    else run.raf = requestAnimationFrame(next => tick(run, next));
  }
  function play() {
    const run = active;
    if (!run?.viewer || run.failed) return;
    if (run.playing) { pause(run); return; }
    if (run.time >= run.end) run.time = run.start;
    run.playing = true;
    run.last = performance.now();
    $('dialog').dataset.playing = 'true';
    $('play').textContent = 'Pauza';
    $('play').setAttribute('aria-pressed', 'true');
    run.raf = requestAnimationFrame(next => tick(run, next));
  }
  function renderProfile(run) {
    const points = run.data.points;
    let max = -Infinity, min = Infinity;
    for (const point of points) {min = Math.min(min, point.alt_m); max = Math.max(max, point.alt_m);}
    const x = point => 1000 * (point.time - run.start) / (run.end - run.start);
    const y = point => 29 - 25 * (point.alt_m - min) / Math.max(1, max - min);
    const path = D.legs(points).map(leg => leg.map((p,i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p).toFixed(1)}`).join(' ')).join(' ');
    $('profile').setAttribute('d', path);
    $('fill').setAttribute('d',D.legs(points).map(leg => 'M'+x(leg[0])+' 32 '+
      leg.map(p=>'L'+x(p).toFixed(1)+' '+y(p).toFixed(1)).join(' ')+' L'+x(leg.at(-1))+' 32 Z').join(' '));
    const changes = run.data.frames.filter(frame => frame.time > run.start && frame.time <= run.end);
    $('marks').setAttribute('d', changes.map(frame => `M${x(frame).toFixed(1)} 23v7`).join(' '));
  }
  function sources(data) {
    const p = $('sources'); p.replaceChildren();
    if (data.demo) p.append('Dane syntetyczne · ');
    for (const [label, name, href] of [['Lot', data.flight_source, data.flight_source_url], ['Radar', data.radar_source, data.radar_source_url]]) {
      if (label === 'Radar') p.append(' · ');
      p.append(`${label}: `);
      if (href && /^https:\/\//i.test(href)) {
        const link = document.createElement('a'); link.href = href; link.textContent = name;
        link.target = '_blank'; link.rel = 'noopener noreferrer'; p.append(link);
      } else p.append(name || 'nie podano');
    }
    $('note').hidden = false;
    const note = $('note').querySelector('p');
    note.textContent = [data.note,
      '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.',
      'Granice: PRG / GUGiK. Podkład ogólny: Natural Earth.'].filter(Boolean).join(' ');
    if (data.orthophoto_enabled && !data.demo) note.append(' Przy zbliżeniu kamery WICI doładowuje ortofotomapę GUGiK. Data nalotu zależy od miejsca i jest niezależna od czasu lotu i radaru.');
  }
  function basemap(state) {
    const info = $('basemap');
    if (!info.hidden && info.dataset.state === state) return;
    const photo = state === 'orthophoto' || state === 'partial';
    const link = document.createElement('a');
    link.href = photo ? 'https://www.geoportal.gov.pl/pl/dane/ortofotomapa-orto/' : 'https://esa-worldcover.org/en/data-access';
    link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.textContent = photo ? 'Ortofotomapa GUGiK' : 'Mozaika satelitarna ESA z 2021 r.';
    const detail = {orthophoto:' · data zdjęć jest niezależna od daty lotu.',
      partial:' · w lukach mozaika ESA z 2021 r. Daty zdjęć są niezależne od daty lotu.',
      loading:' · wczytywanie zdjęć lotniczych.', unavailable:' · zdjęcia lotnicze chwilowo niedostępne.',
      offline:' · tryb offline.'};
    info.replaceChildren('Podkład: ',link,detail[state] || '');
    info.dataset.state = state; info.hidden = false;
  }
  async function decodeTileImage(blob) {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = new Image(); image.src = objectUrl; await image.decode();
      return image;
    } finally {URL.revokeObjectURL(objectUrl);}
  }
  async function readTile(tile, signal) {
    const url = new URL(tile.url, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/flight-replay/tiles/')) throw Error('Nieprawidłowa ścieżka kafla.');
    const res = await fetch(url, {signal});
    if (!res.ok) throw Error('Brak kafla radaru.');
    return {tile, image:await decodeTileImage(await res.blob())};
  }
  function addRadar(run, items) {
    const C = window.Cesium, scheme = new C.WebMercatorTilingScheme();
    const groups = new Map();
    for (const item of items) {
      if (!groups.has(item.tile.z)) groups.set(item.tile.z, []);
      groups.get(item.tile.z).push(item);
    }
    for (const [z, group] of [...groups].sort(([a],[b]) => a-b)) {
      const images = new Map(); let bounds;
      for (const {tile, image} of group) {
        images.set(`${tile.x}/${tile.y}`, image);
        const rect = scheme.tileXYToRectangle(tile.x, tile.y, z);
        bounds = bounds ? C.Rectangle.union(bounds, rect) : rect;
      }
      // Serve original XYZ pixels through their own Web Mercator projection. Cesium
      // reprojects the raster, including interior rows, before draping it on the globe.
      const provider = {tilingScheme:scheme, rectangle:bounds, minimumLevel:z, maximumLevel:z,
        tileWidth:group[0].image.naturalWidth, tileHeight:group[0].image.naturalHeight,
        hasAlphaChannel:true, errorEvent:new C.Event(), getTileCredits() {return undefined;},
        requestImage(x, y, level) {return Promise.resolve(level === z && images.get(`${x}/${y}`) || run.emptyTile);}};
      const layer = run.viewer.imageryLayers.addImageryProvider(provider);
      layer.alpha = .86;
      run.radarLayers.push(layer);
    }
    run.viewer.scene.requestRender();
  }
  async function updateRadar(run) {
    const {frame, usable} = D.radarAt(run.data.frames, run.time);
    if (frame === run.radar && usable === run.radarUsable) return;
    run.radar = frame;
    run.radarUsable = usable;
    run.radarAbort?.abort();
    for (const layer of run.radarLayers) run.viewer.imageryLayers.remove(layer, true);
    run.radarLayers = [];
    if (!usable || !frame.tiles.length) {
      setText('radar-time', frame && !usable ? `Radar · ostatnia klatka ${clock(frame.time)} jest starsza niż 15 min` : 'Radar · brak klatki dla tej chwili');
      return;
    }
    const prefix = `Radar ${run.data.frames.indexOf(frame) + 1}/${run.data.frames.length} · ${clock(frame.time)}`;
    setText('radar-time', `${prefix} · wczytywanie`);
    const controller = run.radarAbort = new AbortController();
    try {
      const items = [], queue = frame.tiles.values();
      async function load() {
        for (const tile of queue) {
          if (controller.signal.aborted) return;
          try {items.push(await readTile(tile, controller.signal));} catch { /* A missing tile leaves its area transparent. */ }
        }
      }
      await Promise.all(Array.from({length: Math.min(4, frame.tiles.length)}, load));
      if (controller.signal.aborted || active !== run || run.failed) return;
      if (items.length) addRadar(run, items);
      setText('radar-time', !items.length ? `${prefix} · kafle niedostępne` : items.length < frame.tiles.length ?
        `${prefix} · ${items.length}/${frame.tiles.length} kafli` : prefix);
    } catch {
      if (active === run && !controller.signal.aborted) setText('radar-time', `${prefix} · kafle niedostępne`);
    }
  }
  async function open(trigger = document.activeElement, episodeUrl = '/api/flight-replay', assistantRef = null) {
    if (active) return;
    const run = active = {trigger, assistantRef, abort:new AbortController(), radarLayers:[], radar:undefined,
      playing:false, emptyTile:document.createElement('canvas')};
    run.emptyTile.width = run.emptyTile.height = 256;
    const dialog = $('dialog');
    dialog.dataset.state = 'loading'; dialog.dataset.playing = 'false';
    controls.forEach(id => { $(id).disabled = true; });
    $('time').min = '0'; $('time').max = '1'; $('time').value = '0'; $('time').removeAttribute('aria-valuetext');
    $('speed').value = '10'; $('profile').removeAttribute('d'); $('marks').removeAttribute('d'); $('sources').replaceChildren();
    $('basemap').hidden = true; $('basemap').replaceChildren(); delete $('basemap').dataset.state;
    setText('elapsed', '');
    $('example').hidden = $('banner').hidden = $('preview').hidden = true;
    $('fill').removeAttribute('d'); $('playhead').style.left = '0%';
    for (const mode of modes) $(mode).setAttribute('aria-pressed',String(mode==='overview'));
    $('note').hidden = true; $('note').open = false;
    for (const id of ['clock', 'altitude', 'heading','velocity','climb']) setText(id, '—');
    setText('date', ''); setText('radar-time', 'Radar · —');
    setText('title', 'Lot z radarem opadów'); setText('status', 'Wczytywanie lokalnego zapisu…');
    $('overview').setAttribute('aria-pressed','true'); $('follow').setAttribute('aria-pressed','false');
    dialog.showModal(); $('close').focus({preventScroll:true});
    try {
      const res = await fetch(episodeUrl, {signal:run.abort.signal});
      if (res.status === 404) {
        const message = (await res.json().catch(() => ({}))).detail;
        if (active === run && episodeUrl === '/api/flight-replay') $('example').hidden = false;
        throw Error(typeof message === 'string' ? message : 'Brak lokalnego zapisu lotu z radarem.');
      }
      if (!res.ok) throw Error('Nie udało się wczytać lokalnego zapisu lotu.');
      const data = await res.json();
      if (active !== run) return;
      if (!Array.isArray(data.points) || data.points.length < 2 || !Array.isArray(data.frames)) throw Error('Niepełne dane odtworzenia.');
      run.data = data; run.start = data.points[0].time; run.end = data.points.at(-1).time; run.time = run.start;
      $('banner').hidden = !data.sample;
      setText('title', data.label); sources(data); renderProfile(run);
      setText('status','Wczytywanie lokalnego silnika 3D…');
      const C = await window.WiciScene3D.loadEngine();
      if (active !== run) return;
      $('time').min = String(run.start); $('time').max = String(run.end); $('time').step = '1';
      initScene(run, C);
      if (run.failed) return;
      controls.forEach(id => { $(id).disabled = false; });
      dialog.dataset.state = 'ready';
    } catch (error) {
      if (active === run) fail(run, run.viewer || error.name === 'RuntimeError' ? 'Widok wymaga działającej grafiki WebGL 2. Zamknij i ponownie otwórz odtworzenie.' : error.message);
    }
  }
  $('example').addEventListener('click', () => {
    const trigger = active?.trigger;
    close();
    open(trigger,'/api/flight-replay/sample');
  });
  $('play').addEventListener('click', play);
  $('time').addEventListener('input', () => {
    if (!active?.viewer || active.failed) return;
    active.time = Number($('time').value); active.last = performance.now(); draw(active);
  });
  function seek(offset) {
    const run = active;
    if (!run?.viewer || run.failed) return;
    run.time = Math.max(run.start,Math.min(run.end,run.time+offset));
    run.last = performance.now(); draw(run);
  }
  $('back').addEventListener('click',()=>seek(-30));
  $('next').addEventListener('click',()=>seek(30));
  $('time').addEventListener('pointermove',e=>{
    if (!active?.viewer || active.failed) return;
    const rect = $('time').getBoundingClientRect();
    const fraction = Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width));
    const time = active.start + fraction*(active.end-active.start);
    const point = D.sample(active.data.points,time);
    const output = $('preview');
    output.style.left = 'clamp(90px,'+(fraction*100)+'%,calc(100% - 90px))';
    output.textContent = clock(time)+' · '+(point?metres.format(point.alt_m)+' m':'Luka');
    output.hidden = false;
  });
  for (const event of ['pointerleave','pointercancel','pointerup']) $('time').addEventListener(event,()=>$('preview').hidden=true);
  for (const mode of modes) $(mode).addEventListener('click', () => { if (active?.viewer) setView(active, mode); });
  $('close').addEventListener('click', close);
  // Atlas treats any click outside its layer panel as a dismissal. Keep the
  // originating panel open and focusable throughout this separate modal.
  $('dialog').addEventListener('click', event => event.stopPropagation());
  $('dialog').addEventListener('keydown', event => {
    if (event.key === 'Escape') {event.preventDefault(); event.stopPropagation(); close(); return;}
    if (!active?.viewer || event.target.closest('input,select,textarea,summary,a,#assistant-panel') ||
        event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.code === 'Space' && !event.repeat && !event.target.closest('button')) {event.preventDefault(); play();}
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {event.preventDefault(); seek(event.key==='ArrowLeft'?-10:10);}
    if (['1','2','3'].includes(event.key)) setView(active,modes[Number(event.key)-1]);
  });
  $('dialog').addEventListener('cancel', event => { event.preventDefault(); close(); });
  $('dialog').addEventListener('close', () => { if (!$('dialog').open) close(); });
  document.addEventListener('visibilitychange', () => {
    if (!active?.viewer) return;
    if (document.hidden) pause(active);
    active.viewer.useDefaultRenderLoop = !document.hidden;
    if (!document.hidden) active.viewer.scene.requestRender();
  });
  function assistantControl(action, {center, offset_seconds} = {}) {
    if (!active?.assistantRef || !active.viewer || active.failed) throw Error('Odtwarzacz wybranego rejsu nie jest gotowy.');
    if (action === 'replay_route' || action === 'replay_follow') {
      setView(active, action === 'replay_route' ? 'overview' : 'follow');
    } else if (action === 'replay_focus') {
      if (!Number.isFinite(center?.lat) || !Number.isFinite(center?.lon) ||
          Math.abs(center.lat) > 90 || Math.abs(center.lon) > 180) throw Error('Wybierz miejsce z katalogu WICI.');
      setView(active, 'overview');
      active.viewer.camera.setView({destination:window.Cesium.Cartesian3.fromDegrees(center.lon, center.lat, 3200),
        orientation:{heading:0, pitch:-Math.PI / 2, roll:0}});
      active.viewer.scene.requestRender();
    } else if (action === 'replay_seek') {
      const duration = Math.floor(active.end - active.start);
      if (!Number.isInteger(offset_seconds) || offset_seconds < 0 || offset_seconds > duration) {
        throw Error(`Wybierz sekundę od 0 do ${duration} od początku zapisu.`);
      }
      active.time = active.start + offset_seconds;
      active.last = performance.now();
      draw(active);
    } else if (action === 'replay_pause') {
      pause(active);
    } else if (action === 'replay_play' && !active.playing) {
      play();
    }
    return {view:active.mode, playing:active.playing, offset_seconds:Math.floor(active.time - active.start),
      duration_seconds:Math.floor(active.end - active.start)};
  }
  return {open, close, assistantControl, assistantSelection:() => active?.assistantRef || null};
})();
