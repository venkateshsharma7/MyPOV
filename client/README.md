# MyPOV client

React 19 + Vite 8 + Tailwind front end for MyPOV. See the [root README](../README.md) for the full project.

## Scripts

```bash
npm install
cp .env.example .env   # VITE_API_URL=http://localhost:5000/api
npm run dev            # http://localhost:5173
npm test               # Vitest + React Testing Library
npm run lint
npm run build          # production build in dist/
```

## Layout

```
src/
  App.jsx        routes; every page is lazy-loaded into its own chunk
  api/           client.js (fetch wrapper: JWT, errors, expired-session redirect), watchlist, spaces, omdb, tmdb ...
  components/    Navbar, StarRating (half stars), RatingHistogram, WatchlistButton, post cards ...
  pages/         Diary, Watchlist, Profile, MoviePage, LogEntry, Recommendations, Spaces, TasteDNA, Admin ...
  styles/        library.css (shared Diary / Watchlist / Profile styles)
  utils/         rating helpers (1–10 ⇄ half stars, month grouping), placeholders
  tests/         component and unit tests
```

## Ratings

The API stores ratings as integers from 1 to 10. The UI shows them as 0.5–5 stars, one point per half star (`utils/rating.js`), so half-star ratings needed no schema change.
