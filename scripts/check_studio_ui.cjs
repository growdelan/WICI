// Run with Playwright against an isolated WICI demo (WICI_UI_URL).
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');

const url = new URL(process.env.WICI_UI_URL || 'http://127.0.0.1:8773');
const output = path.resolve(process.env.WICI_SCREENSHOT_DIR || 'tmp/studio-evidence');

async function run(browser, width) {
  const page = await browser.newPage({viewport:{width,height:width===390?844:900},locale:'pl-PL',reducedMotion:'reduce'});
  const errors = [], external = [];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(25000);
  await page.route('**/*',route=>{
    const target = new URL(route.request().url());
    if (target.origin === url.origin) return route.continue();
    external.push(target.origin);
    return route.abort();
  });
  const click = selector => page.locator(selector).first().click();
  const shot = name => page.screenshot({path:path.join(output,width+'-'+name+'.png')});
  async function search(text) {
    await page.keyboard.press('Control+k');
    await page.locator('#command-query').fill(text);
    await page.waitForFunction(()=>!document.getElementById('command-status').textContent.includes('Szukam'));
  }
  async function command(text) {
    await search(text);
    await page.keyboard.press('Enter');
    await page.locator('#command-palette').waitFor({state:'hidden'});
  }
  try {
    await page.goto(url.href);
    await page.locator('.province-card').first().waitFor();
    assert.equal(await page.evaluate(()=>state.health.mode),'demo');
    await shot('atlas');
    await click('#theme-toggle');
    await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
    await shot('night');
    await click('#theme-toggle');
    await click('#assistant-toggle');
    await click('#assistant-search');
    await page.locator('#command-query').waitFor();
    await page.keyboard.press('Escape');
    await search('lodz');
    assert.equal(await page.locator('#command-results strong').first().textContent(),'Łódź');
    await shot('search');
    await page.keyboard.press('Enter');
    await page.locator('.place-result').waitFor();
    assert.match(await page.locator('.place-result').innerText(),/GUGiK PRNG/);
    await click('#map-home');
    await click('#map-satellite');
    await page.waitForFunction(()=>document.querySelector('.leaflet-atlasMosaic-pane img')?.naturalWidth>0);
    await shot('satellite');
    await click('#map-satellite');
    await click('#map-focus');
    assert.equal(await page.locator('#map-focus').getAttribute('aria-pressed'),'true');
    await click('#map-measure');
    const map = page.locator('#map'), box = await map.boundingBox();
    for (const fraction of [.35,.58]) await map.click({position:{x:box.width*fraction,y:box.height*.52}});
    assert.match(await page.locator('#measure-text').innerText(),/km/);
    await shot('measure');
    await click('#measure-undo');
    assert.match(await page.locator('#measure-text').innerText(),/kolejny/);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    assert.equal(await page.locator('#map-focus').getAttribute('aria-pressed'),'false');
    await click('#layer-panel > summary');
    const filter = page.locator('#layer-query');
    await filter.fill('wiatr');
    await click('[data-quick="weather-wind"]');
    assert.equal(await page.locator('#weather-wind').isChecked(),true);
    await filter.fill('');
    await click('#preset-options button:has-text("Pogoda")');
    assert.equal(await page.locator('#weather-rain').isChecked(),true);
    await click('#layer-active');
    await page.locator('[data-progress="radar-enabled"]').filter({hasText:'Niedostępna'}).waitFor();
    await shot('active');
    await click('[data-quick="weather-rain"]');
    await click('#layer-active');
    await filter.fill('opady');
    await click('[data-quick="weather-rain"]');
    await filter.fill('');
    await click('#layer-undo');
    for (const id of ['weather-wind','weather-rain']) assert.equal(await page.locator('#'+id).isChecked(),true);
    assert.equal(await page.locator('#radar-enabled').isChecked(),false);
    await click('#layer-panel > summary');
    await command('Wiatr');
    await page.locator('#weather-mode').selectOption('forecast');
    await click('#layer-panel > summary');
    const slider = page.locator('#weather-scrubber input');
    await slider.waitFor(); await slider.press('ArrowRight');
    assert.equal(await page.locator('#weather-hour').inputValue(),'1');
    await click('#weather-scrubber button');
    await page.waitForFunction(()=>document.getElementById('weather-hour').value!=='1');
    await click('#weather-scrubber button');
    await shot('forecast');
    await click('#layer-panel > summary');
    await click('#own-presets summary');
    await page.locator('#preset-name').fill('Pogoda na jutro');
    await click('#preset-form button');
    assert.match(await page.locator('#preset-list').innerText(),/Pogoda na jutro/);
    await page.reload();
    await page.locator('.province-card').first().waitFor();
    await click('#layer-panel > summary');
    await filter.fill('wiatr');
    await click('[data-quick="weather-wind"]');
    assert.equal(await page.locator('#weather-wind').isChecked(),false);
    await click('#layer-panel > summary');
    await command('Pogoda na jutro');
    assert.equal(await page.locator('#weather-wind').isChecked(),true);
    await click('#own-presets summary');
    await click('#preset-list button:has-text("Usuń")');
    await click('#preset-list button:has-text("Potwierdź")');
    assert.equal(await page.locator('#preset-list').innerText(),'');
    await click('#layer-panel > summary');
    await click('.record');
    const version = await page.evaluate(()=>state.communications.find(item=>item.id===state.selected).document_version_id);
    await click('#details > .publication-analysis');
    await page.waitForFunction(v=>WiciWorkspace.getState()?.selectedVersion===v && WiciWorkspace.getSelectedObject(),version);
    await page.locator('#analysis-card-title').waitFor();
    await page.getByText('Wersja źródłowa 1',{exact:true}).first().waitFor();
    await shot('publication');
    await page.keyboard.press('Escape');
    await command('Analiza');
    await page.waitForFunction(()=>document.getElementById('analysis-export-page')?.disabled===false);
    const pending = page.waitForEvent('download');
    await click('#analysis-export-page');
    const csv = await fs.readFile(await (await pending).path(),'utf8');
    assert.match(csv,/^\ufeff"Nazwa";/);
    assert.match(csv,/"Strona katalogu";"demo"/);
    await shot('analysis');
    await command('Teczki analiz');
    assert.ok(await page.locator('#analysis-dossiers').evaluate(e=>e.open));
    await command('Źródła');
    await click('#source-filters [data-status="inactive"]');
    assert.equal(await page.locator('.source-card:not([data-group="inactive"]):visible').count(),0);
    await shot('sources');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
    console.log(width,'px passed');
  } catch (error) {
    await shot('failed'); console.error(errors,external); throw error;
  } finally {await page.close();}
}
async function checkReplay(browser) {
  const page = await browser.newPage({viewport:{width:1180,height:780},locale:'pl-PL'});
  const errors = [], external = [];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(45000);
  await page.route('**/*',route=>{
    const target = new URL(route.request().url());
    if (target.origin === url.origin || target.protocol==='blob:' || target.protocol==='data:') return route.continue();
    external.push(target.origin);
    return route.abort();
  });
  const control = id => page.locator('#flight-replay-'+id);
  const shot = name=>page.screenshot({path:path.join(output,'lot-'+name+'.png')});
  try {
    await page.goto(url.href);
    await page.locator('.province-card').first().waitFor();
    await page.locator('#sample-open').click();
    await page.locator('#flight-replay-dialog[data-state="ready"]').waitFor();
    await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('aircraft.gltf')));
    assert.equal(await control('dialog').getAttribute('data-camera'),'follow');
    assert.match(await control('velocity').textContent(),/km\/h/);
    const start = Number(await control('time').inputValue());
    await control('next').click();
    assert.equal(Number(await control('time').inputValue()),start+30);
    await page.keyboard.press('ArrowLeft');
    assert.equal(Number(await control('time').inputValue()),start+20);
    await control('play').click();
    await page.waitForFunction(t=>Number(document.getElementById('flight-replay-time').value)>t+22,start);
    await control('play').click();
    await shot('follow');
    await page.keyboard.press('3');
    assert.equal(await control('dialog').getAttribute('data-camera'),'orbit');
    await control('time').fill(String(start+145));
    await control('time').hover();
    await control('preview').waitFor();
    await shot('orbit');
    await page.setViewportSize({width:390,height:844});
    await control('follow').click();
    await page.waitForFunction(()=>document.querySelector('#flight-replay-follow').getAttribute('aria-pressed')==='true');
    await shot('phone');
    assert.ok(await control('dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await page.keyboard.press('Escape');
    await control('dialog').waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>document.activeElement.id),'sample-open');
    assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
    console.log('Offline sample WebGL passed');
  } finally {await page.close();}
}

(async()=>{
  assert.equal(url.hostname,'127.0.0.1');
  assert.equal((await (await fetch(new URL('/api/health',url))).json()).mode,'demo');
  await fs.mkdir(output,{recursive:true});
  const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']});
  try {
    if (process.argv.includes('--webgl')) await checkReplay(browser);
    else for(const width of [1440,390]) await run(browser,width);
  }
  finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
