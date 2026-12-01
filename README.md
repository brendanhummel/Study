# Study

A static study room with a focus timer, two inline iHeartRadio stations, and a daily reading section.

## Preview

```sh
python3 -m unittest discover -s tests -v
python3 scripts/build_daily.py --output _site
python3 -m http.server --directory _site 8000
```

The build fetches Bible Gateway’s [Verse of the Day](https://www.biblegateway.com/usage/votd/docs/) in the Amplified Bible, Classic Edition (AMPC) and the [BBC News headline feeds](https://www.bbc.co.uk/news/10628494). The page links to the original passage and stories and gives the publishers’ required credit. No verse archive, API key, or browser-side feed proxy is used. Dates for the daily verse follow Bible Gateway’s UTC edition date; headlines are grouped by source feed, not ranked by an algorithm. Expired or unavailable content falls back to publisher links.

## Publishing

Use **Settings → Pages → Source → GitHub Actions**. `study-pages.yml` deploys from `main` on push, at 17 minutes past each hour, or when run manually. The build reuses surviving entries from the previous public snapshot during partial feed failures and leaves the current deployment intact if neither publisher returns usable content. GitHub can delay scheduled jobs and disables them on public repositories after 60 days without repository activity; re-enable the workflow in Actions if that happens.

To go back to branch-based publishing, revert this feature and set GitHub Pages back to **Deploy from a branch → main → / (root)**.
