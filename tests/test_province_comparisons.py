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
        assert [d['dataset'] for d in catalogue if d['available']] == ['weather']
        url = '/api/comparisons/provinces'
        assert client.get(url, params={'dataset':'weather'}, headers={'Sec-Fetch-Site':'cross-site'}).status_code == 403
        for query in ({'dataset':'radar'}, {'dataset':'aircraft','operation':'mean'},
                      {'dataset':'weather','metric':'wind_speed','condition':'gt'},
                      {'dataset':'weather','metric':'wind_speed','condition':'gt','threshold':'nan'}):
            assert client.get(url, params=query).status_code == 422
        result = client.get(url, params={'dataset':'weather','metric':'wind_speed','operation':'max'}).json()
        assert result['demo'] and result['ok'] and len(result['ranking']) == 16
