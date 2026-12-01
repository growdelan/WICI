"""Look up named settlements online in GUGiK's PRNG WFS, with bounded exact filters."""
import asyncio
import re
import xml.etree.ElementTree as ET
from datetime import UTC, datetime

import httpx

URL = 'https://mapy.geoportal.gov.pl/wss/service/PZGiK/PRNG/WFS/GeographicalNames'
SOURCE = 'GUGiK PRNG – online'
OFFICIAL = 'M1_UrzedoweNazwyMiejscowosci'
OTHER = 'M2_PozostaleNazwyMiejscowosci'
NS = {'gml': 'http://www.opengis.net/gml/3.2', 'wfs': 'http://www.opengis.net/wfs/2.0',
      'ms': 'http://mapserver.gis.umn.edu/mapserver'}
WGS84 = 'urn:ogc:def:crs:EPSG::4326'
TYPES = {'city': ('miasto',), 'district': ('część miasta',),
         'locality': ('wieś', 'osada', 'kolonia', 'osada leśna', 'przysiółek', 'schronisko turystyczne', 'osiedle')}
LIMIT = 15
MAX_BYTES = 192 * 1024


class LivePlaceError(Exception):
    """The provider was unavailable or its response could not be verified."""


def equal(field, value):
    # The provider stores PRNG identifiers numerically and rejects case folding on that field.
    expression = ET.Element('fes:PropertyIsEqualTo', matchCase='true' if field == 'IDENTYFIKATORPRNG' else 'false')
    ET.SubElement(expression, 'fes:ValueReference').text = field
    ET.SubElement(expression, 'fes:Literal').text = value
    return expression


def query_filter(query, city, kind, municipality=None):
    root = ET.Element('fes:Filter', {'xmlns:fes': 'http://www.opengis.net/fes/2.0'})
    tests = ET.SubElement(root, 'fes:And')
    tests.append(equal('IDENTYFIKATORPRNG' if query.isascii() and query.isdecimal() else 'NAZWAGLOWNA', query))
    if city:
        tests.append(equal('NAZWAGLOWNA' if kind == 'city' else 'NAZWAMIEJSCOWOSCINADR', city))
    if municipality:
        # PRNG stores e.g. "Czaplinek-gmina miejsko-wiejska". Exact literals
        # also distinguish municipalities such as "Nowa Wieś" and "Nowa Wieś Wielka".
        names = ET.SubElement(tests, 'fes:Or')
        for suffix in ('', '-gmina miejska', '-gmina wiejska', '-gmina miejsko-wiejska'):
            names.append(equal('GMINA', municipality + suffix))
    types = TYPES[kind] if kind != 'auto' else (*TYPES['city'], *TYPES['district'], *TYPES['locality'])
    kind_test = ET.SubElement(tests, 'fes:Or') if len(types) > 1 else tests
    for name in types:
        kind_test.append(equal('RODZAJOBIEKTU', name))
    return ET.tostring(root, encoding='unicode')


def field(feature, key):
    return (feature.findtext('ms:' + key, '', NS) or '').strip()


def parse_page(payload, layer, query, city, kind, municipality=None):
    if b'<!DOCTYPE' in payload.upper() or b'<!ENTITY' in payload.upper():
        raise ValueError('Unexpected DTD')
    root = ET.fromstring(payload)
    if root.tag != '{' + NS['wfs'] + '}FeatureCollection':
        raise ValueError('Unexpected WFS response')
    items = []
    for member in root.findall('wfs:member', NS):
        feature = member.find('ms:' + layer, NS)
        if feature is None:
            raise ValueError('Missing PRNG feature')
        name, identifier = field(feature, 'NAZWAGLOWNA'), field(feature, 'IDENTYFIKATORPRNG')
        place_type = field(feature, 'RODZAJOBIEKTU')
        category = next((key for key, values in TYPES.items() if place_type in values), None)
        parent = field(feature, 'NAZWAMIEJSCOWOSCINADR')
        actual_municipality = field(feature, 'GMINA').split('-gmina ')[0]
        actual_city = name if category == 'city' else parent if category == 'district' else ''
        if (not name or not re.fullmatch(r'[0-9]+', identifier) or not category
                or (kind != 'auto' and kind != category) or (city and actual_city.casefold() != city.casefold())
                or (municipality and actual_municipality.casefold() != municipality.casefold())
                or (query.casefold() != name.casefold() and query != identifier)):
            raise ValueError('Feature outside the requested scope')
        point = feature.find('ms:msGeometry/gml:Point', NS)
        if point is None or point.get('srsName') != WGS84:
            raise ValueError('Invalid point reference system')
        lat, lon = map(float, point.findtext('gml:pos', '', NS).split())
        municipality_id = field(feature, 'IDENTYFIKATORGMINY')
        if not (48.5 <= lat <= 55.1 and 14 <= lon <= 24.3 and re.fullmatch(r'[0-9]{7}', municipality_id)):
            raise ValueError('Invalid feature coordinates or municipality')
        items.append({'id': identifier, 'name': name, 'kind': category, 'lat': lat, 'lon': lon,
                      'province': municipality_id[:2], 'province_name': field(feature, 'WOJEWODZTWO'),
                      'county': field(feature, 'POWIAT'), 'municipality': actual_municipality,
                      'city': actual_city or None, 'name_status': field(feature, 'STATUSNAZWY')})
    returned = int(root.attrib['numberReturned'])
    matched = root.attrib['numberMatched']
    total = int(matched) if matched != 'unknown' else returned
    if returned != len(items) or returned > LIMIT + 1 or total < returned:
        raise ValueError('Incomplete feature collection')
    if total and not returned:
        raise ValueError('Non-empty result without features')
    partial = total > LIMIT or returned < total or bool(root.get('next'))
    return {'source': SOURCE, 'source_url': URL, 'as_of': datetime.now(UTC).isoformat(),
            'total': total, 'partial': partial, 'items': items[:LIMIT]}


async def fetch_page(client, layer, query, city, kind, timeout, municipality=None):
    params = {'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature',
              'typeNames': 'ms:' + layer, 'srsName': WGS84, 'count': LIMIT + 1,
              'filter': query_filter(query, city, kind, municipality)}
    async with client.stream('GET', URL, params=params, timeout=timeout, follow_redirects=False) as response:
        response.raise_for_status()
        payload = bytearray()
        async for chunk in response.aiter_bytes():
            if len(payload) + len(chunk) > MAX_BYTES:
                raise LivePlaceError('Odpowiedź wyszukiwarki PRNG jest zbyt duża.')
            payload.extend(chunk)
    return parse_page(payload, layer, query, city, kind, municipality)


async def search_live_places(client, query, city, kind, timeout_seconds, *, municipality=None):
    """A successful empty collection is distinct from a network or parsing error."""
    query = query.strip()
    city = city.strip() if city else None
    if municipality is not None:
        municipality = municipality.strip()
        if not municipality.isprintable() or not 1 <= len(municipality) <= 120:
            raise ValueError('Nieprawidłowa nazwa gminy.')
    if not 1 <= len(query) <= 120 or len(city or '') > 120 or not all(c.isprintable() for c in query + (city or '')):
        raise ValueError('Nieprawidłowa nazwa miejsca.')
    if kind not in {*TYPES, 'auto'}:
        raise ValueError('Nieobsługiwany rodzaj miejsca.')
    timeout = min(float(timeout_seconds), 12)
    try:
        async with asyncio.timeout(timeout):
            if kind == 'auto' and (not city or city.casefold() == query.casefold()):
                city_page = await fetch_page(client, OFFICIAL, query, city, 'city', timeout, municipality)
                if city_page['total']:
                    return city_page
            result = await fetch_page(client, OFFICIAL, query, city, kind, timeout, municipality)
            if result['total'] or kind == 'city':
                return result
            return await fetch_page(client, OTHER, query, city, kind, timeout, municipality)
    except (httpx.HTTPError, TimeoutError, ET.ParseError, ValueError, KeyError) as error:
        raise LivePlaceError('Nie udało się potwierdzić miejsca w bieżącym rejestrze GUGiK PRNG.') from error
