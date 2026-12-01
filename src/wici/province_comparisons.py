"""Discoverable, read-only comparisons of WICI's national observation feeds."""
import asyncio
import math
import operator
from collections.abc import Callable
from dataclasses import dataclass, field
from functools import partial
from statistics import mean
from typing import Literal

from fastapi import APIRouter, HTTPException, Request

from wici.geo import indexed_provinces, provinces_for_point

router = APIRouter(prefix='/api/comparisons')
REDUCERS = {'min': min, 'max': max, 'mean': mean}
PREDICATES = {'gt': operator.gt, 'gte': operator.ge, 'lt': operator.lt, 'lte': operator.le}


@dataclass(frozen=True)
class Metric:
    label: str
    unit: str
    read: Callable


@dataclass(frozen=True)
class Dataset:
    label: str
    source: str
    service: str
    args: tuple = ()
    metrics: dict[str, Metric] = field(default_factory=dict)
    rows: str = 'items'
    include: Callable = lambda row: True
    area_names: Callable | None = None
    clock_field: str = 'fetched_at'
    demo_samples: bool = False


def weather_value(key, row):
    samples = row.get('samples')
    return samples[0].get(key) if samples else None


def hydro_value(key, row):
    reading = row.get('measurements', {}).get(key, {})
    return reading.get('value') if reading.get('status') == 'fresh' else None


DATASETS = {
    'aircraft': Dataset('Obserwowane samoloty w powietrzu', 'adsb.fi', 'aircraft'),
    'weather': Dataset('Stacje pogodowe z pomiarami', 'IMGW-PIB', 'weather', ('measurement',), {
        'wind_speed': Metric('Prędkość wiatru na stacjach', 'km/h', partial(weather_value, 'wind_speed_kmh')),
        'wind_gust': Metric('Poryw wiatru na stacjach', 'km/h', partial(weather_value, 'wind_gust_kmh')),
        'rain_10min': Metric('Opad na stacjach w ciągu 10 minut', 'mm', partial(weather_value, 'precipitation_mm')),
    }, rows='points', demo_samples=True),
    'hydro_stations': Dataset('Stacje hydrologiczne', 'IMGW-PIB', 'hydro', ('stations',), {
        'discharge': Metric('Przepływ w przekrojach pomiarowych', 'm³/s', partial(hydro_value, 'discharge')),
        'water_temperature': Metric('Temperatura wody na stacjach', '°C', partial(hydro_value, 'temperature')),
    }),
    'hydro_warnings': Dataset('Aktywne ostrzeżenia hydrologiczne', 'IMGW-PIB', 'hydro', ('warnings',),
                               include=lambda row: row['status'] == 'active',
                               area_names=lambda row: [area['province'] for area in row['areas']]),
    'air_stations': Dataset('Stacje monitoringu jakości powietrza w katalogu', 'GIOŚ', 'gios', ('stations',)),
    'road_incidents': Dataset('Utrudnienia na drogach krajowych w bieżącym wykazie', 'GDDKiA', 'gddkia',
                              include=lambda row: not row['upcoming'] and not row['planned_end_passed'],
                              clock_field='source_generated_at'),
}


def catalogue(state):
    result = []
    for key, spec in DATASETS.items():
        service = getattr(state, spec.service)
        enabled = service.enabled[spec.args[0]] if isinstance(service.enabled, dict) else service.enabled
        result.append({'dataset': key, 'label': spec.label, 'source': spec.source,
                       'available': bool(enabled and (not service.demo or spec.demo_samples)),
                       'demo': bool(service.demo and spec.demo_samples),
                       'metrics': [{'metric': 'records', 'label': 'Liczba rekordów', 'operations': ['count']},
                                   *[{'metric': k, 'label': m.label, 'unit': m.unit,
                                      'operations': ['count', *REDUCERS], 'thresholds': list(PREDICATES)}
                                     for k, m in spec.metrics.items()]]})
    return result


def compare_snapshot(spec, snapshot, metric_key='records', operation='count', order='desc',
                     condition=None, threshold=None):
    metric = spec.metrics.get(metric_key)
    as_of = snapshot.get(spec.clock_field)
    result = {'source': snapshot.get('source_name') or spec.source, 'as_of': as_of,
              'dataset_label': spec.label, 'metric': metric.label if metric else spec.label, 'operation': operation,
              'unit': metric.unit if metric and operation != 'count' else 'szt.',
              'threshold': threshold, 'condition': condition, 'threshold_unit': metric.unit if metric else None,
              'order': order, 'demo': bool(snapshot.get('demo')), 'ranking': [], 'leaders': []}
    if (snapshot.get('status') not in ('ready', 'success', 'empty', 'demo') or not as_of or snapshot.get('stale')):
        return {**result, 'ok': False, 'message': snapshot.get('message') or 'Brak kompletnego aktualnego odczytu.'}
    names = {p['admin_code']: p['name'] for p, _, _ in indexed_provinces()}
    by_name = {v.casefold(): k for k, v in names.items()}
    values = {code: [] for code in names}
    observed = dict.fromkeys(names, 0)
    unmapped = snapshot.get('unmapped_count', 0)
    missing_values = 0
    predicate = PREDICATES.get(condition)
    for row in snapshot[spec.rows]:
        if not spec.include(row):
            continue
        if spec.area_names:
            # One warning may cover multiple provinces but only counts once in each.
            areas = {by_name.get(name.strip().casefold()) for name in spec.area_names(row)}
            if None in areas:
                areas.discard(None)
                if areas:
                    unmapped += 1
        else:
            lon, lat = row.get('longitude'), row.get('latitude')
            if lon is None or lat is None:
                declared = by_name.get(str(row.get('province', '')).strip().casefold())
                areas = [declared] if declared else []
            else:
                areas = provinces_for_point(lon, lat)[:1]
        if not areas:
            unmapped += 1
            continue
        value = metric.read(row) if metric else 1
        if type(value) not in (float, int) or not math.isfinite(value):
            missing_values += 1
            continue
        for code in areas:
            observed[code] += 1
            if predicate is None or predicate(value, threshold):
                values[code].append(value)
    ranking = []
    for code, name in names.items():
        samples = values[code]
        value = None
        if operation == 'count':
            if not metric or observed[code]:
                value = len(samples)
        elif samples:
            value = REDUCERS[operation](samples)
        ranking.append({'code': code, 'name': name, 'value': value, 'samples': len(samples),
                        'observed': observed[code]})
    ranking.sort(key=lambda r: (r['value'] is None, (r['value'] or 0) * (-1 if order == 'desc' else 1), r['code']))
    best = ranking[0]['value']
    leaders = [r for r in ranking if r['value'] == best] if best is not None and any(observed.values()) else []
    return {**result, 'ok': True, 'ranking': ranking, 'leaders': leaders, 'unmapped': unmapped,
            'missing_values': missing_values}


def check_origin(request):
    if request.headers.get('sec-fetch-site', 'same-origin') != 'same-origin':
        raise HTTPException(403, 'Niedozwolone pochodzenie.')


@router.get('/datasets')
async def datasets(request: Request):
    check_origin(request)
    return {'datasets': catalogue(request.app.state)}


@router.get('/provinces')
async def compare(request: Request, dataset: str, metric: str = 'records',
                  operation: Literal['count', 'min', 'max', 'mean'] = 'count',
                  order: Literal['asc', 'desc'] = 'desc', condition: Literal['gt', 'gte', 'lt', 'lte'] | None = None,
                  threshold: float | None = None):
    check_origin(request)
    spec = DATASETS.get(dataset)
    if not spec or (metric != 'records' and metric not in spec.metrics):
        raise HTTPException(422, 'Sprawdź zestawy danych i miary w katalogu porównań.')
    if ((metric == 'records' and (operation != 'count' or condition is not None))
            or (threshold is None) != (condition is None) or (threshold is not None and not math.isfinite(threshold))):
        raise HTTPException(422, 'Sprawdź agregację, jednostkę i warunek progowy dla wybranej miary.')
    snapshot = await getattr(request.app.state, spec.service).fetch(*spec.args)
    return await asyncio.to_thread(compare_snapshot, spec, snapshot, metric, operation, order, condition, threshold)
