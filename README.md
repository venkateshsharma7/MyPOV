# MyPOV

A full-stack social platform for movie lovers: log what you watch, write your take (your "POV"), follow friends, chat in group spaces and get recommendations that learn from your own reviews.

**Live:** [mypov.netlify.app](https://mypov.netlify.app/)

![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)

## Features

- **Diary**: log every watch with half-star ratings, a ♥ like and a rewatch flag, grouped by month and filterable by year
- **Watchlist**: save films from any movie page; logging a film removes it from your watchlist automatically
- **Profiles**: pin your top-4 favourite films, plus films-this-year, a ratings histogram and top genres (computed with a MongoDB aggregation)
- **Movie pages**: community rating spread, cast, trailer, and one-click "log" or "watchlist"
- **Recommendations**: content-based engine built on your own ratings, optionally re-ranked by Gemini
- **Taste DNA**: a profile page that summarises each user's genre and rating patterns
- **Social**: follow users, like and comment, activity feed, public feed, trending
- **Spaces**: group chat rooms with invite codes, typing indicators and `@mention` autocomplete
- **AI assistant**: a movie chat bot powered by Gemini
- **Movie data**: search and details from the TMDB and OMDb APIs
- **Admin panel**: role-gated moderation, a registrations on/off switch, and status checks for API keys (the keys themselves never reach the browser)

## How the recommendation engine works

`server/services/`

1. **Profile**: Each review becomes a weighted signal. The weight starts at the user's rating, with boosts for highly rated movies (8+ and 9+) and for entries where the user wrote a POV.
2. **Vectors**: Movie overviews and genres are tokenised, stemmed and turned into TF-IDF vectors with the `natural` library (`embeddingService.js`).
3. **Similarity**: Candidates are scored by cosine similarity to the user's weighted taste vector (`similarityService.js`), combined with genre overlap and rating signals (`recommendationEngine.js`).
4. **Re-rank (optional)**: When `GEMINI_API_KEY` is set, Gemini re-orders the top candidates. Without it, the content-based ranking is returned (`aiRecommendationReranker.js`).

## Architecture

```
client/  React 19 + Vite + Tailwind ──fetch──▶  server/  Express 5 REST API ──▶ MongoDB (Mongoose)
                                                    ├── TMDB / OMDb  (movie data)
                                                    └── Gemini       (chat, re-ranking)
```

**Security and reliability:**
- JWT authentication and bcrypt password hashing; an expired token signs the user out and returns them to the page they were on.
- Helmet headers, a CORS allow-list, per-route rate limits and `express-validator` input checks.
- Search text is regex-escaped before it reaches MongoDB.
- Likes and follows use atomic `$addToSet` / `$pull`, so concurrent clicks can't lose updates.
- Deleting an entry or a user also removes its comments, activity, likes and follow links.
- External-API caches are size-capped, so memory stays bounded.

**Performance:** every page is lazy-loaded as its own chunk. Profile stats come from one `$facet` aggregation instead of loading every review.

## Run locally

**Prerequisites:** Node.js 18+, MongoDB (local or Atlas), and TMDB and OMDb API keys.

```bash
# backend
cd server
cp .env.example .env     # fill in MONGO_URI, JWT_SECRET, TMDB_KEY, OMDB_KEY, optionally GEMINI_API_KEY
npm install
npm run dev              # http://localhost:5000

# frontend (second terminal)
cd client
cp .env.example .env     # VITE_API_URL=http://localhost:5000/api
npm install
npm run dev              # http://localhost:5173
```

## Tests

```bash
cd server && npm test    # node:test + Supertest: 20 tests (HTTP layer, validation, auth guards, CORS, engine, utils)
cd client && npm test    # Vitest + React Testing Library: 16 tests (star rating, histogram, routing guards, API client)
```

The API is assembled by `createApp()` in `server/app.js`, so tests exercise the real middleware stack without opening a port or needing a database.

## API overview

| Area | Routes |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login` |
| Entries (diary) | `GET / POST / PUT / DELETE /api/entries`, `POST /api/entries/:id/like`, `GET /api/entries/movie/:key` |
| Watchlist | `GET / POST /api/watchlist`, `GET /api/watchlist/status`, `DELETE /api/watchlist/:id` |
| Recommendations | `GET /api/recommendations` |
| Users | `GET /api/users/:username` (profile + stats), `PUT /api/users/me/favorites`, `POST /api/users/:username/follow`, `GET /api/users/:username/taste-dna` |
| Social | `/api/activity`, `/api/entries/public`, `/api/trending`, `/api/comments` |
| Spaces | create, join, leave, invite codes, messages, typing |
| AI | `POST /api/ai/chat` |
| Movie data | `/api/tmdb/*` |
| Health | `GET /api/health` |

## Deployment

The frontend is on Netlify (`netlify.toml`) and the API is on Render (`render.yaml`). See [DEPLOYMENT.md](DEPLOYMENT.md) for environment variables.

## Project structure

```
client/src/
  api/          API client modules
  components/   Shared UI (Navbar, cards, hero)
  pages/        Diary, Watchlist, Profile, MoviePage, Recommendations, Spaces, TasteDNA, Admin, ...
  styles/       shared library styles
  tests/
server/
  app.js        createApp(): middleware + routes (imported by index.js and the tests)
  routes/       auth, entries, watchlist, recommendations, users, spaces, ai, tmdb, trending, activity, comments, admin
  services/     recommendation engine, TF-IDF embeddings, similarity, Gemini, cascade deletes
  utils/        regex escaping, size-capped cache
  models/       Mongoose schemas
  middleware/   auth, validation, rate limiting
  scripts/      manual smoke test for admin sign-up
  tests/        node:test + Supertest
```
