import json
import unittest
from datetime import datetime, timezone
from xml.sax.saxutils import escape

from scripts.build_daily import NEWS_URLS, VERSE_URL, news_from, snapshot, verse_from

NOW = datetime(2026, 12, 1, 18, 0, tzinfo=timezone.utc)
LINK = 'https://www.biblegateway.com/passage/?search=Example+1%3A1&version=AMPC'
BBC = 'https://www.bbc.co.uk/news/articles/example?at_medium=RSS&at_campaign=rss'


def verse_fixture(**options):
    item = {'version': 'Amplified Bible, Classic Edition', 'year': '2026', 'month': '12', 'day': '01',
            'rawtext': 'Fixture [with an expansion].', 'display_ref': 'Example 1:1',
            'permalink': LINK.replace('&', '&amp;')}
    return json.dumps({'votd': item | options})


def feed_fixture(*items, description='Short source summary.'):
    rows = ''.join(f'<item><title>{escape(headline)}</title><link>{escape(url)}</link><pubDate>{stamp}</pubDate><description>{escape(description)}</description></item>'
                   for headline, url, stamp in items)
    return f'<rss><channel><title>BBC News</title>{rows}</channel></rss>'


class DailyBuildTest(unittest.TestCase):
    def test_exact_translation_edition_and_date(self):
        actual = verse_from(verse_fixture(), NOW)
        self.assertEqual(actual, {'date': '2026-12-01', 'translation': 'AMPC', 'reference': 'Example 1:1',
                                  'text': 'Fixture [with an expansion].', 'url': LINK})
        for change in ({'version': 'Amplified Bible'}, {'day': '02'}, {'permalink': LINK.replace('AMPC', 'AMP')}, {'rawtext': ''}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                verse_from(verse_fixture(**change), NOW)

    def test_news_only_uses_recent_unique_bbc_links_in_feed_order(self):
        stamp = 'Tue, 01 Dec 2026 16:00:00 GMT'
        actual = news_from(feed_fixture(
            ('Too old', 'https://www.bbc.com/news/articles/old', 'Sat, 28 Nov 2026 16:00:00 GMT'),
            ('External', 'https://example.com/news/articles/evil', stamp),
            ('First & original title', BBC, stamp),
            ('Same story', 'https://www.bbc.com/news/articles/example?other=1', stamp),
            ('Second title', 'https://www.bbc.com/news/articles/example2', stamp)), NOW)
        self.assertEqual([row['headline'] for row in actual['items']], ['First & original title', 'Second title'])
        self.assertEqual(actual['items'][0]['url'], BBC)
        self.assertEqual(actual['items'][0]['summary'], 'Short source summary.')
        duplicate_description = news_from(feed_fixture(('Title', BBC, stamp), description='Title'), NOW)
        self.assertNotIn('summary', duplicate_description['items'][0])
        with self.assertRaises(ValueError):
            news_from(feed_fixture(), NOW)

    def test_independent_fallback_does_not_relabel_old_verse_or_news(self):
        previous = {'verse': {'date': '2026-11-30'}, 'news': {'world': {'fetchedAt': 'old'}}}

        def read(url):
            if url in (VERSE_URL, NEWS_URLS['world']):
                raise OSError('fixture outage')
            return feed_fixture(('Headline', BBC, 'Tue, 01 Dec 2026 16:00:00 GMT'))

        result = snapshot(NOW, previous, read)
        self.assertIsNone(result['verse'])
        self.assertEqual(result['news']['world']['fetchedAt'], 'old')
        self.assertEqual(set(result['news']), {'top', 'technology', 'world'})


if __name__ == '__main__':
    unittest.main()
