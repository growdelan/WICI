import asyncio
import json
from contextlib import contextmanager
from email import policy
from email.parser import BytesParser

import httpx
import pytest
from fastapi.testclient import TestClient

from wici.app import create_app
from wici.assistant import CALLS_URL, MODEL
from wici.config import Config
from wici.scheduler import INTERVALS

ORIGIN = 'http://127.0.0.1:8765'
SESSION = '/api/assistant/session'
STATUS = '/api/assistant/status'
OFFER = b'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
ANSWER = b'v=0\r\nm=audio 30000 UDP/TLS/RTP/SAVPF 111\r\n'
KEY = 'local-test-credential'


@contextmanager
def application(root, handler, *, key=KEY, demo=False):
    config = Config(assistant={'api_key': key}, sources={name: {'enabled': False} for name in INTERVALS})
    network = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    try:
        with TestClient(create_app(demo, root=root, config=config, client=network), base_url=ORIGIN) as client:
            token = client.get('/api/health').json()['csrf_token']
            client.headers.update({'Origin': ORIGIN, 'X-CSRF-Token': token, 'Content-Type': 'application/sdp'})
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


def test_webrtc_signaling_contract(tmp_path):
    received = []

    def openai(request):
        assert str(request.url) == CALLS_URL and request.method == 'POST'
        assert request.headers['Authorization'] == f'Bearer {KEY}'
        assert 'X-CSRF-Token' not in request.headers
        message = BytesParser(policy=policy.default).parsebytes(
            b'Content-Type: ' + request.headers['Content-Type'].encode() + b'\r\n\r\n' + request.content)
        fields = {part.get_param('name', header='Content-Disposition'): part.get_payload(decode=True)
                  for part in message.iter_parts()}
        assert fields['sdp'] == OFFER
        received.append(json.loads(fields['session']))
        return httpx.Response(201, content=ANSWER, headers={'Location': '/private-session-location'})

    with application(tmp_path, openai) as client:
        status = client.get(STATUS)
        assert status.json() == {'enabled': True, 'reason': 'ready', 'model': MODEL}
        assert not received
        response = client.post(SESSION, content=OFFER)
        assert response.status_code == 200 and response.content == ANSWER
        assert response.headers['Content-Type'] == 'application/sdp'
        assert response.headers['Cache-Control'] == 'no-store'
        assert 'Location' not in response.headers
    assert len(received) == 1
    assert received[0]['type'] == 'realtime' and received[0]['model'] == MODEL
    assert received[0]['audio']['output']['voice'] and 'polsku' in received[0]['instructions']


def test_temporary_key_round_trip(tmp_path, monkeypatch):
    monkeypatch.delenv('OPENAI_API_KEY', raising=False)
    auth = []

    def openai(request):
        auth.append(request.headers['Authorization'])
        return httpx.Response(201, content=ANSWER)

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
        assert client.post(SESSION, content=OFFER).status_code == 200
        assert client.delete(path).status_code == 204
        assert client.get(STATUS).json()['reason'] == 'missing_key'
        assert client.post(SESSION, content=OFFER).status_code == 503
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
        assert client.post(SESSION, content=OFFER).status_code == code


def test_invalid_requests_rejected_before_provider(tmp_path):
    def offline(request):
        pytest.fail('Unexpected outbound request')

    with application(tmp_path, offline) as client:
        for header, value in [('X-CSRF-Token', ''), ('Origin', 'https://other.invalid'), ('Sec-Fetch-Site', 'cross-site')]:
            assert client.post(SESSION, headers={header: value}, content=OFFER).status_code == 403
        assert client.post(SESSION, headers={'Host': 'other.invalid'}, content=OFFER).status_code == 400
        assert client.post(SESSION, headers={'Content-Type': 'text/plain'}, content=OFFER).status_code == 415
        assert client.post(SESSION, content=OFFER + b'x' * 65536).status_code == 413
        assert client.post(SESSION, content=b'something else').status_code == 400


@pytest.mark.parametrize(('upstream', 'code'), [(401, 502), (403, 502), (429, 429), (500, 502),
                                                (307, 502), (200, 502), ('timeout', 504), ('offline', 502)])
def test_openai_errors_are_local_and_redacted(tmp_path, upstream, code):
    def openai(request):
        assert str(request.url) == CALLS_URL
        if upstream == 'timeout':
            raise httpx.ReadTimeout(KEY, request=request)
        if upstream == 'offline':
            raise httpx.ConnectError(KEY, request=request)
        return httpx.Response(upstream, text=KEY, headers={'Location': 'https://other.invalid/private'})

    with application(tmp_path, openai) as client:
        response = client.post(SESSION, content=OFFER)
        assert response.status_code == code and response.json()['detail']
        assert KEY not in response.text and 'other.invalid' not in response.text
