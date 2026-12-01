// Chromium talks to a local WebRTC peer. The DEMO server rejects all upstream requests.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {server} = require('./helpers/vehicle3d_browser.cjs');

async function localAnswer(offer) {
  const peer = window.testPeer = new RTCPeerConnection({iceServers: []});
  const context = window.testAudio = new AudioContext();
  const source = context.createOscillator();
  const dest = context.createMediaStreamDestination();
  source.connect(dest);
  source.start();
  await context.resume();
  peer.addTrack(dest.stream.getAudioTracks()[0], dest.stream);
  peer.ondatachannel = ({channel}) => {
    window.testChannel = channel;
    channel.onmessage = ({data}) => {
      const event = JSON.parse(data);
      window.testIncoming.push(event);
      if (event.type === 'session.update') channel.send(JSON.stringify({type: 'session.updated'}));
      if (event.type === 'response.create') channel.send(JSON.stringify({
        type: 'response.output_audio_transcript.done', transcript: 'Test lokalny: wykonano polecenie.',
      }));
    };
  };
  await peer.setRemoteDescription({type: 'offer', sdp: offer});
  await peer.setLocalDescription(await peer.createAnswer());
  if (peer.iceGatheringState !== 'complete') {
    await new Promise(resolve => peer.addEventListener('icegatheringstatechange', () => {
      if (peer.iceGatheringState === 'complete') resolve();
    }));
  }
  return peer.localDescription.sdp;
}

async function sendTool(page, name, args, duplicate = false) {
  const id = 'test-' + name;
  await page.evaluate(({name, args, id, duplicate}) => {
    const channel = window.testChannel;
    const response = {id, status: 'completed', output: [
      {type: 'function_call', call_id: id, name, arguments: JSON.stringify(args), status: 'completed'},
    ]};
    channel.send(JSON.stringify({type: 'response.created', response: {id}}));
    channel.send(JSON.stringify({type: 'response.done', response}));
    if (duplicate) channel.send(JSON.stringify({type: 'response.done', response}));
  }, {name, args, id, duplicate});
  return id;
}

async function readToolResult(page, id) {
  const result = await page.waitForFunction(id => window.testIncoming.find(event =>
    event.type === 'conversation.item.create' && event.item.call_id === id)?.item, id);
  return JSON.parse((await result.jsonValue()).output);
}

async function callTool(page, name, args) {
  const id = await sendTool(page, name, args);
  const output = await readToolResult(page, id);
  assert.notEqual(output.ok, false, output.message);
  return output;
}

test('real local voice connection, unavailable modes, map command and modal microphone teardown',
  {timeout: 90000}, async t => {
    const app = await server();
    t.after(() => app.stop());
    const browser = await chromium.launch({args: [
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required', '--allow-loopback-in-peer-connection',
    ]});
    t.after(() => browser.close());
    const page = await browser.newPage({viewport: {width: 1440, height: 900}});
    page.setDefaultTimeout(15000);
    const external = [], errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.testIncoming = [];
      window.testMics = [];
      window.testCSP = [];
      document.addEventListener('securitypolicyviolation', event => {
        window.testCSP.push([event.violatedDirective, event.blockedURI]);
      });
      const media = navigator.mediaDevices, get = media.getUserMedia.bind(media);
      media.getUserMedia = async constraints => {
        const stream = await get(constraints);
        window.testMics.push(...stream.getAudioTracks());
        return stream;
      };
    });
    let mode = 'demo', calls = 0;
    const exampleKey = 'test-fixture-credential', keyRequests = [];
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== app.url) {
        external.push(url.origin);
        return route.abort();
      }
      if (url.pathname === '/api/assistant/status' && mode !== 'demo') {
        return route.fulfill({json: {enabled: mode === 'ready', reason: mode, temporary_key: mode === 'ready'}});
      }
      if (url.pathname === '/api/assistant/key') {
        assert.ok(request.headers()['x-csrf-token']);
        assert.equal(request.headers()['content-type'], 'text/plain');
        keyRequests.push(request.method());
        if (request.method() === 'POST') {
          assert.equal(mode, 'missing_key');
          assert.equal(request.postData(), exampleKey);
          mode = 'ready';
        } else {
          assert.equal(request.method(), 'DELETE');
          assert.equal(mode, 'ready');
          assert.equal(request.postData(), null);
          mode = 'missing_key';
        }
        return route.fulfill({status: 204});
      }
      if (url.pathname === '/api/assistant/session') {
        calls++;
        assert.equal(mode, 'ready');
        assert.ok(request.headers()['x-csrf-token']);
        assert.equal(request.headers()['content-type'], 'application/sdp');
        const sdp = await page.evaluate(localAnswer, request.postData());
        return route.fulfill({contentType: 'application/sdp', body: sdp});
      }
      return route.continue();
    });
    await page.goto(app.url);
    const toggle = page.locator('#assistant-toggle'), start = page.locator('#assistant-start');
    await toggle.click();
    await page.getByText('Tryb demonstracyjny działa offline.', {exact: false}).waitFor();
    assert.ok(await start.isDisabled());
    await page.locator('#assistant-close').click();
    mode = 'missing_key';
    await toggle.click();
    await page.waitForFunction(() => /klucz/i.test(document.querySelector('#assistant-status').textContent));
    assert.ok(await start.isDisabled());
    assert.equal(calls, 0);
    assert.equal(await page.evaluate(() => window.testMics.length), 0);
    const keyField = page.locator('#assistant-key');
    await keyField.fill(exampleKey);
    await page.locator('#assistant-key-form button[type=submit]').click();
    await page.locator('#assistant-forget').waitFor();
    assert.equal(await keyField.inputValue(), '');
    assert.ok(await start.isEnabled());
    assert.equal(calls, 0);
    await start.click();
    await page.waitForFunction(() => window.testIncoming.some(event => event.type === 'session.update')
      && !document.querySelector('#assistant-mute').hidden);
    assert.equal(calls, 1);
    assert.ok(await page.evaluate(() => window.testIncoming[0].session.tools.some(tool => tool.name === 'set_layer')));
    await page.waitForFunction(() => document.querySelector('#assistant-audio').currentTime > 0);
    await page.waitForFunction(async () => Array.from((await window.testPeer.getStats()).values())
      .some(report => report.type === 'inbound-rtp' && report.kind === 'audio' && report.packetsReceived > 0));
    await page.locator('#assistant-mute').click();
    assert.ok(await page.evaluate(() => !window.testMics[0].enabled));
    await page.locator('#assistant-mute').click();
    assert.ok(await page.evaluate(() => window.testMics[0].enabled));

    // Hold a single read across a second utterance. Both response.done events
    // describe the same call, as can happen when an already-seen event is replayed.
    const checkpoint = await page.evaluate(() => {
      const tools = window.WiciAssistantTools, execute = tools.execute;
      window.testSlowCalls = 0;
      tools.execute = function(name, ...args) {
        if (name !== 'get_map_context') return execute(name, ...args);
        window.testSlowCalls++;
        return new Promise(resolve => {
          window.testFinishRead = () => {
            tools.execute = execute;
            resolve({map_result: 'obsolete-test-reading'});
          };
        });
      };
      return window.testIncoming.length;
    });
    const interruptedId = await sendTool(page, 'get_map_context', {}, true);
    await page.waitForFunction(() => typeof window.testFinishRead === 'function');
    await page.evaluate(() => window.testChannel.send(JSON.stringify({type: 'input_audio_buffer.speech_started'})));
    await page.locator('#assistant-status').getByText('Słucham…').waitFor();
    await page.evaluate(() => window.testFinishRead());
    assert.deepEqual(await readToolResult(page, interruptedId), {ok: false, interrupted: true});
    await callTool(page, 'open_view', {view: 'sources'});
    await page.locator('.tab.active[data-view="sources"]').waitFor();
    await page.locator('#assistant-reply').getByText('Test lokalny: wykonano polecenie.').waitFor();
    const turns = await page.evaluate(checkpoint => window.testIncoming.slice(checkpoint), checkpoint);
    assert.deepEqual(turns.map(event => event.item?.call_id || event.type),
      [interruptedId, 'test-open_view', 'response.create']);
    assert.ok(!JSON.stringify(turns).includes('obsolete-test-reading'));
    assert.equal(await page.evaluate(() => window.testSlowCalls), 1);
    // Both completions arrive after the next utterance. A duplicate must not
    // reinterpret a stale response as a fresh layer command.
    const publications = page.locator('#communications-enabled'), wasEnabled = await publications.isChecked();
    await page.evaluate(enabled => {
      const channel = window.testChannel;
      const response = {id: 'obsolete-turn', status: 'completed', output: [
        {type: 'function_call', call_id: 'obsolete-layer', name: 'set_layer', status: 'completed',
          arguments: JSON.stringify({layer: 'communications', enabled})},
      ]};
      channel.send(JSON.stringify({type: 'response.created', response: {id: response.id}}));
      channel.send(JSON.stringify({type: 'input_audio_buffer.speech_started'}));
      for (let i = 0; i < 2; i++) channel.send(JSON.stringify({type: 'response.done', response}));
    }, !wasEnabled);
    const layer = await callTool(page, 'set_layer', {layer: 'water_stations', enabled: true});
    assert.equal(layer.enabled, true);
    assert.ok(await page.locator('#hydro-stations').isChecked());
    assert.equal(await publications.isChecked(), wasEnabled);
    assert.ok(await page.evaluate(() => window.testIncoming.filter(event => event.item?.call_id === 'obsolete-layer')
      .every(event => JSON.parse(event.item.output).interrupted === true)));
    const savedFlight = page.locator('#flight-replay-open');
    for (const section of await savedFlight.locator('xpath=ancestor::details').all()) {
      if (!await section.evaluate(el => el.open)) await section.locator(':scope > summary').press('Enter');
    }
    await savedFlight.press('Enter');
    await page.locator('#flight-replay-dialog[open] #assistant-stop').click();
    await page.waitForFunction(() => window.testMics[0].readyState === 'ended'
      && window.testChannel.readyState === 'closed' && document.querySelector('#assistant-audio').srcObject === null);
    await page.locator('#assistant-forget').click();
    await keyField.waitFor();
    assert.ok(await start.isDisabled());
    assert.deepEqual(keyRequests, ['POST', 'DELETE']);
    assert.ok(await page.evaluate(key => [localStorage, sessionStorage, window.testIncoming].every(
      data => !JSON.stringify(data).includes(key)), exampleKey));
    const player = page.locator('#flight-replay-dialog[open]');
    await player.locator('#assistant-close').click();
    await player.locator('#assistant-toggle').click();
    await player.locator('#assistant-key').waitFor();
    await player.locator('#assistant-close').click();
    await player.locator('#flight-replay-close').click();
    await page.locator('.topbar-actions #assistant-toggle').waitFor();
    assert.deepEqual(await page.evaluate(() => window.testCSP), []);
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
    await page.evaluate(async () => { window.testPeer.close(); await window.testAudio.close(); });
  });
