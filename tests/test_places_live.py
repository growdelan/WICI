import asyncio
import xml.etree.ElementTree as ET

import httpx
import pytest

from wici.places_live import LIMIT, MAX_BYTES, OFFICIAL, OTHER, URL, WGS84, LivePlaceError, search_live_places


def features(layer=OFFICIAL, *, name='Podzamcze', parent='Wałbrzych', coords='50.822606 16.275776',
             count=1, total=None, kind='część miasta', crs=WGS84, identifier=106561,
             municipality='Wałbrzych-gmina miejska', municipality_id='0265011'):
    members = ''.join(f"""<wfs:member><ms:{layer}>
        <ms:msGeometry><gml:Point srsName="{crs}"><gml:pos>{coords}</gml:pos></gml:Point></ms:msGeometry>
        <ms:IDENTYFIKATORPRNG>{identifier + i}</ms:IDENTYFIKATORPRNG>
        <ms:NAZWAGLOWNA>{name}</ms:NAZWAGLOWNA><ms:RODZAJOBIEKTU>{kind}</ms:RODZAJOBIEKTU>
        <ms:NAZWAMIEJSCOWOSCINADR>{parent}</ms:NAZWAMIEJSCOWOSCINADR>
        <ms:IDENTYFIKATORGMINY>{municipality_id}</ms:IDENTYFIKATORGMINY><ms:GMINA>{municipality}</ms:GMINA>
        <ms:STATUSNAZWY>urzędowa</ms:STATUSNAZWY></ms:{layer}></wfs:member>""" for i in range(count))
    return f"""<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0"
      xmlns:ms="http://mapserver.gis.umn.edu/mapserver" xmlns:gml="http://www.opengis.net/gml/3.2"
      numberMatched="{count if total is None else total}" numberReturned="{count}">{members}</wfs:FeatureCollection>""".encode()


async def search(handler, query='Podzamcze', city='Wałbrzych', kind='district', timeout=1, municipality=None):
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        return await search_live_places(client, query, city, kind, timeout, municipality=municipality)


async def test_live_feature_is_scoped_on_provider_and_latitude_is_first():
    def handle(request):
        assert request.method == 'GET' and str(request.url).startswith(URL + '?')
        assert request.url.params['typeNames'] == 'ms:' + OFFICIAL
        assert request.url.params['count'] == str(LIMIT + 1)
        assert request.url.params['srsName'] == WGS84
        xml = ET.fromstring(request.url.params['filter'])
        comparisons = {x[0].text: x[1].text for x in xml.findall('.//{*}PropertyIsEqualTo')}
        assert comparisons == {'NAZWAGLOWNA': 'Podzamcze', 'NAZWAMIEJSCOWOSCINADR': 'Wałbrzych',
                               'RODZAJOBIEKTU': 'część miasta'}
        assert 'authorization' not in request.headers
        return httpx.Response(200, content=features())
    result = await search(handle)
    assert result['total'] == 1 and not result['partial']
    assert result['source_url'] == URL and result['as_of']
    place, = result['items']
    assert (place['id'], place['city'], place['province'], place['kind']) == ('106561', 'Wałbrzych', '02', 'district')
    assert (place['lat'], place['lon']) == (50.822606, 16.275776)


async def test_no_official_matches_checks_second_layer_and_escapes_literals():
    layers = []
    query = "Q<&'x"
    def handle(request):
        params = request.url.params
        layer = params['typeNames'].removeprefix('ms:')
        layers.append(layer)
        assert ET.fromstring(params['filter']).find('.//{*}Literal').text == query
        return httpx.Response(200, content=features(layer, count=0))
    result = await search(handle, query=query)
    assert layers == [OFFICIAL, OTHER] and result['items'] == [] and result['total'] == 0


async def test_municipality_filters_before_the_national_limit_for_nowa_wies():
    # Verified against the GUGiK WFS. This settlement is beyond the first
    # national page of 15 candidates named Nowa Wieś.
    def handle(request):
        xml = ET.fromstring(request.url.params['filter'])
        municipality_terms = {p[1].text for p in xml.findall('.//{*}Or/{*}PropertyIsEqualTo') if p[0].text == 'GMINA'}
        assert municipality_terms == {'Czaplinek', 'Czaplinek-gmina miejska', 'Czaplinek-gmina wiejska',
                                      'Czaplinek-gmina miejsko-wiejska'}
        return httpx.Response(200, content=features(name='Nowa Wieś', parent='', identifier=88232, kind='osada',
                              municipality='Czaplinek-gmina miejsko-wiejska', municipality_id='3203013',
                              coords='53.453651 16.390643'))
    result = await search(handle, 'Nowa Wieś', None, 'locality', municipality='Czaplinek')
    assert result['total'] == 1
    assert result['items'][0]['id'] == '88232' and result['items'][0]['municipality'] == 'Czaplinek'


async def test_municipality_must_match_returned_feature_as_well_as_request():
    with pytest.raises(LivePlaceError):
        await search(lambda _: httpx.Response(200, content=features()), municipality='Czaplinek')


async def test_alternate_names_found_when_official_answer_is_empty():
    def handle(request):
        layer = request.url.params['typeNames'].removeprefix('ms:')
        return httpx.Response(200, content=features(layer, count=int(layer == OTHER)))
    assert (await search(handle))['items'][0]['name'] == 'Podzamcze'


async def test_numeric_id_uses_case_sensitive_numeric_field_on_real_server():
    def handle(request):
        xml = ET.fromstring(request.url.params['filter'])
        by_id = xml.find('.//{*}PropertyIsEqualTo')
        assert by_id[0].text == 'IDENTYFIKATORPRNG' and by_id.get('matchCase') == 'true'
        return httpx.Response(200, content=features())
    assert (await search(handle, query='106561'))['total'] == 1


async def test_partial_reports_match_count_without_overstating_displayed_items():
    result = await search(lambda _: httpx.Response(200, content=features(count=16, total=55)))
    assert result['total'] == 55 and len(result['items']) == LIMIT and result['partial']


@pytest.mark.parametrize('bad', [
    features(coords='16.275776 50.822606'), features(crs='EPSG:2180'), features(parent='Lublin'),
    features(count=0, total=1), b'<ExceptionReport/>', b'<!DOCTYPE a><a/>', b'X' * (MAX_BYTES + 1),
])
async def test_malformed_provider_data_is_distinct_from_valid_empty(bad):
    with pytest.raises(LivePlaceError):
        await search(lambda _: httpx.Response(200, content=bad))


async def test_one_deadline_for_whole_lookup():
    async def stalled(_):
        await asyncio.sleep(.2)
        return httpx.Response(200, content=features())
    with pytest.raises(LivePlaceError):
        await search(stalled, timeout=.01)


async def test_street_lookup_checks_city_street_and_exact_building_number():
    from wici.places_live import STREET_URL, search_live_street

    point = {'city': 'Wałbrzych', 'street': 'Forteczna', 'number': '16', 'teryt': '026501',
             'simc': '0983681', 'ulic': '05133', 'x': '308681.33', 'y': '331954.58'}
    queries = []
    def reply(request):
        assert str(request.url).split('?')[0] == STREET_URL
        address = request.url.params['address']
        queries.append(address)
        rows = [point, {**point, 'city': 'Wałcz'}, {**point, 'number': '16A'},
                {**point, 'street': 'Nowa Forteczna'}] if 'Forteczna' in address else []
        return httpx.Response(200, json={'type': 'address', 'found objects': 15, 'returned objects': len(rows),
                                         'results': {str(i): row for i, row in enumerate(rows)}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(reply)) as client:
        result = await search_live_street(client, 'ulicę Forteczną 16', 'Wałbrzych', 'address', 3)
        assert queries == ['Wałbrzych, Forteczną 16', 'Wałbrzych, Forteczna 16']
        item, = result['items']
        assert item['name'] == 'Forteczna 16' and item['kind'] == 'address'
        assert (item['lat'], item['lon']) == pytest.approx((50.82286, 16.28279), abs=.00002)
        absent = await search_live_street(client, 'Forteczna 160', 'Wałbrzych', 'address', 3)
        assert absent['total'] == 0
        street = await search_live_street(client, 'Forteczna', 'Wałbrzych', 'street', 3)
        assert street['total'] == 0
