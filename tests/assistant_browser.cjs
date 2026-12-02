// Real browser recorder and WICI map. Provider responses are controlled locally.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {server} = require('./helpers/vehicle3d_browser.cjs');

test('transcript precedes map action and a written result reopens the microphone', {timeout: 75000}, async t => {
  const app = await server();
  t.after(() => app.stop());
  const browser = await chromium.launch({args:['--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const external = [], errors = [], actions = [], recordings = [];
  let mode = 'demo', lastPlan = null;
  const lines = ['Przybliż Wałbrzych.', 'Znajdź tam Pod Zamcze.', 'Wróć do Wałbrzycha.'];
  const districtReply = 'Na mapie jest Podzamcze w Wałbrzychu. ' +
    'WICI przybliżyło kadr i zaznaczyło punkt odpowiadający tej dzielnicy. ' +
    'Podpis przy znaczniku zawiera nazwę dzielnicy oraz miasta, a mapa pokazuje okoliczne ulice.';
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.readings = []; window.testMics = [];
    const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async constraints => {
      const stream = await get(constraints);
      window.testMics.push(...stream.getAudioTracks()); return stream;
    };
    speechSynthesis.speak = utterance => window.readings.push(utterance.text);
  });
  const reply = page.locator('#assistant-reply'), send = page.locator('#assistant-send');
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== app.url) {external.push(url.origin); return route.abort();}
    if (url.pathname === '/api/assistant/status' && mode !== 'demo') {
      return route.fulfill({json:{enabled:mode==='ready',reason:mode,temporary_key:mode==='ready'}});
    }
    if (url.pathname === '/api/assistant/key') {
      assert.ok(req.headers()['x-csrf-token']); mode = req.method()==='POST' ? 'ready' : 'missing_key';
      return route.fulfill({status:204});
    }
    if (url.pathname === '/api/assistant/transcribe') {
      if (recordings.length === 1) assert.equal(url.searchParams.get('city'),'Wałbrzych');
      assert.ok(req.headers()['x-csrf-token'] && req.headers()['content-type'].startsWith('audio/'));
      assert.ok(req.postDataBuffer().length > 100); recordings.push(req.postDataBuffer().length);
      return route.fulfill({json:{text:lines[recordings.length-1]}});
    }
    if (url.pathname === '/api/assistant/turn') {
      const {messages} = req.postDataJSON(), last = messages.at(-1), n = recordings.length;
      assert.equal(await reply.locator('[data-speaker=user]').last().textContent(), 'Ty'+lines[n-1]);
      assert.equal(await page.evaluate(()=>window.testMics[0].enabled),false);
      assert.ok(await send.isHidden());
      if (last.role === 'user') {
        if (n === 3) {lastPlan = route; return;}
        const args = n===1 ? {place:'Wałbrzych',kind:'city'} : {place:'Pod Zamcze',kind:'district'};
        const name = 'show_place';
        return route.fulfill({json:{call:{id:'call'+n,type:'function',function:{name,arguments:JSON.stringify(args)}}}});
      }
      const result = JSON.parse(last.content);
      assert.equal(result.city,'Wałbrzych');
      if (n===2) assert.equal(result.district,'Podzamcze');
      actions.push(result);
      return route.fulfill({json:{text:n === 1 ? 'Na mapie jest '+result.place+'.' : districtReply}});
    }
    return route.continue();
  });
  await page.goto(app.url);
  await page.locator('#assistant-toggle').click();
  await page.getByText('Tryb demonstracyjny działa offline.',{exact:false}).waitFor();
  assert.ok(await page.locator('#assistant-start').isDisabled());
  await page.locator('#assistant-close').click(); mode = 'missing_key';
  await page.locator('#assistant-toggle').click();
  await page.locator('#assistant-key').fill('local-test-credential');
  await page.locator('#assistant-key-form button').click();
  await page.locator('#assistant-start').click();
  await send.waitFor();
  await page.locator('#assistant-mute').click();
  assert.equal(await page.evaluate(()=>window.testMics[0].enabled), false);
  await page.locator('#assistant-mute').click();
  for (let i=0; i<2; i++) {
    await send.waitFor();
    await page.waitForTimeout(300);
    await send.click();
    await page.waitForFunction(count=>document.querySelectorAll('#assistant-reply [data-speaker=assistant]').length===count,i+1);
    await send.waitFor();
    assert.equal(await page.evaluate(()=>window.testMics[0].enabled),true);
  }
  assert.equal(actions[1].district,'Podzamcze');
  assert.equal(actions[1].camera.zoom,15);
  assert.ok(Math.abs(actions[1].camera.lat-50.82261)<.001 && Math.abs(actions[1].camera.lon-16.27578)<.001);
  assert.equal(await reply.locator('[data-speaker=assistant]').last().textContent(),'WICI'+districtReply);
  assert.equal(await reply.locator('p').count(),4);
  assert.deepEqual(await page.evaluate(()=>window.readings),[]);
  assert.equal(await page.locator('#assistant-panel audio, #assistant-audio').count(),0);
  await send.waitFor(); await page.waitForTimeout(300); await send.click();
  await page.waitForFunction(()=>document.querySelector('#assistant-status').textContent.includes('Wykonuję'));
  const saved = page.locator('#flight-replay-open');
  for (const section of await saved.locator('xpath=ancestor::details').all()) {
    if (!await section.evaluate(el=>el.open)) await section.locator(':scope > summary').press('Enter');
  }
  await saved.press('Enter');
  await page.locator('#flight-replay-dialog #assistant-stop').click();
  await page.waitForFunction(()=>window.testMics[0].readyState==='ended');
  if (lastPlan) await lastPlan.fulfill({json:{text:'Nieaktualny wynik'}});
  assert.equal(await reply.locator('[data-speaker=assistant]').count(),2);
  await page.locator('#assistant-forget').click(); await page.locator('#assistant-key').waitFor();
  assert.ok(await page.evaluate(()=>[localStorage,sessionStorage].every(s=>!JSON.stringify(s).includes('local-test-credential'))));
  assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
});
