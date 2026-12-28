# Putting OpenGrade online (free)

The website runs on **Vercel** and the API runs on **Render**, both on free plans.
GitHub runs a nightly job that refreshes the data. After setup you don't run anything by hand.

```
GitHub repo ──push──► Vercel (website)  ──► Render (API) ◄── new data every night
     │                                                        ▲
     └── nightly "Refresh data" job ── publishes database ────┘
```

* **New data:** every night (about 5–6 am Eastern) the job downloads nflverse data, rebuilds
  everything, runs the data checks, and publishes a small database (~25 MB). The API picks it up
  within 30 minutes, usually right away. Pages refresh their cache within about an hour.
  If a check fails, nothing is published and the site keeps the last good data.
* **Your code changes:** push to the `main` branch. Vercel rebuilds the website and Render
  redeploys the API on their own. If you change the data or API code, the data job also reruns.

You need free accounts on GitHub, Render and Vercel. Sign in to Render and Vercel with your
GitHub account so they can see the repo.

## 1. Put the code on GitHub

Create an **empty public** repo on github.com (no README). Public matters: the API downloads
the database from the repo's Releases page, which only works without a password on a public repo.

Then in a terminal, inside your `opengrade` folder:

```
git init -b main
git add .
git commit -m "OpenGrade"
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
git push -u origin main
```

`data/`, `node_modules` and `.next` are skipped on purpose (see `.gitignore`).

## 2. Build the data once

On GitHub: **Actions** tab → **Refresh data** → **Run workflow**. It takes about 5 minutes.
When it's green, the repo's **Releases** page has a release called `data-latest` with
`serving.duckdb` and `version.txt`.

## 3. Start the API on Render

1. Render dashboard → **New** → **Blueprint** → pick your repo. Render reads `render.yaml`.
2. It asks for `DATA_URL`. Enter
   `https://github.com/YOUR-USERNAME/YOUR-REPO/releases/download/data-latest/serving.duckdb`
3. Click **Apply**. When it's live, open `https://YOUR-API.onrender.com/api/health`.
   You should see `"ok": true` and a data version.
4. Open the service's **Environment** tab and copy the value of `REFRESH_TOKEN`.

## 4. Connect GitHub to the API

GitHub repo → **Settings** → **Secrets and variables** → **Actions**:

* **Secrets** tab → New secret `REFRESH_TOKEN` = the value from Render.
* **Variables** tab → New variable `API_URL` = `https://YOUR-API.onrender.com` (no slash at the end).

This lets the nightly job tell the API to load new data right away. It also turns on the
optional **Keep API awake** job (see below).

## 5. Put the website on Vercel

1. Vercel → **Add New** → **Project** → import your repo.
2. **Root Directory:** `web`.
3. **Environment Variables:** `API_URL` = `https://YOUR-API.onrender.com`
4. **Deploy.** You get a link like `https://your-project.vercel.app`.

The build wakes the API first, so a sleeping API won't break it.

## Sleeping API

Render's free plan puts the API to sleep after 15 minutes without visitors, and the next visitor
waits about a minute. `.github/workflows/keep-api-awake.yml` pings it every 10 minutes so that
doesn't happen. One always-on free service uses about 744 of Render's 750 free hours a month,
so keep it to one free Render service. To let it sleep instead, delete that file.

## Checking on it

* **Did last night's refresh work?** Actions tab → Refresh data. A failed run emails you.
* **Which data is live?** `https://YOUR-API.onrender.com/api/health` shows the data version.
* **Load new data now:** Actions → Refresh data → Run workflow.

## Notes

* GitHub pauses scheduled jobs in repos with no commits for 60 days. The nightly job makes an
  empty commit when you get close, so it keeps running.
* Vercel's free Hobby plan is for personal, non-commercial projects, which fits this site.
* A custom domain can be added later in Vercel → Project → Settings → Domains.
