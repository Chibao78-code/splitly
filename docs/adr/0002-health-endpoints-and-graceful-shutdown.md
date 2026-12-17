# ADR-0002: Health endpoints and graceful shutdown for the API

- Status: Accepted
- Date: 2026-12-16
- Deciders: Dinh Chi Bao

## Context

Findings in `be/src/server.ts` before this change:

- The server started listening, tried MongoDB once, and never retried. A
  container that starts before its database then answers every request with
  "MongoDB has not been connected yet" until someone calls `/api/test`.
- On SIGTERM it closed MongoDB and called `process.exit(0)` immediately,
  cutting in-flight requests. Rolling updates, scale-down and node drains all
  send SIGTERM as part of normal operation.
- If the port was already in use, Express 5 passed the error to the listen
  callback, which ignored it and logged "listening" anyway.
- `/health` pings MongoDB. As a Kubernetes probe it would turn a database
  blip into a full outage: every replica fails at the same moment (liveness
  restarts all of them, readiness removes all endpoints).
- Node's default keep-alive timeout is 5s, shorter than common proxy idle
  timeouts (AWS ALB: 60s). A proxy can then reuse a socket the server is
  closing, and the client gets a 502.

## Decision

| Endpoint | Meaning | Used by |
| --- | --- | --- |
| `GET /livez` | The event loop answers. No dependency checks. | Liveness probe |
| `GET /readyz` | 200 only after the first MongoDB connection and before shutdown starts; 503 otherwise | Readiness probe, compose healthcheck |
| `GET /health` | Deep check including a MongoDB ping | Humans and uptime monitoring, not probes |

Startup: listen at once, connect to MongoDB with exponential backoff (1s
doubling to a 15s cap). If the port cannot be bound, exit with code 1.

Shutdown on SIGTERM or SIGINT:

1. `/readyz` returns 503, and responses carry `Connection: close`
   (`be/src/middleware/connection-draining.ts`).
2. Optional pause of `SHUTDOWN_DELAY_MS` (default 0; on Kubernetes a
   `preStop` sleep does this job before SIGTERM arrives).
3. Stop accepting connections, close idle keep-alive sockets, wait for
   in-flight requests (`be/src/modules/system/graceful-shutdown.ts`).
4. After `SHUTDOWN_TIMEOUT_MS` (default 25s) destroy the remaining sockets,
   close MongoDB, exit 0. A second signal exits immediately with code 1.

`HTTP_KEEP_ALIVE_TIMEOUT_MS` defaults to 65s, above the 60s ALB idle timeout.

## Consequences

- Kubernetes manifests must set `terminationGracePeriodSeconds` to at least
  preStop sleep + `SHUTDOWN_TIMEOUT_MS` + a margin, e.g. 10 + 25 + 10 = 45s.
- Requests longer than `SHUTDOWN_TIMEOUT_MS` are still cut; long-running work
  belongs in a background worker.
- During a MongoDB outage, pods stay Ready and database routes fail fast.
  Mapping those failures to 503 instead of 500 is backlog S0-8.
- Verified locally with a test harness: an in-flight request finished with 200
  and `Connection: close`, new connections were refused after close, and a
  request longer than the timeout was cut. End-to-end checks under load are
  part of the Sprint 2 failure scenarios.
