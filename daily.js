(() => {
  'use strict';
  const verseSlot = document.getElementById('verse-content');
  const newsSlot = document.getElementById('headlines-content');
  const categories = [
    ['top', 'Top stories', 'https://www.bbc.com/news'],
    ['world', 'World', 'https://www.bbc.com/news/world'],
    ['technology', 'Technology', 'https://www.bbc.com/news/technology'],
  ];
  const hour = 3600000;
  const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const updateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function link(text, url) {
    const node = element('a', text);
    node.href = url;
    return node;
  }
  function sourceURL(value, domains) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password && domains.includes(url.hostname)) return url;
    } catch { /* Ignore unavailable or invalid links. */ }
    return null;
  }
  function formatTime(value, formatter) {
    const node = element('time', formatter.format(Date.parse(value)));
    node.dateTime = value;
    return node;
  }
  function renderVerse(verse, now) {
    const today = now.toISOString().slice(0, 10);
    const url = sourceURL(verse?.url, ['www.biblegateway.com']);
    if (verse?.date !== today || verse.translation !== 'AMPC' || !url || url.searchParams.get('version') !== 'AMPC' ||
        typeof verse.text !== 'string' || !verse.text.trim() || typeof verse.reference !== 'string' || !verse.reference.trim()) return;
    const quote = element('blockquote', '', 'verse-quote');
    quote.cite = url.href;
    quote.append(element('p', verse.text));
    const reference = element('p', '', 'verse-reference');
    reference.append(link(`${verse.reference} · AMPC`, url.href));
    const edition = element('p', '', 'reading-note');
    edition.append(formatTime(verse.date, dateFormat));
    verseSlot.replaceChildren(edition, quote, reference);
  }
  function renderHeadlines(news, now) {
    const fragment = document.createDocumentFragment();
    const seen = new Set();
    let anyNews = false;
    for (const [key, title, fallback] of categories) {
      const feed = news?.[key];
      const stamp = Date.parse(feed?.fetchedAt);
      const age = +now - stamp;
      const section = element('section', '', 'headline-group');
      const heading = element('h4', title);
      heading.id = `headlines-${key}`;
      section.setAttribute('aria-labelledby', heading.id);
      section.append(heading);
      const list = element('ul', '', 'headline-list');
      list.setAttribute('role', 'list'); // Preserve list semantics when bullets are hidden in Safari.
      if (Number.isFinite(stamp) && age >= -hour && age < 48 * hour && Array.isArray(feed.items)) {
        for (const item of feed.items) {
          const url = sourceURL(item?.url, ['www.bbc.com', 'www.bbc.co.uk']);
          const articleAge = +now - Date.parse(item?.publishedAt);
          if (!url || !url.pathname.startsWith('/news/') || typeof item.headline !== 'string' || !item.headline.trim() ||
              !Number.isFinite(articleAge) || articleAge < -hour || articleAge >= 48 * hour) continue;
          const identity = url.pathname;
          if (seen.has(identity)) continue;
          seen.add(identity);
          const row = element('li');
          const text = element('div');
          text.append(element('h5', item.headline));
          if (typeof item.summary === 'string' && item.summary.trim() && item.summary.length <= 400) {
            text.append(element('p', item.summary, 'headline-summary'));
          }
          const source = link('Source ↗', url.href);
          source.className = 'headline-source';
          source.target = '_blank';
          source.rel = 'noopener';
          source.setAttribute('aria-label', `Source: ${item.headline} (opens in a new tab)`);
          row.append(text, source);
          list.append(row);
          if (list.childElementCount >= 3) break;
        }
      }
      if (list.childElementCount) {
        anyNews = true;
        const meta = element('p', age > 4 * hour ? 'Last available: ' : 'Checked ', 'reading-note news-updated');
        meta.append(formatTime(feed.fetchedAt, updateFormat));
        section.append(meta, list);
      } else {
        const note = element('p', 'No recent headlines available. ', 'reading-note');
        note.append(link(`Browse ${title.toLowerCase()} on BBC News`, fallback), '.');
        section.append(note);
      }
      fragment.append(section);
    }
    if (anyNews) newsSlot.replaceChildren(fragment);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  fetch(new URL('daily.json', document.baseURI), { cache: 'no-cache', signal: controller.signal })
    .then(response => {
      if (!response.ok) throw new Error('Daily reading unavailable');
      return response.json();
    })
    .then(data => {
      const now = new Date();
      renderVerse(data?.verse, now);
      renderHeadlines(data?.news, now);
    })
    .catch(() => { /* Publisher links in the HTML remain available. */ })
    .finally(() => clearTimeout(timeout));
})();
