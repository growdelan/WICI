"""Build the bundled Polish locality index from an explicitly downloaded PRNG ZIP.

See the PRNG / SGJP section of THIRD_PARTY_NOTICES.md for source and rebuild instructions.
The builder's dependencies are not needed by WICI at runtime.
"""
import argparse
import gzip
import hashlib
import io
import json
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path
from zipfile import ZipFile

import morfeusz2
from openpyxl import load_workbook
from pyproj import Transformer

SOURCE = 'https://opendata.geoportal.gov.pl/prng/PRNG_MIEJSCOWOSCI_XLSX.zip'
OUTPUT = Path(__file__).resolve().parents[1] / 'src/wici/data/places-pl.json.gz'
FIELDS = ['id', 'name', 'genitive', 'locative', 'kind', 'province', 'parent_id',
          'lat', 'lon', 'municipality', 'county']
COLUMNS = {
    'id': 'identyfikator PRNG', 'name': 'nazwa główna', 'gen': 'dopełniacz',
    'status': 'status nazwy', 'type': 'rodzaj obiektu', 'parent': 'identyfikator miejscowości nadrzędnej',
    'system': 'system zewnętrzny', 'simc': 'identyfikator zewnętrzny', 'xy': 'współrzędne prostokątne XY',
    'county': 'powiat', 'gmina': 'gmina', 'teryt': 'identyfikator gminy',
}


def source_records(path):
    with ZipFile(path) as archive:
        date, = (m.group(1) for name in archive.namelist()
                 if (m := re.fullmatch(r'Export danych PRNG z dnia (\d{4}-\d{2}-\d{2})\.txt', name)))
        workbook = load_workbook(io.BytesIO(archive.read('PRNG_MIEJSCOWOSCI_XLSX.xlsx')),
                                 read_only=True, data_only=True)
        try:
            rows = workbook.active.values
            header = next(rows)
            columns = {key: header.index(title) for key, title in COLUMNS.items()}
            records = []
            for row in rows:
                place_type = row[columns['type']]
                independent = row[columns['status']] == 'urzędowa' and not row[columns['parent']]
                if independent or place_type == 'część miasta':
                    records.append({key: str(row[i]).strip() if row[i] is not None else ''
                                    for key, i in columns.items()})
        finally:
            workbook.close()
    return date, records


def tags_overlap(left, right):
    return not set(left.split('.')).isdisjoint(right.split('.'))


def inflector(dictionary):
    """Emit a case only when the dictionary and the PRNG genitive agree unambiguously."""
    @lru_cache(maxsize=32000)
    def word_cases(word, hint):
        genitive, locative = set(), set()
        for _, _, (surface, lemma, tag, labels, _) in dictionary.analyse(word):
            parts = tag.split(':')
            if surface != word or parts[0] not in ('subst', 'adj') or 'nom' not in parts[2].split('.'):
                continue
            if 'nazwisko' in labels and not any('geograficzn' in label for label in labels):
                continue
            cases = {'gen': set(), 'loc': set()}
            for candidate, _, generated_tag, _, _ in dictionary.generate(lemma):
                form = generated_tag.split(':')
                if (form[0] != parts[0] or not tags_overlap(form[1], parts[1])
                        or not tags_overlap(form[3], parts[3]) or form[4:] != parts[4:]):
                    continue
                candidate = candidate[:1].upper() + candidate[1:] if word[0].isupper() else candidate
                for case in cases.keys() & set(form[2].split('.')):
                    cases[case].add(candidate)
            match = {value for value in cases['gen'] if
                     (value.casefold().endswith(hint[1:].casefold()) if hint.startswith('-')
                      else value.casefold() == hint.casefold())}
            if match:
                genitive.update(match)
                locative.update(cases['loc'])
        if not genitive and word == hint:  # fixed words in names like "Nakło nad Notecią"
            return word, word
        return (next(iter(genitive)) if len(genitive) == 1 else None,
                next(iter(locative)) if len(locative) == 1 and len(genitive) == 1 else None)

    def name_cases(name, hint):
        words = re.split(r'([ -]+)', name)
        hints = re.findall(r'-?[\w’]+', hint)
        if len(words[::2]) != len(hints):
            return None, None
        genitive, locative = words.copy(), words.copy()
        for i, (word, ending) in enumerate(zip(words[::2], hints, strict=True)):
            genitive[i*2], locative[i*2] = word_cases(word, ending)
        return tuple(''.join(parts) if all(parts) else None for parts in (genitive, locative))
    return name_cases


def build(path):
    date, records = source_records(path)
    transformer = Transformer.from_crs(2180, 4326, always_xy=True)
    dictionary = morfeusz2.Morfeusz()
    cases = inflector(dictionary)
    cities = {r['simc']: r['id'] for r in records if r['type'] == 'miasto' and r['system'] == 'TERYT (SIMC)'}
    official_parts = {(r['parent'], r['name'].casefold()) for r in records
                      if r['type'] == 'część miasta' and r['status'] == 'urzędowa'}
    rows = []
    for r in records:
        kind, parent_id = 'locality', None
        if r['type'] == 'miasto':
            kind = 'city'
        elif r['type'] == 'część miasta':
            kind, parent_id = 'district', cities.get(r['parent'])
            if not parent_id:
                continue  # source SIMC does not resolve to a city
            if r['status'] != 'urzędowa' and (r['parent'], r['name'].casefold()) in official_parts:
                continue
        x, y = map(float, r['xy'].split())
        lon, lat = transformer.transform(x, y)
        if not (48.5 <= lat <= 55.1 and 14 <= lon <= 24.3 and re.fullmatch(r'\d{7}', r['teryt'])):
            raise ValueError(f'Niepoprawne współrzędne lub kod gminy dla PRNG {r["id"]}')
        genitive, locative = cases(r['name'], r['gen'])
        municipality = r['gmina'].split('-gmina ')[0].strip()
        rows.append([r['id'], r['name'], genitive, locative, kind, r['teryt'][:2], parent_id,
                     round(lat, 6), round(lon, 6), municipality, r['county']])
    rows.sort(key=lambda row: int(row[0]))
    if len({r[0] for r in rows}) != len(rows):
        raise ValueError('Powtórzony identyfikator PRNG')
    return {'source': SOURCE, 'date': date, 'input_sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
            'dictionary': dictionary.dict_id(), 'fields': FIELDS, 'rows': rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--output', type=Path, default=OUTPUT)
    args = parser.parse_args()
    data = build(args.archive)
    with (args.output.open('wb') as target,
          gzip.GzipFile(filename='', fileobj=target, mode='wb', mtime=0) as compressed):
        compressed.write(json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode())
    print(data['date'], dict(Counter(r[4] for r in data['rows'])),
          'genitive:', sum(bool(r[2]) for r in data['rows']), 'locative:', sum(bool(r[3]) for r in data['rows']))


if __name__ == '__main__':
    main()
