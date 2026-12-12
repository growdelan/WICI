"""Public offline tools must not touch the live providers or private recordings."""
from itertools import pairwise

from fastapi.testclient import TestClient

from wici.app import create_app
from wici.config import Config


def demo(tmp_path):
    config = Config()
    return TestClient(create_app(True, root=tmp_path, config=config),
                      base_url=f'http://127.0.0.1:{config.port}')


def test_quick_search_is_local_and_preserves_polish_names(tmp_path, monkeypatch):
    def forbidden(*args, **kwargs):
        raise AssertionError('Suggestions must never call WFS')

    monkeypatch.setattr('wici.places.search_live_places', forbidden)
    with demo(tmp_path) as client:
        url = '/api/places/suggest'
        result = client.get(url, params={'q': 'lodz'}).json()
        assert result == client.get(url, params={'q': 'ŁÓDŹ'}).json()
        assert result['source'] == 'GUGiK PRNG' and result['as_of']
        city = result['items'][0]
        assert city['name'] == 'Łódź' and city['kind'] == 'city'
        assert city['province'] and 51 < city['lat'] < 52 and 19 < city['lon'] < 20
        many = client.get(url, params={'q': 'wa'}).json()['items']
        assert len(many) == 8 == len({row['id'] for row in many})
        assert client.get(url, params={'q': '  '}).json()['items'] == []
        assert client.get(url, params={'q': 'w'}).status_code == 422
        assert client.get(url, params={'q': 'wa'}, headers={'Sec-Fetch-Site': 'cross-site'}).status_code == 403


def test_fictional_replay_is_available_without_private_data(tmp_path):
    with demo(tmp_path) as client:
        url = '/api/flight-replay'
        assert client.get(url).status_code == 404
        assert client.get(url+'/sample', headers={'Origin': 'https://other.invalid'}).status_code == 403
        sample = client.get(url+'/sample').json()
        assert sample['demo'] and sample['sample'] and 'Symulacja' in sample['flight_source']
        assert not sample['frames'] and not sample['orthophoto_enabled']
        points = sample['points']
        assert len(points) == 241
        assert all(b['time']-a['time'] == 5 for a, b in pairwise(points))
        assert all(48 < p['lat'] < 56 and 13 < p['lon'] < 25 for p in points)
        assert client.get(url).status_code == 404
        assert not (tmp_path/'var/live').exists()


def test_static_compression_preserves_images_ranges_and_api(tmp_path):
    with demo(tmp_path) as client:
        client.headers.update({'Accept-Encoding': 'gzip'})
        url = '/static/geo/provinces.geojson'
        full = client.get(url)
        assert full.headers['content-encoding'] == 'gzip'
        assert 'Accept-Encoding' in full.headers['vary']
        part = client.get(url, headers={'Range': 'bytes=0-31'})
        assert part.status_code == 206 and part.content == full.content[:32]
        assert 'content-encoding' not in part.headers
        image = client.get('/static/geo/atlas-mercator.webp')
        assert image.content.startswith(b'RIFF') and 'content-encoding' not in image.headers
        assert 'content-encoding' not in client.get('/api/flight-replay/sample').headers
