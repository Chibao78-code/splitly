# Backlog: Splitly on Kubernetes

How we work:

- Create one GitHub issue per item (use the Task template), milestone = sprint,
  labels such as `app`, `platform`, `security`, `observability`, `good first issue`.
- One branch and one pull request per issue. PRs use the template and close the
  issue (`Closes #N`).
- Definition of Done: acceptance criteria met and shown with evidence (command
  output, screenshot, k6 summary), CI green (from Sprint 3), docs or ADR updated,
  PR reviewed (when working alone: re-read the diff the next day before merging).

## Sprint 0: make the app container-ready

| ID | Item | Status |
| --- | --- | --- |
| S0-0 | Fix the 4 failing tests in `SettlementPage.test.tsx` (already failing on `main` at 49d0d90) | Done (d620425) |
| S0-1 | API image: multi-stage build, non-root, exec-form CMD (`be/Dockerfile`) | Done |
| S0-2 | Web image: Vite build on nginx-unprivileged, SPA fallback, cache headers (`Dockerfile`) | Done |
| S0-3 | Same-origin API calls, no build-time API URL ([ADR-0001](adr/0001-same-origin-api.md)) | Done |
| S0-4 | `/livez`, `/readyz`, MongoDB retry, graceful shutdown, keep-alive timeout ([ADR-0002](adr/0002-health-endpoints-and-graceful-shutdown.md)) | Done |
| S0-5 | docker compose stack: mongo + api + web + gateway on `:8080` | Done |
| S0-6 | Structured JSON logs | To do |
| S0-7 | S3 client uses the AWS default credential chain | To do (good first issue) |
| S0-8 | 503 for database outages, no internal error messages in responses | To do |
| S0-9 | Restrict CORS | To do |
| S0-10 | Remove the unused `mongodb` dependency from the frontend | To do (good first issue) |
| S0-11 | Runtime configuration for the web image | Optional |

**S0-0 Fix failing SettlementPage tests.** Four tests cannot find elements
("Team lunch", "markAsPaid", "Next page", "View dispute"), most likely because
the page changed and the tests did not. CI cannot be made a required check
until `npm test` is green.

**S0-6 Structured JSON logs (pino + pino-http).** Today the API logs plain
`console.log` lines without request IDs.
- [ ] One JSON line per request: method, route, status, `duration_ms`, `request_id`.
- [ ] Errors are logged with stack trace and `request_id`; `LOG_LEVEL` env var.
- [ ] The `authorization` header, passwords and tokens are redacted.

**S0-7 S3 client uses the AWS default credential chain.** `getRequiredS3Config`
throws when `AWS_ACCESS_KEY_ID` is missing, so the API only works with
long-lived IAM user keys. EKS Pod Identity hands out temporary credentials
through the SDK default chain, which this check blocks.
- [ ] Static keys are used only when both key variables are set (local dev).
- [ ] Otherwise `new S3Client({ region })` without `credentials`.
- [ ] README explains both modes.

**S0-8 Error responses.** `errorHandler` returns 500 with `error.message` for
every error, which leaks internals and makes a database outage look like a bug.
- [ ] `MongoServerSelectionError` / `MongoNetworkError` -> 503 with a generic message.
- [ ] Other unexpected errors -> 500 with a generic message in production; details only in logs.

**S0-9 Restrict CORS.** `cors()` currently allows every origin.
- [ ] Allowed origins come from `CORS_ORIGINS` (default: `FRONTEND_URL`).
- [ ] Same-origin deployments keep working.

**S0-10 Remove unused frontend dependency.** `mongodb` is listed in the root
`package.json` but never imported by the frontend.
- [ ] Removed; `npm ci && npm test && npm run build` pass.

**S0-11 Runtime configuration (optional).** `VITE_GOOGLE_CLIENT_ID` is still
baked in at build time.
- [ ] The container writes `/config.js` from env vars at start and the app reads it.
- [ ] The same image works with two different client IDs.

## Sprint 1: Kubernetes on kind

Platform code lives in `deploy/`: cluster config, add-ons, Kustomize
manifests. It was a separate `splitly-platform` repo until 2026-12-17.

- **S1-1 Workstation setup.** WSL2, Docker Desktop, kubectl, kind, Helm, k6.
  Done when `docker compose up --build` in this repo serves `http://localhost:8080`.
- **S1-2 kind cluster.** 1 control plane + 3 workers labelled
  `topology.kubernetes.io/zone=zone-a|b|c`. Done when 4 nodes are Ready.
- **S1-3 Cluster add-ons, pinned versions.** metrics-server, Envoy Gateway
  (its Service on fixed NodePorts 30080/30443, which kind maps to
  `localhost:80/443`), cert-manager with a self-signed CA. Done when
  `kubectl top nodes` works and a Gateway gets an address.
- **S1-4 Namespace guardrails.** Pod Security `restricted` (warn/audit first,
  then enforce), LimitRange, ResourceQuota.
- **S1-5 Workloads.** Kustomize base + `local` overlay: api and web
  Deployments/Services, ConfigMap and Secret generators (secrets from a
  gitignored file), MongoDB StatefulSet + PVC.
- **S1-6 Probes and resources.** readinessProbe on `/readyz`, livenessProbe on
  `/livez` (no startupProbe needed: `/livez` answers as soon as the server
  listens, and a missing database keeps the pod unready instead of restarting
  it), web probes on `/healthz`, `preStop` sleep 10s,
  `terminationGracePeriodSeconds: 45`, requests/limits based on measurements.
- **S1-7 Gateway and TLS.** `https://splitly.localhost`: `/api` -> api, `/` -> web,
  HTTP -> HTTPS redirect. Done when login and group creation work through it.

## Sprint 2: scaling and failure scenarios

- **S2-1 HPA** for api: CPU 70%, min 3, max 10, scale-down stabilization;
  `replicas` removed from the Deployment.
- **S2-2 Availability.** PDB (`maxUnavailable: 1`), topology spread across
  zones and nodes, PriorityClass.
- **S2-3 Database capacity.** Configurable MongoDB `maxPoolSize`;
  max replicas x pool size stays under the MongoDB connection budget.
- **S2-4 Load tests.** k6 scripts for baseline, ramp and soak; results committed.
- **S2-5 Scenario matrix.** Deploy under load, bad release, pod kill, node
  drain, node loss, zone loss, OOM, database down, config change. Each run has
  evidence and a postmortem ([template](postmortems/template.md)).

## Sprint 3: CI/CD and GitOps

- **S3-1 CI** (GitHub Actions): install, test, build, Docker build. Actions
  pinned by full commit SHA, least-privilege `permissions:`.
- **S3-2 Supply chain.** Image scan and SBOM; fail on critical CVEs that have a
  fix; push to GHCR or ECR tagged with the git SHA; base images pinned by digest
  and updated by Renovate.
- **S3-3 Branch protection** on `main`: PR and green CI required (needs S0-0).
- **S3-4 Argo CD** with staging and production; production changes go through
  a PR; measure rollback time with `git revert`.

## Sprint 4: observability

- **S4-1 Metrics.** kube-prometheus-stack; the API exposes RED metrics with
  prom-client (label by route template, not raw path).
- **S4-2 Alerts.** Grafana dashboard; SLO alerts (99.5% availability, p95 < 300 ms)
  sent to Discord or Telegram.
- **S4-3 Logs and events.** Loki + Grafana Alloy; Kubernetes events exported.

## Sprint 5: AWS (credits: USD 200)

Rough cost in ap-southeast-1 for 1 EKS cluster + 2 t3.medium nodes + 1 NAT
gateway + 1 load balancer: about USD 0.30 per hour, roughly USD 7 per day. Left
running, the credits last less than a month; in 3-4 hour sessions the whole
sprint should stay under USD 30. Check exact prices in the AWS Pricing Calculator.

- **S5-1 Account guardrails (do first, all free).** MFA on the root user; daily
  work as an IAM user or role with MFA, never root; AWS Budgets with credits
  excluded from the cost (otherwise the budget stays at 0 while credits drain);
  Cost Anomaly Detection. On a Free plan account, do not create or join AWS
  Organizations: that upgrades the account to the Paid plan.
- **S5-2 Terraform.** VPC (2 AZs, a single NAT gateway to save cost), EKS,
  managed node group (2 x t3.medium, Spot allowed), ECR, remote state.
- **S5-3 Database.** MongoDB Atlas free tier, allowlisting the NAT gateway IP.
- **S5-4 Identity and secrets.** EKS Pod Identity for S3 (needs S0-7), External
  Secrets Operator + AWS Secrets Manager, GitHub Actions OIDC (no AWS keys in GitHub).
- **S5-5 Edge.** Gateway controller behind an AWS load balancer; ExternalDNS
  and cert-manager with Cloudflare DNS.
- **S5-6 Teardown runbook.** Delete Gateways, LoadBalancer Services and PVCs
  before `terraform destroy`, then check for leftover load balancers, EBS
  volumes and Elastic IPs. Resources created by controllers are not in the
  Terraform state and keep billing.
