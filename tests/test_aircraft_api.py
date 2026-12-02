"""Aircraft endpoint integration remains local-only and demo stays offline."""
import shutil
import subprocess
from pathlib import Path

from fastapi.testclient import TestClient

from wici.app import create_app


def test_aircraft_demo_endpoint_and_cross_origin(tmp_path):
    with TestClient(create_app(demo=True, root=tmp_path), base_url='http://127.0.0.1:8765') as client:
        response = client.get('/api/aircraft')
        assert response.status_code == 200
        data = response.json()
        assert data['items'] == [] and data['demo']
        assert data['refresh_seconds'] == 10
        assert data['source_name'] == 'adsb.fi' and data['source_url'] == 'https://adsb.fi/'
        assert client.get('/api/aircraft', headers={'Sec-Fetch-Site': 'cross-site'}).status_code == 403
        html = client.get('/').text
        assert 'id="aircraft-enabled"' in html and '/static/js/aircraft.js' in html
        aircraft_panel = html.split('aria-label="Samoloty nad Polską"')[1].split('<hr>')[0]
        assert 'https://adsb.fi/' in aircraft_panel and 'ADSB.lol' not in aircraft_panel
        assert 'użytek osobisty, niekomercyjny' in aircraft_panel
        assert client.get('/static/js/aircraft.js').status_code == 200


def test_aircraft_ui_lifecycle():
    import pytest
    node = shutil.which('node')
    if node is None:
        pytest.skip('Node.js is needed for the browser lifecycle regression')
    subprocess.run([node, 'tests/aircraft_ui.cjs'], cwd=Path(__file__).resolve().parents[1],
                   check=True, capture_output=True, text=True, timeout=10)


def test_national_province_counts_use_a_single_snapshot_and_keep_ties_and_missing_data_distinct(tmp_path):
    with TestClient(create_app(demo=True, root=tmp_path), base_url='http://127.0.0.1:8765') as client:
        url = '/api/aircraft/provinces'
        assert client.get(url, headers={'Sec-Fetch-Site': 'cross-site'}).status_code == 403
        assert not client.get(url).json()['ok']
        snapshot = {'status': 'ready', 'stale': False, 'source_name': 'adsb.fi',
                    'fetched_at': '2026-12-01T10:00:00Z', 'items': [], 'message': ''}
        reads = []
        async def national():
            reads.append(1)
            return snapshot
        client.app.state.aircraft.fetch = national
        empty = client.get(url).json()
        assert empty['ok'] and empty['total'] == 0 and not empty['leaders'] and len(empty['ranking']) == 16
        warsaw = {'longitude': 21.01, 'latitude': 52.23}
        snapshot['items'] = [warsaw, {'longitude': 16.28, 'latitude': 50.82}]
        tied = client.get(url).json()
        assert [row['code'] for row in tied['leaders']] == ['02', '14']
        snapshot['items'].append({'longitude': 21.10, 'latitude': 52.33})
        winner = client.get(url).json()
        assert winner['leaders'] == [{'code': '14', 'name': 'mazowieckie', 'count': 2}]
        assert winner['total'] == 3 and winner['as_of'] == snapshot['fetched_at']
        snapshot.update(stale=True, status='error', message='Źródło jest niedostępne.')
        failed = client.get(url).json()
        assert not failed['ok'] and not failed['ranking'] and not failed['leaders']
        assert len(reads) == 4
