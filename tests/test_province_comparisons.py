from fastapi.testclient import TestClient

from wici.app import create_app
from wici.province_comparisons import DATASETS, compare_snapshot


def snapshot(items, **fields):
    return {'status': 'ready', 'fetched_at': '2026-12-01T10:00:00Z', 'items': items, **fields}


def test_measurement_aggregates_thresholds_and_missing_provinces():
    def station(lon, lat, value, status='fresh'):
        return {'longitude': lon, 'latitude': lat, 'measurements': {'temperature': {'value': value, 'status': status}}}
    data = snapshot([station(21.01, 52.23, -1), station(21.02, 52.24, 5), station(16.28, 50.82, 0),
                     station(18.64, 54.35, 40, 'stale')])
    def run(operation, **args):
        return compare_snapshot(DATASETS['hydro_stations'], data, 'water_temperature', operation, **args)
    assert run('mean')['leaders'][0]['value'] == 2
    assert run('max')['leaders'][0]['value'] == 5
    assert run('min', order='asc')['leaders'][0]['value'] == -1
    counts = run('count', condition='gt', threshold=1)
    values = {r['code']: r['value'] for r in counts['ranking']}
    assert counts['leaders'][0]['code'] == '14' and values['14'] == 1
    assert values['02'] == 0 and values['22'] is None
    assert counts['unit'] == 'szt.' and counts['threshold_unit'] == '°C'


def test_warning_is_counted_once_in_each_covered_province_and_only_when_active():
    areas = [{'province': n} for n in ('mazowieckie', 'dolnośląskie', 'mazowieckie')]
    data = snapshot([{'status':'active', 'areas':areas}, {'status':'expired','areas':areas}])
    result = compare_snapshot(DATASETS['hydro_warnings'], data)
    assert [(r['code'], r['value']) for r in result['leaders']] == [('02', 1), ('14', 1)]
    assert result['unmapped'] == 0
    assert not compare_snapshot(DATASETS['hydro_warnings'], {**data, 'stale':True})['ok']


def test_catalogue_and_validation_do_not_fetch_sources(tmp_path):
    with TestClient(create_app(demo=True, root=tmp_path), base_url='http://127.0.0.1:8765') as client:
        catalogue = client.get('/api/comparisons/datasets').json()['datasets']
        assert {d['dataset'] for d in catalogue} == set(DATASETS)
        assert {d['dataset'] for d in catalogue if d['available']} == {'weather', 'forecast', 'communications'}
        url = '/api/comparisons/provinces'
        assert client.get(url, params={'dataset':'weather'}, headers={'Sec-Fetch-Site':'cross-site'}).status_code == 403
        for query in ({'dataset':'radar'}, {'dataset':'aircraft','operation':'mean'},
                      {'dataset':'weather','metric':'wind_speed','condition':'gt'},
                      {'dataset':'weather','metric':'wind_speed','condition':'gt','threshold':'nan'}):
            assert client.get(url, params=query).status_code == 422
        result = client.get(url, params={'dataset':'weather','metric':'wind_speed','operation':'max'}).json()
        assert result['demo'] and result['ok'] and len(result['ranking']) == 16


def test_new_dataset_links_its_layer_and_renders_with_standard_reducers(tmp_path, monkeypatch):
    from dataclasses import replace
    source = replace(DATASETS['forecast'], layers=('example-map-layer',))
    monkeypatch.setitem(DATASETS, 'example_grid', source)
    with TestClient(create_app(demo=True, root=tmp_path), base_url='http://127.0.0.1:8765') as client:
        advertised = client.get('/api/comparisons/datasets').json()['datasets']
        entry = next(s for s in advertised if s['dataset'] == 'example_grid')
        assert entry['layers'] == ['example-map-layer'] and entry['available']
        assert any(m['unit'] == 'mm' and 'mean' in m['operations'] for m in entry['metrics'] if 'unit' in m)
        result = client.get('/api/comparisons/provinces', params={
            'dataset': 'example_grid', 'metric': 'rain_hour', 'operation': 'mean'}).json()
        assert result['ok'] and result['demo'] and result['valid_at'] and result['unit'] == 'mm'
        assert len(result['ranking']) == 16 and result['leaders']


def test_local_publications_and_unavailable_sources(tmp_path):
    with TestClient(create_app(demo=True, root=tmp_path), base_url='http://127.0.0.1:8765') as client:
        url = '/api/comparisons/provinces'
        result = client.get(url, params={'dataset': 'communications', 'date':'2026-10-10'}).json()
        assert result['ok'] and result['demo'] and result['coverage']
        assert {r['code'] for r in result['leaders']} == {'02', '12', '14'}
        assert result['unmapped'] == 2
        assert result['date'] == '2026-10-10'
        assert client.get(url, params={'dataset':'communications', 'date':'2027-01-01'}).status_code == 422
        assert client.get(url, params={'dataset':'weather', 'hours':48}).status_code == 422
        for dataset in ('rail_stations', 'regional_internet_events', 'fire_detections'):
            result = client.get(url, params={'dataset': dataset}).json()
            assert not result['ok'] and not result['ranking']


def test_fire_power_threshold_and_truncated_snapshot():
    spec = DATASETS['fire_detections']
    records = snapshot([{'longitude': 16.28, 'latitude': 50.82, 'frp': 12},
                        {'longitude': 16.29, 'latitude': 50.82, 'frp': None}])
    result = compare_snapshot(spec, records, 'frp', condition='gt', threshold=10)
    assert result['leaders'][0]['code'] == '02' and result['leaders'][0]['value'] == 1
    assert result['missing_values'] == 1 and result['threshold_unit'] == 'MW'
    assert not compare_snapshot(spec, {**records, 'limited': True})['ok']


def test_regional_events_require_current_coverage_and_use_verified_codes():
    from threading import RLock
    from types import SimpleNamespace

    from wici.geo import indexed_provinces
    from wici.province_comparisons import local_snapshot
    entities = [{'geometry_ref': props['admin_code'], 'signals': [{'stale': False}]}
                for props, _, _ in indexed_provinces()]
    def events(level, selected_date, hours):
        assert level == 'region' and selected_date is None and hours == 48
        return {'entities': entities, 'items': [{'geometry_ref':'02'}, {'geometry_ref':'02'}, {'geometry_ref':None}]}
    health = {'id':'ioda', 'last_result':'success', 'stale':False, 'last_successful_check':'2026-12-01T10:00:00Z'}
    scheduler = SimpleNamespace(repo=SimpleNamespace(lock=RLock(), list_ioda=events), sources=lambda: [health])
    spec = DATASETS['regional_internet_events']
    def compare():
        return compare_snapshot(spec, local_snapshot(spec, scheduler, None, 48))
    result = compare()
    assert result['leaders'][0]['code'] == '02' and result['leaders'][0]['value'] == 2 and result['unmapped'] == 1
    entities[0]['signals'][0]['stale'] = True
    assert not compare()['ok']
    health['last_result'] = 'partial'
    assert not compare()['ok']
