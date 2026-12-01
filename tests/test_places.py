import asyncio

import pytest
from fastapi.testclient import TestClient

from wici.app import create_app
from wici.config import Config
from wici.places import PlaceLookup, load_index
from wici.places_live import LivePlaceError


@pytest.mark.parametrize(('query', 'city', 'kind', 'name', 'place_id'), [
    ('w Wałbrzychu', None, 'auto', 'Wałbrzych', '143857'),
    ('Walbrzycha', None, 'city', 'Wałbrzych', '143857'),
    ('na Podzamczu', 'Wałbrzychu', 'district', 'Podzamcze', '106561'),
    ('Podzamcza', 'Walbrzych', 'district', 'Podzamcze', '106561'),
    ('Na Skarpie', 'Torun', 'district', 'Na Skarpie', '168163'),
    ('Osiedle Lesne', 'Bydgoszcz', 'district', 'Osiedle Leśne', '94172'),
])
def test_spoken_names_resolve_to_the_registered_place(query, city, kind, name, place_id):
    result = load_index().search(query, city, kind)
    assert result['total'] == 1
    assert (result['items'][0]['name'], result['items'][0]['id']) == (name, place_id)


def test_ambiguous_names_remain_distinct_and_can_be_selected_by_id():
    index = load_index()
    result = index.search('Podzamcze', None, 'auto')
    assert result['total'] > len(result['items']) == 15
    assert len({p['id'] for p in result['items']}) == len(result['items'])
    selected = index.search('106561', 'Wałbrzych', 'district')['items'][0]
    assert selected['city'] == selected['municipality'] == 'Wałbrzych'
    assert selected['province_name'] == 'dolnośląskie'
    assert abs(selected['lat'] - 50.822606) < 0.001
    assert abs(selected['lon'] - 16.275776) < 0.001
    assert not index.search('Podzamcze', 'Wrocław', 'district')['items']
    assert not index.search('106561', 'Wrocław', 'district')['items']
    assert not index.search('Podzamcze', 'Nieistniejąca miejscowość', 'district')['items']


def test_local_search_endpoint_in_demo(tmp_path):
    config = Config()
    app = create_app(demo=True, root=tmp_path, config=config)
    with TestClient(app, base_url=f'http://127.0.0.1:{config.port}') as client:
        params = {'q': 'podzamcze', 'city': 'Wałbrzych', 'kind': 'district', 'refresh': True}
        result = client.get('/api/places/search', params=params)
        assert result.status_code == 200 and result.json()['items'][0]['id'] == '106561'
        assert result.json()['lookup'] == 'local' and result.json()['warning']
        params_gmina = {'q': 'Nowa Wieś', 'kind': 'locality', 'municipality': 'w gminie Czaplinek'}
        village = client.get('/api/places/search', params=params_gmina).json()
        assert village['total'] == 1 and village['items'][0]['id'] == '88232'
        for invalid in ({'q': ''}, {'q': 'x' * 121}, {'q': 'wałbrzych', 'kind': 'other'}):
            assert client.get('/api/places/search', params=invalid).status_code == 422
        assert client.get('/api/places/search', params=params, headers={'Sec-Fetch-Site': 'cross-site'}).status_code == 403


async def test_live_first_for_known_and_new_places_with_deduplication(monkeypatch):
    seen = []
    gate = asyncio.Event()

    async def upstream(client, query, city, kind, timeout, *, municipality=None):
        seen.append((query, city, kind))
        if query == 'Podzamcze':
            await gate.wait()
        return {'source': 'GUGiK PRNG – online', 'items': [{'name': query}], 'total': 1}

    monkeypatch.setattr('wici.places.search_live_places', upstream)
    service = PlaceLookup(None, False, 8)
    jobs = [asyncio.create_task(service.search('Podzamczu', 'Wałbrzychu', 'district')) for _ in range(2)]
    new = await service.search('Nowa dzielnica testowa', 'Wałbrzychu', 'district')
    assert new['items'][0]['name'] == 'Nowa dzielnica testowa' and new['lookup'] == 'online'
    gate.set()
    assert all(r['lookup'] == 'online' for r in await asyncio.gather(*jobs))
    await service.search('Podzamcze', 'Wałbrzych', 'district')
    assert seen.count(('Podzamcze', 'Wałbrzych', 'district')) == 1
    await service.search('Podzamcze', 'Wałbrzych', 'district', refresh=True)
    assert seen.count(('Podzamcze', 'Wałbrzych', 'district')) == 2
    assert not service.pending


async def test_upstream_absence_is_distinct_from_an_outage(monkeypatch):
    async def empty(*args, **kwargs):
        return {'source': 'GUGiK PRNG – online', 'items': [], 'total': 0}

    async def failure(*args, **kwargs):
        raise LivePlaceError('Brak połączenia z PRNG.')

    service = PlaceLookup(None, False, 8)
    monkeypatch.setattr('wici.places.search_live_places', empty)
    result = await service.search('Wałbrzych', None, 'city')
    assert result['lookup'] == 'online' and result['total'] == 0
    monkeypatch.setattr('wici.places.search_live_places', failure)
    fallback = await service.search('Wałbrzych', None, 'city', refresh=True)
    assert fallback['lookup'] == 'fallback' and fallback['items'][0]['id'] == '143857'
    assert 'PRNG' in fallback['warning']


async def test_inflected_names_search_all_candidate_spellings_online(monkeypatch):
    seen = set()

    async def upstream(client, query, city, kind, timeout, *, municipality=None):
        seen.add(query)
        return {'source': 'PRNG', 'items': [{'name': query}] * 15, 'total': 24, 'partial': True}

    monkeypatch.setattr('wici.places.search_live_places', upstream)
    service = PlaceLookup(None, False, 8)
    result = await service.search('w Adolfowie', None, 'auto')
    assert seen == {'Adolfów', 'Adolfowo'}
    assert {item['name'] for item in result['items'][:2]} == seen
    assert result['total'] == 48 and result['partial']


async def test_new_district_tries_registered_name_then_removes_spoken_qualifier(monkeypatch):
    seen = []

    async def upstream(client, query, city, kind, timeout, *, municipality=None):
        seen.append((query, city))
        items = [{'name': query}] if query in ('Jasne Testowe', 'Osiedle Testowe') else []
        return {'source': 'PRNG', 'items': items, 'total': len(items)}

    monkeypatch.setattr('wici.places.search_live_places', upstream)
    service = PlaceLookup(None, False, 8)
    result = await service.search('w dzielnicy Jasne Testowe', 'Wałbrzychu', 'district')
    assert result['items'] == [{'name': 'Jasne Testowe'}] and result['lookup'] == 'online'
    assert seen == [('w dzielnicy Jasne Testowe', 'Wałbrzych'), ('Jasne Testowe', 'Wałbrzych')]
    result = await service.search('Osiedle Testowe', 'Wałbrzychu', 'district')
    assert result['total'] == 1 and len(seen) == 3


def test_word_boundaries_and_similar_districts_stay_within_the_selected_city():
    index = load_index()
    result = index.search('Pod Zamcze', 'Wałbrzych', 'district')
    assert result['total'] == 1 and result['items'][0]['id'] == '106561'
    near = index.search('Podzancze', 'Wałbrzych', 'district')
    assert near['total'] == 0 and 'Podzamcze' in near['suggestions']
    assert not index.search('Pod Zamcze', 'Wrocław', 'district')['items']
