# ADR-0001: The frontend calls the API on the same origin (`/api`)

- Status: Accepted
- Date: 2026-12-16
- Deciders: Dinh Chi Bao

## Context

The frontend read the API address from `VITE_API_URL` and fell back to
`http://localhost:5000`. Vite writes `VITE_*` values into the JavaScript bundle
at build time, so:

- every environment (local, staging, production) needed its own build, and the
  image tested in staging was not the image that went to production;
- an image built without the variable made users' browsers call
  `localhost:5000`, which fails everywhere except a developer laptop;
- `fetchAdminUsersExportText` kept its own copy of the base URL, which could
  drift from the shared API client.

## Options considered

1. Keep a build-time URL and build one image per environment. Simple, but
   breaks "build once, promote the same artifact" and needs CORS everywhere.
2. Inject the URL at container start (`/config.js` generated from env vars).
   One image, but more moving parts, and the API still lives on another origin.
3. Same origin: the browser calls relative `/api/...` paths, and a gateway in
   front of both services routes them.

## Decision

Option 3.

- `API_BASE_URL` in `src/web/shared/api/client.ts` defaults to `""` and is
  exported for reuse; `VITE_API_URL` remains an optional override.
- Routing `/api/*` to the API and everything else to the web container is the
  job of the gateway: nginx (`docker/gateway/nginx.conf`) in docker compose,
  a Gateway API `HTTPRoute` in Kubernetes, and Vite's dev proxy in
  `npm run dev`.

## Consequences

- One web image can be promoted from staging to production unchanged.
- No CORS preflight requests in deployed environments; CORS can then be
  restricted (backlog S0-9).
- A gateway is required in every environment, including local Docker runs.
- `VITE_GOOGLE_CLIENT_ID` is still a build-time value. Runtime configuration
  is tracked as backlog S0-11.
