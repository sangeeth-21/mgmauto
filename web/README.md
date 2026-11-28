# web — MGM Auto frontend

React 19, TypeScript and Vite, with a red and white theme. It has login, registration and a protected dashboard, all wired to the Cloudflare Worker in `../backend`.

## Run locally

You need two terminals:

```bash
# 1. backend (http://127.0.0.1:8787)
cd backend
npm install
cp .dev.vars.example .dev.vars        # first time only; set JWT_SECRET
npm run db:migrate:local              # first time only
npm run dev

# 2. web (http://localhost:5173)
cd web
npm install
npm run dev
```

The Vite dev server proxies `/api` to the backend. Set `API_TARGET` to point it somewhere else. Because the proxy makes every request same-origin, the backend's `HttpOnly; SameSite=Strict` refresh cookie works with no CORS setup.

## How auth works

- **Sign-in:** login and register send `client: "web"`. The backend then sets the refresh token as an HttpOnly cookie, so JavaScript can't read it.
- **Access token:** kept in memory only, never in localStorage. On a 401, `src/api/client.ts` refreshes once and retries. Parallel requests share that single refresh.
- **Page reload:** `AuthProvider` calls `/auth/refresh` on startup to restore the session from the cookie.
- **Logout:** revokes both tokens on the server.

## Structure

```
src/
  api/client.ts          API client (token handling, refresh, typed errors)
  auth/AuthContext.tsx   session state: login / register / logout / restore
  components/            AuthLayout (red brand panel + white form), form controls
  pages/                 LoginPage, RegisterPage, DashboardPage
  App.tsx                routes + RequireAuth / GuestOnly guards
  styles.css             theme tokens (--red-600 is the brand red)
```

## Scripts

`npm run dev` · `npm run build` (type-checks, then builds) · `npm run typecheck` · `npm run preview`
