# Isobar

**Your team's weather, every morning.**

Live: https://isobar-forecast.netlify.app · Demo team: https://isobar-forecast.netlify.app/t/demo

Teammates drop a quick update, typed or spoken. Isobar reads each one as weather for a project:

| Weather | Means |
|---|---|
| Clear skies | Shipped, or going well |
| Cloudy | Steady, nothing shipped |
| Fog | Waiting on someone else |
| Showers | Slow, bugs piling up |
| Thunderstorms | Broken, or at real risk |

Every morning the team opens one page: an AI-written forecast ("Storm over Checkout, help there first"), an **isobar map** where each project is a pressure system, and the last week as weather.

Because every day is kept, December gives you **your year in weather**: a square for every working day, the stormiest month, the longest clear run, everything you shipped (the sunny days) and what the storms taught you, plus an AI climate report of the year.

Built for Netlify Unwrapped, Week 2 (work tools).

## How it uses Netlify

- **Netlify AI Gateway** does all the AI, with no API keys in the code:
  - each update is read by `claude-haiku-4-5` into structured weather (project, weather, pressure 0–100, a one-line summary, anything shipped, any lesson)
  - the morning forecast and the year's climate report are written by `claude-sonnet-5-5` from the stored data only
- **Netlify Database** (Postgres) holds teams, projects, every update, one weather row per project per day, the forecasts, and the cached climate report. Migrations live in `netlify/database/migrations/` and run on deploy.
- **Netlify Functions**: one function (`netlify/functions/api.mts`) serves the API.
- The front end is a small Vite + TypeScript app with no framework. The map is drawn on a canvas: the pressure field is the sum of each project's pressure, and the isobars are traced with marching squares.

## Run it yourself

```bash
npm install
npx netlify link          # or: npx netlify sites:create
npx netlify deploy --prod # AI Gateway switches on after the first production deploy
npm run dev               # netlify dev; run `npx netlify database migrations apply` for the local DB
```

## Notes

- The demo team "Harbour Labs" and its year of history are made up (`scripts/seed-demo.py`) and labelled as demo data in the app.
- There are no accounts: a team's link is its key. Posting is rate-limited per visitor.
- Voice input uses the browser's built-in speech recognition (Chrome, Edge, Safari); text always works.
