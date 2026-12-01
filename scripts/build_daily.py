#!/usr/bin/env python3
"""Build a same-origin snapshot from the publishers' public syndication feeds."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

VERSE_URL = 'https://www.biblegateway.com/votd/get/?format=json&version=AMPC'
NEWS_URLS = {
    'top': 'https://feeds.bbci.co.uk/news/rss.xml?edition=us',
    'world': 'https://feeds.bbci.co.uk/news/world/rss.xml',
    'technology': 'https://feeds.bbci.co.uk/news/technology/rss.xml',
}
PUBLISHED = 'https://brendanhummel.github.io/study/daily.json'
SITE_FILES = ('index.html', 'study.css', 'timer.js', 'daily.js', 'weather.js', 'study-desk.svg', 'study-icon.svg')
MAX_BODY = 2 * 1024 * 1024


def fetch(url):
    request = Request(url, headers={'User-Agent': 'Study daily reading feed reader/1.0'})
    with urlopen(request, timeout=12) as response:
        payload = response.read(MAX_BODY + 1)
    if len(payload) > MAX_BODY:
        raise ValueError('Feed exceeded size limit')
    return payload


def allowed_url(raw, hosts):
    url = urlsplit(raw)
    return url.scheme == 'https' and url.netloc in hosts


def verse_from(raw, now):
    verse = json.loads(raw)['votd']
    if verse['version'] != 'Amplified Bible, Classic Edition':
        raise ValueError('Bible Gateway returned a different translation')
    day = date(int(verse['year']), int(verse['month']), int(verse['day']))
    if day != now.date():
        raise ValueError(f'Bible Gateway has not published the verse for {now.date()} UTC')
    link = unescape(verse['permalink'])
    if not allowed_url(link, {'www.biblegateway.com'}) or parse_qs(urlsplit(link).query).get('version') != ['AMPC']:
        raise ValueError('AMPC passage link could not be verified')
    if not verse['rawtext'].strip() or not verse['display_ref'].strip():
        raise ValueError('AMPC feed returned an empty verse')
    return {'date': day.isoformat(), 'translation': 'AMPC', 'reference': verse['display_ref'],
            'text': unescape(verse['rawtext']), 'url': link}


def news_from(raw, now):
    root = ElementTree.fromstring(raw)
    if root.findtext('./channel/title') != 'BBC News':
        raise ValueError('Feed is not labeled BBC News')
    rows = []
    seen = set()
    for item in root.findall('./channel/item'):
        headline = (item.findtext('title') or '').strip()
        link = (item.findtext('link') or '').strip()
        path = urlsplit(link).path
        if not headline or not allowed_url(link, {'www.bbc.co.uk', 'www.bbc.com'}) or not path.startswith('/news') or path in seen:
            continue
        try:
            published = parsedate_to_datetime(item.findtext('pubDate', '')).astimezone(timezone.utc)
        except (TypeError, ValueError):
            continue
        if not now - timedelta(hours=48) <= published <= now + timedelta(hours=1):
            continue
        seen.add(path)
        row = {'headline': headline, 'url': link, 'publishedAt': published.isoformat(timespec='seconds')}
        summary = ' '.join((item.findtext('description') or '').split())
        if summary and summary != headline and len(summary) <= 400:
            row['summary'] = summary
        rows.append(row)
        if len(rows) == 9:  # Extra candidates let the page de-duplicate overlapping feeds.
            break
    if not rows:
        raise ValueError('BBC News feed contained no recent headlines')
    return {'fetchedAt': now.isoformat(timespec='seconds'), 'items': rows}


def snapshot(now, previous=None, read=fetch):
    previous = previous or {}
    parsers = {'verse': (VERSE_URL, verse_from), **{key: (url, news_from) for key, url in NEWS_URLS.items()}}
    result = {'verse': None, 'news': {}}
    with ThreadPoolExecutor(max_workers=len(parsers)) as pool:
        pending = {key: pool.submit(read, url) for key, (url, _) in parsers.items()}
        for key, (_, parser) in parsers.items():
            try:
                record = parser(pending[key].result(), now)
                print(f'{key}: refreshed')
            except (OSError, ValueError, KeyError, TypeError, AttributeError, ElementTree.ParseError) as exc:
                print(f'::warning::{key}: {exc}')
                if key == 'verse':
                    record = previous.get('verse')
                    if not record or record.get('date') != now.date().isoformat():
                        record = None
                else:
                    record = (previous.get('news') or {}).get(key)
            if key == 'verse':
                result['verse'] = record
            elif record:
                result['news'][key] = record
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True, help='Directory to write the static Pages artifact')
    parser.add_argument('--published-fallback', action='store_true', help='Reuse the last public snapshot if a feed is unavailable')
    args = parser.parse_args()
    previous = None
    if args.published_fallback:
        try:
            previous = json.loads(fetch(PUBLISHED))
        except (OSError, ValueError):
            pass  # The first deployment has no prior snapshot.
    data = snapshot(datetime.now(timezone.utc), previous)
    # Do not replace a good deployment with a blank artifact on total upstream failure.
    if not data['verse'] and not data['news']:
        parser.exit(1, 'Neither provider returned usable content.\n')
    args.output.mkdir(parents=True, exist_ok=True)
    root = Path(__file__).resolve().parents[1]
    for name in SITE_FILES:
        (args.output / name).write_bytes((root / name).read_bytes())
    (args.output / 'daily.json').write_text(json.dumps(data, ensure_ascii=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
