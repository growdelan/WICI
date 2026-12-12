"""Resolve Polish place names through the live PRNG and its packaged offline index."""
import asyncio
import gzip
import json
import re
from bisect import bisect_left
from collections import OrderedDict, defaultdict
from dataclasses import dataclass
from difflib import get_close_matches
from functools import lru_cache
from itertools import islice, zip_longest
from pathlib import Path
from threading import Lock
from time import monotonic
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from wici.geo import units
from wici.places_live import LivePlaceError, name_key, search_live_places, search_live_street

DATA = Path(__file__).with_name('data') / 'places-pl.json.gz'


async def require_local_request(request: Request):
    if (request.headers.get('sec-fetch-site', 'same-origin') != 'same-origin'
            or request.headers.get('origin') not in (None, str(request.base_url).rstrip('/'))):
        raise HTTPException(403, 'Niedozwolone pochodzenie.')


router = APIRouter(prefix='/api/places', dependencies=[Depends(require_local_request)])
_load_lock = Lock()


def unqualified_name(query: str) -> str:
    """Keep Polish spelling when removing speech qualifiers for a second WFS lookup."""
    bare = re.sub(r'^(?:we?|do|na)\s+', '', query, flags=re.IGNORECASE)
    if bare != query and re.match(r'^osiedle\s', bare, flags=re.IGNORECASE):
        return bare
    return re.sub(r'^(?:miasto|mieście|miasta|dzielnic[ayęeą]|osiedl[eau])\s+', '', bare, flags=re.IGNORECASE)


@dataclass(slots=True, frozen=True)
class Place:
    id: str
    name: str
    kind: str
    province: str
    parent_id: str | None
    lat: float
    lon: float
    municipality: str
    county: str


class PlaceIndex:
    def __init__(self, dataset):
        self.date = dataset['date']
        self.names = defaultdict(list)
        self.forms = defaultdict(list)
        self.joined_keys = defaultdict(set)
        self.districts = defaultdict(set)
        self.places = {}
        for row in dataset['rows']:
            data = dict(zip(dataset['fields'], row, strict=True))
            place = Place(data['id'], data['name'], data['kind'], data['province'], data['parent_id'],
                          data['lat'], data['lon'], data['municipality'] or '', data['county'] or '')
            self.places[place.id] = place
            key = name_key(place.name)
            if place.kind == 'district':
                self.districts[place.parent_id].add(place.name)
            self.names[key].append(place)
            form_keys = {name_key(form) for form in (data['genitive'], data['locative']) if form}
            for form_key in form_keys - {key}:
                self.forms[form_key].append(place)
            for spelling in form_keys | {key}:
                if ' ' in spelling:
                    self.joined_keys[spelling.replace(' ', '')].add(spelling)

        # City names come first, even for short prefixes with hundreds of villages.
        self.prefixes = (sorted({key for key, places in self.names.items()
                                 if any(place.kind == 'city' for place in places)}), sorted(self.names))

    def _suggestions(self, key):
        # An exact village name outranks a longer city name with the same prefix.
        yield from sorted(self.names.get(key, ()), key=lambda place: place.kind != 'city')
        for cities, keys in zip((True, False), self.prefixes, strict=True):
            for i in range(bisect_left(keys, key), len(keys)):
                name = keys[i]
                if not name.startswith(key):
                    break
                if name != key:
                    yield from (place for place in self.names[name] if (place.kind == 'city') == cities)

    def suggest(self, query, limit=8):
        key = name_key(query)
        results = []
        if len(key) >= 2:
            for place in islice(self._suggestions(key), limit):
                parent = self.places.get(place.parent_id)
                results.append({'id': place.id, 'name': place.name, 'kind': place.kind,
                                'lat': place.lat, 'lon': place.lon,
                                'province': units().get(place.province), 'county': place.county,
                                'municipality': place.municipality, 'parent': parent.name if parent else ''})
        return {'source': 'GUGiK PRNG', 'as_of': self.date, 'items': results}

    def matches(self, query, kind, city_ids=None, municipality_key=None):
        def accepted(place):
            return ((kind == 'auto' or place.kind == kind)
                    and (city_ids is None or place.parent_id in city_ids or place.id in city_ids)
                    and (municipality_key is None or municipality_key == name_key(place.municipality)))

        key = name_key(query)
        if not key:
            return []
        if key in self.places:
            place = self.places[key]
            return [place] if accepted(place) else []
        unprefixed = re.sub(r'^(?:we?|do|na) ', '', key)
        bare = re.sub(r'^(?:miescie|miasta|miasto|dzielnic[aye]|osiedl[eau]) ', '', unprefixed)
        for candidate in dict.fromkeys((key, unprefixed, bare)):
            for index in (self.names, self.forms):
                found = [p for p in index.get(candidate, ()) if accepted(p)]
                if found:
                    return found
        # Speech recognition can split or join words. Preserve exact registered names first.
        compact = bare.replace(' ', '')
        if len(compact) >= 5:
            found = {}
            for spelling in {compact, *self.joined_keys.get(compact, ())}:
                for index in (self.names, self.forms):
                    for place in index.get(spelling, ()):
                        if accepted(place):
                            found[place.id] = place
            return list(found.values())
        return []

    def speech_hints(self, city):
        parents = self.matches(city, 'city')
        if len(parents) != 1:
            return []
        parent = parents[0]
        return [parent.name, *sorted(self.districts.get(parent.id, ()))]

    def search(self, query, city, kind, municipality=None):
        parents = {p.id for p in self.matches(city, 'city')} if city else None
        found = self.matches(query, kind, parents, name_key(municipality) if municipality else None)
        if kind == 'auto' and not city:
            cities = [p for p in found if p.kind == 'city']
            if cities:
                found = cities
        found.sort(key=lambda p: (p.name, p.province, p.county, p.municipality, p.id))
        items = []
        for place in found[:15]:
            parent = self.places.get(place.parent_id)
            items.append({'id': place.id, 'name': place.name, 'kind': place.kind, 'lat': place.lat, 'lon': place.lon,
                          'province': place.province, 'province_name': units().get(place.province),
                          'county': place.county, 'municipality': place.municipality,
                          'city': place.name if place.kind == 'city' else parent.name if parent and parent.kind == 'city' else None})
        suggestions = []
        if not found and kind == 'district' and parents:
            names = {name_key(n): n for parent in parents for n in self.districts.get(parent, ())}
            suggestions = [names[n] for n in get_close_matches(name_key(unqualified_name(query)), names, cutoff=.75)]
        return {'source': 'GUGiK PRNG', 'as_of': self.date, 'lookup': 'local', 'suggestions': suggestions,
                'canonical_names': sorted({p.name for p in found}),
                'total': len(found), 'items': items, 'partial': len(found) > len(items)}


@lru_cache(maxsize=1)
def load_index():
    with gzip.open(DATA, 'rt', encoding='utf-8') as stream:
        return PlaceIndex(json.load(stream))


def local_index():
    with _load_lock:
        return load_index()


class PlaceLookup:
    def __init__(self, client, demo, timeout):
        self.client, self.demo, self.timeout = client, demo, timeout
        self.cache = OrderedDict()
        self.pending = {}

    async def close(self):
        jobs = list(self.pending.values())
        for job in jobs:
            job.cancel()
        await asyncio.gather(*jobs, return_exceptions=True)

    async def search(self, query, city, kind, refresh=False, municipality=None):
        index = await asyncio.to_thread(local_index)
        if municipality:
            municipality = re.sub(r'^(?:w\s+)?gmin(?:a|ie|y)\s+', '', municipality.strip(), flags=re.IGNORECASE)
        if kind in ('street', 'address'):
            if not city or not city.strip():
                raise HTTPException(422, 'Podaj miasto, w którym mam szukać ulicy.')
            if self.demo:
                raise HTTPException(503, 'Wyszukiwanie ulic w GUGiK wymaga trybu online.')
            local = None
        else:
            local = index.search(query, city, kind, municipality)
        if self.demo:
            if refresh:
                local['warning'] = 'W trybie demonstracyjnym dostępna jest lokalna kopia PRNG.'
            return local

        # WFS accepts nominative names. The local index also knows Polish cases.
        names = local['canonical_names'] if local else []
        queries = (query.strip(),) if query.isdecimal() or not names else tuple(names)
        parents = {p.name for p in index.matches(city, 'city')} if city else set()
        parent = parents.pop() if len(parents) == 1 else city
        if municipality and local and local['items']:
            municipality = local['items'][0]['municipality']
        key = (tuple(q.casefold() for q in queries), (parent or '').casefold(), kind, (municipality or '').casefold())
        cached = self.cache.get(key)
        if not refresh and cached and cached[0] > monotonic():
            self.cache.move_to_end(key)
            return cached[1]
        if key not in self.pending:
            if len(self.pending) >= 8:
                if local is None:
                    raise HTTPException(503, 'Wyszukiwarka ulic jest zajęta. Spróbuj ponownie.')
                return {**local, 'lookup': 'fallback', 'warning': 'Wyszukiwarka online jest zajęta. Pokazano lokalny rejestr.'}
            self.pending[key] = asyncio.create_task(self._fetch(key, queries, parent, kind, municipality, local))
        return await asyncio.shield(self.pending[key])

    async def _fetch(self, key, queries, city, kind, municipality, local):
        try:
            try:
                if kind in ('street', 'address'):
                    try:
                        result = await search_live_street(self.client, queries[0], city, kind, self.timeout, municipality)
                    except ValueError as exc:
                        raise HTTPException(422, str(exc)) from exc
                else:
                    result = await self._prng(queries, city, kind, municipality, local)
                ttl = 600
            except LivePlaceError as exc:
                if local is None:
                    raise HTTPException(503, str(exc)) from exc
                result = {**local, 'lookup': 'fallback', 'warning': str(exc)}
                ttl = 15
            self.cache[key] = (monotonic() + ttl, result)
            self.cache.move_to_end(key)
            if len(self.cache) > 256:
                self.cache.popitem(last=False)
            return result
        finally:
            self.pending.pop(key, None)

    async def _prng(self, queries, city, kind, municipality, local):
        requests = (search_live_places(self.client, q, city, kind, self.timeout, municipality=municipality)
                    for q in queries)
        pages = await asyncio.gather(*requests, return_exceptions=True)
        for page in pages:
            if isinstance(page, BaseException):
                raise page
        result = {**pages[0], 'lookup': 'online'}
        if len(pages) > 1:
            # Interleave homonyms so a very common spelling cannot hide all alternatives.
            rows = zip_longest(*(page['items'] for page in pages))
            items = [item for row in rows for item in row if item is not None][:15]
            total = sum(page['total'] for page in pages)
            result.update(items=items, total=total, partial=total > len(items) or any(p['partial'] for p in pages))
        elif not result['total'] and not local['canonical_names']:
            alternate = unqualified_name(queries[0])
            if alternate and alternate != queries[0]:
                page = await search_live_places(self.client, alternate, city, kind, self.timeout,
                                                municipality=municipality)
                result = {**page, 'lookup': 'online'}
        if not result['total']:
            result['suggestions'] = local['suggestions']
        return result


@router.get('/suggest')
def suggest_places(q: str = Query(min_length=2, max_length=120)):
    """Offline completion. Keystrokes must never reach the live WFS service."""
    return local_index().suggest(q)


@router.get('/search')
async def search_places(request: Request, q: str = Query(min_length=1, max_length=120),
                        city: str | None = Query(None, max_length=120),
                        kind: Literal['auto', 'city', 'district', 'locality', 'street', 'address'] = 'auto', refresh: bool = False,
                        municipality: str | None = Query(None, min_length=1, max_length=120)):
    if not q.strip() or not all(c.isprintable() for c in q + (city or '') + (municipality or '')):
        raise HTTPException(422, 'Podaj nazwę miejsca.')
    return await request.app.state.place_lookup.search(q.strip(), city, kind, refresh, municipality)
