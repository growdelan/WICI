'use strict';
// Reference geography stays below every data layer. The mosaic is static context.
window.WiciCartography = (() => {
  let map, mosaic, cities, satellite = false, measuring = false, osm = false;
  let points = [], line, capture;
  const byId = id => document.getElementById(id);
  const surface = byId('map');
  const locations = [
    ['Warszawa',52.23,21.01], ['Gdańsk',54.35,18.65], ['Poznań',52.41,16.93],
    ['Wrocław',51.11,17.04], ['Kraków',50.06,19.94], ['Łódź',51.76,19.46],
    ['Szczecin',53.43,14.55], ['Lublin',51.25,22.57], ['Białystok',53.13,23.17],
    ['Olsztyn',53.78,20.49], ['Rzeszów',50.04,22], ['Bydgoszcz',53.12,18.01],
    ['Zielona Góra',51.94,15.51], ['Kielce',50.87,20.63], ['Katowice',50.26,19.02],
    ['Opole',50.67,17.93], ['Toruń',53.01,18.61], ['Gorzów Wlkp.',52.73,15.24]
  ];
  let labelKey;
  function labels() {
    const key = [map.getZoom(), osm, satellite, ...state.cards.filter(card=>map.hasLayer(card)).map(card=>card.getLatLng().toString())].join('|');
    if (key === labelKey) return;
    labelKey = key;
    cities.clearLayers();
    if (map.getZoom() < 5 || map.getZoom() > 10 || (osm && !satellite)) return;
    const reserved = state.cards.filter(card => map.hasLayer(card)).map(card => {
      const p = map.latLngToContainerPoint(card.getLatLng());
      const size = map.getZoom() < 7 ? 23 : 76;
      return L.bounds(p.subtract([size,24]),p.add([size,24]));
    });
    for (const [name, lat, lng] of locations) {
      const p = map.latLngToContainerPoint([lat,lng]);
      const width = 12 + name.length * 6.6;
      // Try both sides of the actual city point, preferring the inside of Poland.
      const place = left => L.bounds(p.subtract([left?width:6,10]), p.add([left?6:width,10]));
      const left = [lng>22,lng<=22].find(side=>!reserved.some(other=>other.intersects(place(side))));
      if (left === undefined) continue;
      reserved.push(place(left));
      const label = document.createElement('span');
      if (left) label.className = 'towards-west';
      label.textContent = name;
      L.marker([lat,lng], {pane:'atlasCities', interactive:false, keyboard:false,
        icon:L.divIcon({className:'atlas-city',html:label,iconSize:[1,1],iconAnchor:[0,0]})}).addTo(cities);
    }
  }
  function updateZoom() {
    surface.classList.toggle('atlas-close',map.getZoom() >= 7);
    surface.classList.toggle('atlas-far',map.getZoom() < 6);
    labels();
  }
  function sync(baseVisible) {
    osm = baseVisible;
    if (!map) return;
    const visible = (!osm || satellite) && state.view !== 'sources' && !document.hidden;
    surface.classList.toggle('with-satellite',satellite);
    if (visible && !map.hasLayer(mosaic)) mosaic.addTo(map);
    if (!visible && map.hasLayer(mosaic)) map.removeLayer(mosaic);
    if (visible) state.administrativeLayer.setStyle({fillOpacity:0});
    if (visible !== map.hasLayer(cities)) {
      if (visible) cities.addTo(map);
      else cities.remove();
      labels();
    }
  }
  function focusMap(on) {
    const button = byId('map-focus');
    button.setAttribute('aria-pressed',String(on));
    button.title = on ? 'Pokaż komunikaty' : 'Powiększ obszar mapy';
    button.setAttribute('aria-label',button.title);
    document.body.classList.toggle('map-focused',on);
    if (!map || !surface.getClientRects().length) return;
    map.invalidateSize({animate:false,pan:true});
    if (on) surface.scrollIntoView({block:'nearest'});
  }
  function readDistance() {
    line.clearLayers();
    let distance = 0;
    for (let i=0; i<points.length; i++) {
      if (i) distance += points[i].distanceTo(points[i-1]);
      L.circleMarker(points[i],{radius:5,weight:2,fillOpacity:1,fillColor:'#ffffff',color:'#00635f',interactive:false}).addTo(line);
    }
    const route = {interactive:false,lineCap:'round'};
    if (points.length > 1) {
      L.polyline(points,{...route,weight:6,color:'#ffffff'}).addTo(line);
      L.polyline(points,{...route,weight:3,color:'#00635f',dashArray:'6 5'}).addTo(line);
    }
    byId('measure-undo').disabled = !points.length;
    const length = distance < 1000 ? Math.round(distance)+' m' : (distance/1000).toLocaleString('pl-PL',{maximumFractionDigits:2})+' km';
    byId('measure-text').textContent = points.length < 2 ? (points.length ? 'Wskaż kolejny punkt' : 'Wskaż początek na mapie') :
      length + ' · ' + (points.length-1) + ' odc.';
  }
  function measure(on) {
    if (!map || measuring === on) return;
    measuring = on;
    byId('map-measure').setAttribute('aria-pressed',String(on));
    byId('measure-bar').hidden = !on;
    surface.classList.toggle('is-measuring',on);
    if (on) {
      map.closePopup();
      line = L.layerGroup().addTo(map);
      capture = L.rectangle([[-85,-180],[85,180]], {pane:'measure',stroke:false,fillOpacity:0,bubblingMouseEvents:false})
        .addTo(map).on('click', e => {points.push(e.latlng); readDistance();});
      readDistance();
    } else {
      capture.remove(); line.remove(); points = [];
    }
  }
  function init(instance) {
    map = instance;
    for (const [name,z] of [['atlasMosaic',190],['atlasCities',412],['measure',670]]) {
      const pane = map.createPane(name);
      pane.style.zIndex = z;
      if (name !== 'measure') pane.style.pointerEvents = 'none';
    }
    cities = L.layerGroup();
    mosaic = L.imageOverlay('/static/geo/atlas-mercator.webp',[[48,13],[56,25]],{
      interactive:false,pane:'atlasMosaic',alt:'',
      attribution:'<a href="/notices" target="_blank" rel="noopener">ESA WorldCover 2021 · Copernicus</a>'
    });
    // A percentage clip follows Leaflet zoom/translation without per-frame projection.
    const border = state.geometries.get('PL').geometry.coordinates;
    const mercator = lat => Math.asinh(Math.tan(lat * Math.PI / 180));
    const top = mercator(56), height = top - mercator(48);
    const outline = border.filter((_,i)=>i%3===0).map(([lon,lat]) =>
      ((lon-13)*100/12).toFixed(3)+'% '+((top-mercator(lat))*100/height).toFixed(3)+'%');
    mosaic.on('add', () => mosaic.getElement().style.setProperty('--country','polygon('+outline.join(',')+')'));
    mosaic.on('error', () => {
      surface.classList.remove('with-satellite');
      byId('map-note').textContent = 'Mozaika ESA niedostępna. Widoczne granice PRG.';
    });
    L.control.scale({position:'bottomleft',imperial:false,maxWidth:86}).addTo(map);
    // Keep controls clear of credits when several data providers are active.
    const credits = map.attributionControl.getContainer();
    new ResizeObserver(() => {
      surface.parentElement.style.setProperty('--attribution-h',Math.ceil(credits.getBoundingClientRect().height)+'px');
    }).observe(credits);
    map.on('zoomend resize',updateZoom);
    updateZoom();
    byId('map-satellite').addEventListener('click', () => {
      satellite = !satellite;
      byId('map-satellite').setAttribute('aria-pressed',String(satellite));
      sync(osm); labels();
    });
    byId('map-focus').addEventListener('click',() => focusMap(!document.body.classList.contains('map-focused')));
    byId('map-home').addEventListener('click',() => {
      map.closePopup();
      window.WiciRegion.fitRegion();
    });
    byId('map-measure').addEventListener('click',() => measure(!measuring));
    byId('measure-undo').addEventListener('click',() => {points.pop(); readDistance();});
    byId('measure-close').addEventListener('click',() => measure(false));
    byId('atlas3d-toggle').addEventListener('click',() => measure(false));
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      if (measuring) measure(false);
      else if (document.body.classList.contains('map-focused')) focusMap(false);
    });
  }
  return {init,sync,labels:()=>{if(map) labels();},measuring:()=>measuring,viewChanged:()=>{measure(false);focusMap(false);}};
})();
