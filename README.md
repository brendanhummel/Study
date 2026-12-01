# Study

A static study room with a focus timer, two inline iHeartRadio stations, a daily reading section, and local time and weather.

## Preview

```sh
python3 -m unittest discover -s tests -v
python3 scripts/build_daily.py --output _site
python3 -m http.server --directory _site 8000
```

The build fetches Bible Gateway’s [Verse of the Day](https://www.biblegateway.com/usage/votd/docs/) in the Amplified Bible, Classic Edition (AMPC) and the [BBC News headline feeds](https://www.bbc.co.uk/news/10628494). Story summaries come from the publisher’s feed, not from AI or scraped articles. The page links to the original passage and stories and gives the publishers’ required credit. No verse archive, API key, or browser-side feed proxy is used. Dates for the daily verse follow Bible Gateway’s UTC edition date; headlines are grouped by source feed, not ranked by an algorithm. Expired or unavailable content falls back to publisher links.

Time and weather use the selected city’s time zone, or the device clock until a location is selected. [Open-Meteo](https://open-meteo.com/en/docs) receives the search term for city lookups and approximate coordinates (rounded to two decimal places) for weather. Study does not request device location until the visitor clicks **Use my location**, and does not save device coordinates. Manually chosen cities are saved in browser storage and can be cleared in the city picker.

## Publishing

Use **Settings → Pages → Source → GitHub Actions**. `study-pages.yml` deploys from `main` on push, at 17 minutes past each hour, or when run manually. The build reuses surviving entries from the previous public snapshot during partial feed failures and leaves the current deployment intact if neither publisher returns usable content. GitHub can delay scheduled jobs and disables them on public repositories after 60 days without repository activity; re-enable the workflow in Actions if that happens.

To go back to branch-based publishing, revert this feature and set GitHub Pages back to **Deploy from a branch → main → / (root)**.
