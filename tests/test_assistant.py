import asyncio
import json
from contextlib import contextmanager
from email import policy
from email.parser import BytesParser

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from wici.app import create_app
from wici.assistant import BODY_LIMITS, MODEL, RESPONSES, TRANSCRIPTIONS, read_response, tool_choice
from wici.config import Config
from wici.scheduler import INTERVALS

ORIGIN = 'http://127.0.0.1:8765'
TRANSCRIBE = '/api/assistant/transcribe'
TURN = '/api/assistant/turn'
STATUS = '/api/assistant/status'
AUDIO = b'RIFFtestaudio'
KEY = 'local-test-credential'


@contextmanager
def application(root, handler, *, key=KEY, demo=False):
    config = Config(assistant={'api_key': key}, sources={name: {'enabled': False} for name in INTERVALS})
    network = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    try:
        with TestClient(create_app(demo, root=root, config=config, client=network), base_url=ORIGIN) as client:
            token = client.get('/api/health').json()['csrf_token']
            client.headers.update({'Origin': ORIGIN, 'X-CSRF-Token': token, 'Content-Type': 'audio/wav'})
            yield client
    finally:
        asyncio.run(network.aclose())


def test_key_sources_legacy_config_and_masking(tmp_path, monkeypatch):
    monkeypatch.setenv('OPENAI_API_KEY', 'env-test-credential')
    local_config = tmp_path / 'config.local.toml'
    local_config.write_text('[llm]\napi_key = "retired"')
    assert Config.load(tmp_path).assistant.key() == 'env-test-credential'
    local_config.write_text(f'[assistant]\napi_key = "  {KEY}  "')
    config = Config.load(tmp_path)
    assert config.assistant.key() == KEY
    assert KEY not in repr(config)
    assert KEY not in config.model_dump_json()


async def test_named_city_uses_a_destination_while_relative_zoom_stays_available():
    async def choose(text):
        return await tool_choice({'role':'user', 'content':json.dumps({'polecenie':text})}, {'show_place','move_map'})
    for text in ['Przybliż mapę w Wałbrzychu.', 'Pokaż mi mapę we Wrocławiu', 'Przenieś mapę do Wałbrzycha.']:
        assert await choose(text) == {'type':'function', 'name':'show_place'}
    for text in ['Przybliż o dwa kroki.', 'Przybliż mapę w tym miejscu', 'Przybliż mapę w Wałbrzychu i włącz radar.']:
        assert await choose(text) == 'required'


def test_transcription_and_grounded_turn_use_separate_requests(tmp_path):
    received = []
    function = {'name': 'show_place', 'parameters': {'type': 'object'}, 'description': 'Pokaż miejsce'}
    reasoning = {'type': 'reasoning', 'id': 'rs_1', 'encrypted_content': 'opaque'}
    fn = {'name': 'show_place', 'arguments': '{"place":"Podzamcze"}'}
    action = {'type': 'function_call', 'call_id': 'call_1', **fn}
    call = {'id': 'call_1', 'type': 'function', 'function': fn, 'reasoning': [reasoning]}

    def openai(request):
        assert request.headers['Authorization'] == f'Bearer {KEY}'
        assert 'X-CSRF-Token' not in request.headers
        if str(request.url) == TRANSCRIPTIONS:
            message = BytesParser(policy=policy.default).parsebytes(
                b'Content-Type: ' + request.headers['Content-Type'].encode() + b'\r\n\r\n' + request.content)
            fields = {part.get_param('name', header='Content-Disposition'): part.get_payload(decode=True)
                      for part in message.iter_parts()}
            assert fields['file'] == AUDIO and fields['languages[]'] == b'pl'
            hints = [part.get_payload(decode=True).decode() for part in message.iter_parts()
                     if part.get_param('name', header='Content-Disposition') == 'keywords[]']
            assert 'Podzamcze' in hints and 'Wałbrzych' in hints
            return httpx.Response(200, json={'text': 'Pod Zamcze'})
        assert str(request.url) == RESPONSES
        body = json.loads(request.content)
        assert body['model'] == 'gpt-6.1-terra'
        assert not body['store'] and not body['parallel_tool_calls']
        assert body['tools'] == [{'type': 'function', 'strict': False, **function}]
        received.append(body['tool_choice'])
        if body['input'][-1].get('role') == 'user':
            output = [{**reasoning, 'summary': []}, action]
        else:
            assert body['input'][-3:] == [{**reasoning, 'summary': []}, action, {
                'type': 'function_call_output', 'call_id': 'call_1', 'output': '{"place":"Podzamcze"}'}]
            output = [{'type': 'message', 'phase': 'final_answer',
                       'content': [{'type': 'output_text', 'text': 'Na mapie jest Podzamcze.'}]}]
        return httpx.Response(200, json={'status': 'completed', 'output': output})

    with application(tmp_path, openai) as client:
        assert client.get(STATUS).json() == {'enabled': True, 'reason': 'ready', 'model': MODEL}
        assert client.post(TRANSCRIBE, params={'city':'Wałbrzych'}, content=AUDIO).json() == {'text': 'Pod Zamcze'}
        body = {'messages': [{'role': 'user', 'content': 'Pod Zamcze'}], 'tools': [function]}
        headers = {'Content-Type': 'application/json'}
        assert client.post(TURN, json=body, headers=headers).json() == {'call': call}
        body['messages'].extend([{'role': 'assistant', 'tool_calls': [call]},
                                 {'role': 'tool', 'tool_call_id': call['id'], 'content': '{"place":"Podzamcze"}'}])
        response = client.post(TURN, json=body, headers=headers)
        assert response.json() == {'text': 'Na mapie jest Podzamcze.'}
        assert response.headers['Cache-Control'] == 'no-store'
    assert received == ['required', 'auto']


@pytest.mark.parametrize(('status', 'output'), [
    ('incomplete', [{'type': 'message', 'content': [{'type': 'output_text', 'text': 'Gotowe.'}]}]),
    ('completed', [{'type': 'message', 'phase': 'commentary',
                    'content': [{'type': 'output_text', 'text': 'Sprawdzam.'}]}]),
    ('completed', [{'type': 'function_call', 'name': 'other_tool', 'call_id': 'call_1', 'arguments': '{}'}]),
    ('completed', [{'type': 'function_call', 'name': 'show_place', 'call_id': 'call_1', 'arguments': '[]'}]),
    ('completed', [{'type': 'function_call', 'name': 'show_place', 'call_id': i, 'arguments': '{}'}
                   for i in ('call_1', 'call_2')]),
])
def test_unfinished_responses_and_invalid_actions_are_rejected(status, output):
    with pytest.raises(HTTPException) as error:
        read_response({'status': status, 'output': output}, {'show_place'})
    assert error.value.status_code == 502


def test_temporary_key_round_trip(tmp_path, monkeypatch):
    monkeypatch.delenv('OPENAI_API_KEY', raising=False)
    auth = []

    def openai(request):
        auth.append(request.headers['Authorization'])
        return httpx.Response(200, json={'text':'Rozpoznano.'})

    path = '/api/assistant/key'
    headers = {'Content-Type': 'text/plain'}
    with application(tmp_path, openai, key='') as client:
        rejected = client.post(path, headers={**headers, 'Origin': 'https://other.invalid'}, content=KEY)
        assert rejected.status_code == 403
        assert client.post(path, headers=headers, content='invalid value').status_code == 400
        assert client.get(STATUS).json()['reason'] == 'missing_key'
        assert client.post(path, headers=headers, content=KEY).status_code == 204
        status = client.get(STATUS)
        assert status.json()['temporary_key'] and KEY not in status.text
        assert client.post(TRANSCRIBE, content=AUDIO).status_code == 200
        assert client.delete(path).status_code == 204
        assert client.get(STATUS).json()['reason'] == 'missing_key'
        assert client.post(TRANSCRIBE, content=AUDIO).status_code == 503
    assert auth == [f'Bearer {KEY}']
    assert not (tmp_path / 'config.local.toml').exists()


@pytest.mark.parametrize(('demo', 'configured'), [(True, ''), (False, 'permanent')])
def test_temporary_key_respects_demo_and_config(tmp_path, monkeypatch, demo, configured):
    monkeypatch.delenv('OPENAI_API_KEY', raising=False)
    with application(tmp_path, lambda _: pytest.fail('Unexpected outbound request'), demo=demo, key=configured) as client:
        response = client.post('/api/assistant/key', content=KEY, headers={'Content-Type': 'text/plain'})
        assert response.status_code == 409 and KEY not in response.text


@pytest.mark.parametrize(('demo', 'key', 'reason', 'code'), [
    (True, KEY, 'demo', 409), (False, '', 'missing_key', 503)])
def test_unavailable_modes_do_not_call_openai(tmp_path, monkeypatch, demo, key, reason, code):
    monkeypatch.delenv('OPENAI_API_KEY', raising=False)

    def offline(request):
        pytest.fail('Unexpected outbound request')

    with application(tmp_path, offline, key=key, demo=demo) as client:
        assert client.get(STATUS).json() == {'enabled': False, 'reason': reason, 'model': MODEL}
        assert client.post(TRANSCRIBE, content=AUDIO).status_code == code


def test_invalid_requests_rejected_before_provider(tmp_path):
    def offline(request):
        pytest.fail('Unexpected outbound request')

    with application(tmp_path, offline) as client:
        for header, value in [('X-CSRF-Token', ''), ('Origin', 'https://other.invalid'), ('Sec-Fetch-Site', 'cross-site')]:
            assert client.post(TRANSCRIBE, headers={header: value}, content=AUDIO).status_code == 403
        assert client.post(TRANSCRIBE, headers={'Host': 'other.invalid'}, content=AUDIO).status_code == 400
        assert client.post(TRANSCRIBE, headers={'Content-Type': 'text/plain'}, content=AUDIO).status_code == 415
        assert client.post(TRANSCRIBE, content=b'x' * (BODY_LIMITS[TRANSCRIBE] + 1)).status_code == 413
        assert client.post(TRANSCRIBE, content=b'').status_code == 400


@pytest.mark.parametrize(('upstream', 'code'), [(401, 502), (403, 502), (429, 429), (500, 502),
                                                (307, 502), (200, 502), ('timeout', 504), ('offline', 502)])
def test_openai_errors_are_local_and_redacted(tmp_path, upstream, code):
    def openai(request):
        assert str(request.url) == TRANSCRIPTIONS
        if upstream == 'timeout':
            raise httpx.ReadTimeout(KEY, request=request)
        if upstream == 'offline':
            raise httpx.ConnectError(KEY, request=request)
        return httpx.Response(upstream, text=KEY, headers={'Location': 'https://other.invalid/private'})

    with application(tmp_path, openai) as client:
        response = client.post(TRANSCRIBE, content=AUDIO)
        assert response.status_code == code and response.json()['detail']
        assert KEY not in response.text and 'other.invalid' not in response.text
