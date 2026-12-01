# LinkSnap

**Your links. Shorter. Smarter.**

LinkSnap is a lightweight URL shortener with a public landing page, a private admin dashboard, custom aliases, MongoDB-backed link storage, and aggregate click analytics. The public shortener creates generated links; custom aliases and link management remain in the protected admin dashboard. The frontend uses plain HTML, CSS, and vanilla JavaScript; the API uses Express and Mongoose.

> Deployment state and environment variables are managed by your hosting accounts and are not stored in this repository.

## Features

- Shorten HTTP and HTTPS links, with optional custom codes
- Public homepage at `/` and private admin sign-in/dashboard at `/admin`
- Private dashboard protected by a server-validated admin password and revocable, HTTP-only server-side session
- Manage, search, sort, copy, open, and delete links
- Click totals and last-clicked timestamps recorded during redirects
- Responsive dashboard, loading/error/empty states, accessible dialog, and keyboard focus styles
- Rate-limited API, URL/alias validation, Helmet, CORS allowlist, and safe public error messages
- No visitor IP address, browser fingerprint, or user-agent analytics are stored

## Tech stack

- Frontend: HTML5, CSS3, vanilla JavaScript modules, Lucide icons
- Backend: Node.js, Express 5, Mongoose, `express-session`, and `connect-mongo`
- Database: MongoDB / MongoDB Atlas
- Deployment targets: Vercel (frontend) and Render (backend)

## Project structure

```text
frontend/
  404.html
  admin/index.html
  config.js
  index.html
  vercel.mjs
  css/
    home.css
    style.css
  js/
    api.js
    app.js
    auth.js
    dashboard.js
    home.js
  test/routing.test.js
backend/
  app.js
  server.js
  package.json
  .env.example
  config/db.js
  middleware/
  models/Link.js
  routes/
  test/api.test.js
  utils/
README.md
```

## Requirements

- Node.js 20.8 or newer and npm
- A MongoDB database (local MongoDB or MongoDB Atlas)

## Local setup

### 1. Configure MongoDB

For Atlas, create a cluster and database user, allow your development IP in Network Access, and copy the connection string. Replace the username, password, and database name in the connection string as appropriate. Do not commit the actual URI.

### 2. Configure the backend

In PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
```

Edit `backend/.env` and set:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string |
| `ADMIN_PASSWORD` | Private dashboard password; use at least 12 characters |
| `SESSION_SECRET` | Random signing secret; use at least 32 characters |
| `FRONTEND_URL` | Allowed frontend origin; locally `http://localhost:5173` |
| `BASE_URL` | Public origin used to construct short links; locally `http://localhost:5000` |
| `PORT` | API port; defaults to `5000` |
| `NODE_ENV` | Use `development` locally and `production` in deployment |

Generate a session secret locally with Node:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

### 3. Install and start the API

```powershell
cd backend
npm install
npm start
```

The API listens on `http://localhost:5000`. It checks required environment variables and MongoDB availability at startup.

### 4. Start the static frontend

In a second terminal from the repository root:

```powershell
npx serve frontend -l 5173
```

Open `http://localhost:5173` for the public homepage or `http://localhost:5173/admin` for the admin sign-in and dashboard. The frontend's `frontend/config.js` automatically targets `http://localhost:5000` only when served from the local development host on port `5173`. For another local frontend origin, set `configuredApiBase` in that file to the backend origin. The backend already allows the `http://localhost:5173` origin shown in `.env.example`.

## Tests

Run backend route tests without a live MongoDB instance:

```powershell
cd backend
npm test
```

These tests exercise authentication, session revocation, URL rejection, custom-code conflicts, public shortening, click tracking and redirect, stats, deletion, and origin validation using an in-memory link model and session store. They do not replace an end-to-end check against your own MongoDB deployment.

Run frontend route, Vercel configuration, and API-connectivity checks from the repository root:

```powershell
node --test frontend/test/*.test.js
```

## API

All administrative endpoints require the HTTP-only admin session cookie. Send JSON with `Content-Type: application/json` for request bodies.

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Service health |
| `POST` | `/api/shorten` | Public, rate-limited | Body: `{"url":"https://example.com"}`; creates a generated short link |
| `GET` | `/api/auth/session` | Public | Check whether the current browser session is authenticated |
| `POST` | `/api/auth/login` | Public, rate-limited | Body: `{"password":"..."}` |
| `POST` | `/api/auth/logout` | Public | Clear the session |
| `POST` | `/api/links` | Admin | Body: `{"url":"https://example.com","customCode":"my-link"}` (`customCode` optional) |
| `GET` | `/api/links` | Admin | List links; optional `sort=clicks` and `search=term` |
| `GET` | `/api/links/:code` | Admin | Read a link |
| `DELETE` | `/api/links/:code` | Admin | Delete a link and its click history |
| `GET` | `/api/stats` | Admin | Total links, clicks, and average clicks per link |
| `GET` | `/:code` | Public | Record one click and redirect to the stored destination |

Custom codes accept 3–32 letters, numbers, hyphens, and underscores. Reserved routes (including `api`, `admin`, `dashboard`, `analytics`, `settings`, and `health`) cannot be used as aliases.

## Deployment

### MongoDB Atlas

1. Create an Atlas cluster and database user.
2. Add the Render service's outbound access as permitted by your Atlas network policy. For a quick personal test you may temporarily allow broader access, but restrict this for a production service.
3. Put the Atlas connection string in Render's `MONGODB_URI` environment variable, not in source control.
4. The unique `shortCode` index is declared by the Mongoose model and is created when the model initializes.

### Backend on Render

Create a Node web service with:

- Root directory: `backend`
- Build command: `npm install`
- Start command: `npm start`
- Environment variables: `MONGODB_URI`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `FRONTEND_URL`, `BASE_URL`, `NODE_ENV=production`
- Render supplies `PORT`; the server reads it automatically.

`FRONTEND_URL` can contain a comma-separated list of exact allowed origins, for example the Vercel production and preview origins you intend to allow. `BASE_URL` must be the public origin visitors will use for short links (usually the Render backend origin, unless you configure a custom domain).

### Frontend on Vercel

1. Import the repository into Vercel and set the project root to `frontend`.
2. In Vercel Project Settings → Environment Variables, set `LINKSNAP_API_ORIGIN` to the backend's HTTPS origin only (for example, `https://your-service.onrender.com`, with no `/api` path). The `frontend/vercel.mjs` configuration uses it to proxy `/api/*` through the Vercel site, keeping session cookies same-origin.
3. Leave `configuredApiBase` empty in `frontend/config.js` when using the Vercel proxy. If `LINKSNAP_API_ORIGIN` is not configured, the public page explains that the backend is not connected and does not claim to have created a link.
4. Add the exact deployed frontend origin to Render's `FRONTEND_URL`.
5. Confirm `BASE_URL` on Render is the public domain generated short links should use.
6. After configuring the backend origin, redeploy the Vercel project and test the public shortener, `/admin`, sign-in, redirect, click increments, and deletion. Unmatched paths use the custom `404.html`.

For direct browser-to-Render API access instead of the Vercel proxy, set `configuredApiBase` in `frontend/config.js` to the backend origin and allow the Vercel origin in `FRONTEND_URL`. Production cookies use `Secure` and `SameSite=None`; browser third-party-cookie restrictions may vary. CORS and origin checks must remain narrowly configured.

## Security notes

- Never commit `.env` files or put admin credentials in frontend code.
- `SESSION_SECRET` signs the opaque session-ID cookie; authentication state is stored server-side in MongoDB's `linksnap_sessions` collection. Login rotates the session ID and logout deletes the stored session. Use a long, random secret and rotate it if exposed.
- HTTPS is required in production for secure cookies.
- URL schemes are revalidated by the API; redirects use only stored HTTP(S) destinations.
- Public link creation only accepts validated HTTP(S) destinations and generated codes; link listing, analytics, custom aliases, and deletion stay behind admin authentication.
- The short-code unique index is enforced by MongoDB, and custom aliases are checked against reserved paths.
- API and sign-in attempts are rate-limited. The in-memory limiter uses request identity only for temporary throttling; visitor identity is not added to link analytics.
- Click tracking stores only the aggregate count and last-clicked timestamp. This MVP does not implement accounts, teams, or per-user link ownership.
- Configure a production-grade MongoDB backup policy and monitor your hosting provider's service logs.

## License

No license has been selected yet. Add one before redistributing the project.
