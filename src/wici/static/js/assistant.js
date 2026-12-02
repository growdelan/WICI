(() => {
  const byId = id => document.getElementById('assistant-' + id);
  const panel = byId('panel'), toggle = byId('toggle'), start = byId('start'), stop = byId('stop');
  const mute = byId('mute'), status = byId('status'), reply = byId('reply');
  let current = null, availability = null, statusRequest = 0;
  const reasons = {
    missing_key: 'Dodaj klucz, aby rozpocząć rozmowę.',
    demo: 'Tryb demonstracyjny działa offline. Aby rozmawiać z asystentem, uruchom WICI w trybie zwykłym.',
  };
  function showState(message) {
    const active = Boolean(current);
    start.hidden = active;
    start.disabled = !availability?.enabled;
    mute.hidden = !current?.ready;
    mute.setAttribute('aria-pressed', String(current?.muted === true));
    mute.textContent = current?.muted ? 'Włącz mikrofon' : 'Wycisz';
    stop.hidden = !active;
    byId('send').hidden = current?.phase !== 'listening';
    byId('key-form').hidden = active || availability?.reason !== 'missing_key';
    byId('forget').hidden = active || !availability?.temporary_key;
    status.textContent = message;
  }
  async function checkStatus() {
    const request = ++statusRequest;
    showState('Sprawdzam dostępność…');
    try {
      const response = await fetch('/api/assistant/status', {cache: 'no-store'});
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (request !== statusRequest || current) return;
      availability = data;
      showState(data.enabled ? 'Gotowy do rozmowy.' : reasons[data.reason] || 'Asystent jest wyłączony.');
    } catch {
      if (request !== statusRequest || current) return;
      availability = null;
      showState('Nie udało się odczytać ustawień asystenta. Otwórz panel ponownie.');
    }
  }
  async function localHeaders(contentType, signal) {
    const health = await fetch('/api/health', {signal, cache: 'no-store'});
    if (!health.ok) throw new Error('Nie udało się połączyć z WICI.');
    const {csrf_token} = await health.json();
    return {'Content-Type': contentType, 'X-CSRF-Token': csrf_token};
  }
  async function updateKey(forget) {
    const input = byId('key'), submit = byId('key-form').querySelector('button');
    submit.disabled = byId('forget').disabled = true;
    const key = input.value.trim();
    input.value = '';
    try {
      const response = await fetch('/api/assistant/key', {method: forget ? 'DELETE' : 'POST',
        headers: await localHeaders('text/plain'), body: forget ? undefined : key});
      if (!response.ok) throw new Error();
      await checkStatus();
    } catch {
      showState('Nie udało się zmienić klucza. Sprawdź ustawienia i spróbuj ponownie.');
    } finally { submit.disabled = byId('forget').disabled = false; }
  }
  function end(message = 'Rozmowa zakończona.') {
    const session = current;
    if (!session) return;
    current = null;
    clearInterval(session.tick);
    session.abort.abort();
    if (session.recorder?.state === 'recording') session.recorder.stop();
    session.stream?.getTracks().forEach(track => track.stop());
    session.context?.close().catch(() => {});
    window.WiciAssistantFlights?.reset();
    window.WiciAssistantMap?.reset?.();
    showState(message);
  }
  function phase(session, name, message) {
    if (session !== current) return;
    session.phase = name;
    session.stream?.getAudioTracks().forEach(track => {track.enabled = name === 'listening';});
    showState(message);
  }
  async function post(session, path, body, type) {
    const response = await fetch('/api/assistant/' + path, {signal: session.abort.signal, method: 'POST',
      headers: {'Content-Type': type, 'X-CSRF-Token': session.token}, body});
    if (!response.ok) {
      const problem = await response.json().catch(() => ({}));
      throw Error(typeof problem.detail === 'string' ? problem.detail : 'Nie udało się wykonać polecenia w WICI.');
    }
    return response.json();
  }
  function appendLine(role, text) {
    const line = document.createElement('p'), label = document.createElement('strong');
    line.dataset.speaker = role;
    label.textContent = role === 'user' ? 'Ty' : 'WICI';
    line.append(label, document.createTextNode(text));
    reply.append(line);
    reply.scrollTop = reply.scrollHeight;
  }
  async function reason(session, text) {
    const tools = window.WiciAssistantTools;
    const context = await tools.execute('get_map_context', {});
    const turn = [{role:'user', content:JSON.stringify({polecenie:text, widok:context})}];
    const calls = new Set();
    for (let round = 0; round < 14; round++) {
      if (current !== session) return;
      const messages = session.history.flat().concat(turn);
      const body = JSON.stringify({messages, tools:tools.functions});
      if (new Blob([body]).size > 490000 || messages.length > 190) {
        if (!session.history.length) throw Error('Polecenie przekroczyło rozmiar kontekstu. Zawęź wyszukiwanie.');
        session.history.shift(); round--; continue;
      }
      const result = await post(session, 'turn', body, 'application/json');
      if (current !== session) return;
      if (!result.call) {
        if (!result.text) throw Error('Model nie podał wyniku.');
        session.history.push([...turn, {role:'assistant', content:result.text}]);
        if (session.history.length > 12) session.history.shift();
        return result.text;
      }
      const call = result.call;
      if (calls.has(call.id)) throw Error('Model ponownie przysłał wykonane polecenie.');
      calls.add(call.id);
      let output;
      try {
        output = await tools.execute(call.function.name, JSON.parse(call.function.arguments), () => current === session);
      } catch (error) {output = {ok:false, message:error.message};}
      const content = JSON.stringify(output);
      turn.push({role:'assistant', tool_calls:[call]}, {role:'tool', tool_call_id:call.id,
        content:content.length <= 145000 ? content : '{"ok":false,"message":"Zawęź wyszukiwanie lub wybierz kolejną stronę."}'});
    }
    throw Error('Osiągnięto limit kroków. Sprawdź ostatni stan mapy i doprecyzuj polecenie.');
  }
  function listen(session, notice = '') {
    if (current !== session) return;
    if (session.muted) { phase(session, 'muted', notice || 'Mikrofon wyciszony.'); return; }
    const recorder = new MediaRecorder(session.stream, session.format);
    session.recorder = recorder;
    const chunks = [];
    let heard = false, started = performance.now(), lastSound = started;
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => { if (current === session) end('Błąd nagrywania mikrofonu. Rozpocznij rozmowę ponownie.'); };
    recorder.onstop = async () => {
      if (current !== session || recorder !== session.recorder) return;
      if (session.phase !== 'transcribing') return;
      try {
        const recording = new Blob(chunks, {type:recorder.mimeType});
        const city = window.WiciAssistantMap.context().city;
        const path = city ? 'transcribe?' + new URLSearchParams({city}) : 'transcribe';
        const data = await post(session, path, recording, recording.type);
        if (current !== session) return;
        if (!data.text) {listen(session, 'Nie rozpoznano słów. Możesz powtórzyć.'); return;}
        appendLine('user', data.text);
        phase(session, 'working', 'Wykonuję polecenie w WICI…');
        // The transcript is in the log before the request that can produce a map action.
        const answer = await reason(session, data.text);
        if (current !== session) return;
        appendLine('assistant', answer);
        listen(session);
      } catch (error) { if (current === session) listen(session, error.message); }
    };
    recorder.start();
    phase(session, 'listening', notice || 'Słucham. Możesz mówić.');
    const samples = new Float32Array(session.analyser.fftSize);
    session.tick = setInterval(() => {
      if (current !== session || recorder !== session.recorder) return;
      session.analyser.getFloatTimeDomainData(samples);
      let power = 0;
      for (const sample of samples) power += sample * sample;
      const now = performance.now();
      if (Math.sqrt(power / samples.length) > 0.012) {heard = true; lastSound = now;}
      if (heard && (now - lastSound > 1300 || now - started > 45000)) finishRecording(session);
      else if (!heard && now - started > 15000) {
        // Discard idle capture. No audio leaves the browser during silence.
        clearInterval(session.tick); recorder.stop(); listen(session);
      }
    }, 60);
  }
  function finishRecording(session) {
    if (session.phase !== 'listening') return;
    clearInterval(session.tick);
    phase(session, 'transcribing', 'Rozpoznaję słowa…');
    session.recorder.stop();
  }
  function discardRecording(session) {
    clearInterval(session.tick);
    if (session.recorder?.state === 'recording') session.recorder.stop();
    session.recorder = null;
  }
  async function begin() {
    if (current || !availability?.enabled) return;
    const session = {abort:new AbortController(), history:[], muted:false, phase:'starting'};
    current = session;
    reply.replaceChildren();
    showState('Czekam na dostęp do mikrofonu…');
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || !window.AudioContext) {
        throw Error('Ta przeglądarka nie obsługuje nagrywania mikrofonu.');
      }
      const mimeType = ['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t));
      if (!mimeType) throw Error('Przeglądarka nie udostępnia obsługiwanego formatu nagrania.');
      session.format = {mimeType, audioBitsPerSecond:64000};
      session.context = new AudioContext();
      await session.context.resume();
      const stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}});
      if (current !== session) {stream.getTracks().forEach(track => track.stop());return;}
      session.stream = stream;
      stream.getAudioTracks().forEach(track => {track.onended = () => {if (current === session) end('Mikrofon został odłączony.');};});
      const source = session.context.createMediaStreamSource(stream);
      session.analyser = session.context.createAnalyser();
      source.connect(session.analyser);
      session.token = (await localHeaders('application/json', session.abort.signal))['X-CSRF-Token'];
      session.ready = true;
      listen(session);
    } catch (error) {
      if (current === session) end(error.name === 'NotAllowedError' ? 'Przeglądarka odmówiła dostępu do mikrofonu.' : error.message);
    }
  }

  function closePanel() {
    end();
    byId('key').value = '';
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }
  function placePanel() {
    // Native modal dialogs make everything outside the dialog inert, including the stop button.
    const dialogs = document.querySelectorAll('dialog[open]');
    const dialog = dialogs[dialogs.length - 1];
    const parent = dialog || document.body;
    if (panel.parentElement !== parent) parent.append(panel);
    const header = dialog?.querySelector('.aircraft3d-header, .ar-header, .fr-header, .mn-header');
    const toolbar = header || document.querySelector('.topbar-actions');
    if (toggle.parentElement !== toolbar) {
      if (header) header.insertBefore(toggle, header.lastElementChild);
      else toolbar.prepend(toggle);
    }
  }
  toggle.addEventListener('click', () => {
    if (!panel.hidden) return closePanel();
    placePanel();
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    checkStatus();
    byId('close').focus();
  });
  byId('close').addEventListener('click', closePanel);
  byId('key-form').addEventListener('submit', event => { event.preventDefault(); updateKey(false); });
  byId('forget').addEventListener('click', () => updateKey(true));
  start.addEventListener('click', begin);
  stop.addEventListener('click', () => end());
  mute.addEventListener('click', () => {
    if (!current?.ready) return;
    current.muted = !current.muted;
    if (current.phase === 'listening') {
      discardRecording(current);
      phase(current, 'muted', 'Mikrofon wyciszony.');
    } else if (current.phase === 'muted') listen(current);
    else showState(status.textContent);
  });
  byId('send').addEventListener('click', () => {if (current) finishRecording(current);});
  const observer = new MutationObserver(placePanel);
  document.querySelectorAll('dialog').forEach(dialog => observer.observe(dialog, {attributes: true, attributeFilter: ['open']}));
  window.addEventListener('pagehide', () => end());
})();
