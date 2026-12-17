# Splitly on Kubernetes (`deploy/`)

Kubernetes platform and deployment for Splitly, in the same repository as the
app: a local kind cluster that runs the app the way production should, with
measurements to prove it.

- Plan, definition of done and decisions: [../docs/k8s-plan.md](../docs/k8s-plan.md)
- Backlog with acceptance criteria: [../docs/backlog.md](../docs/backlog.md)

## Prerequisites (Windows)

| Tool | How to get it |
| --- | --- |
| Docker Desktop with the WSL 2 backend (about 8 GB of memory for WSL) | docker.com |
| kubectl | ships with Docker Desktop |
| kind 0.33 | `winget install -e --id Kubernetes.kind` |
| Helm 4 | `winget install -e --id Helm.Helm` |

Windows blocks PowerShell scripts by default, so the commands below pass
`-ExecutionPolicy Bypass` for that one run.

## Quick start

Run the commands from the `deploy` folder. The images are built from the
repository root, one level up.

```powershell
cd deploy
# Cluster, add-ons and app. About 5-10 minutes the first time.
powershell -ExecutionPolicy Bypass -File .\scripts\up.ps1
# End-to-end check: redirect, web, API, signup, login, group, expense.
powershell -ExecutionPolicy Bypass -File .\scripts\smoke-test.ps1
```

Then open <https://splitly.localhost>. Browsers warn about the certificate
until you trust the local CA once (Windows asks for confirmation):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\export-ca.ps1
Import-Certificate -FilePath .\splitly-local-ca.crt -CertStoreLocation Cert:\CurrentUser\Root
```

Deploy a new app version: commit the app change, run
`scripts\build-images.ps1`, then `kubectl apply -k apps/splitly/overlays/local`,
and commit the changed image tag. The tag is the last commit that changed files
outside `deploy/`, so commits that only touch `deploy/` keep the same tag.

Tear down with `scripts\down.ps1`. It deletes the cluster and the MongoDB data.

## Layout

```text
cluster/kind-config.yaml       1 control plane + 3 workers (zone-a/b/c), localhost:80/443 mapping
platform/versions.ps1          pinned Helm chart versions
platform/metrics-server/       metrics for kubectl top and the HPA
platform/scheduling/           PriorityClasses, applied before the edge and the apps
platform/edge/                 EnvoyProxy, GatewayClass, Gateway, HTTP->HTTPS redirect, local CA, certificate
apps/splitly/base/             namespace guardrails, network policies, mongo, api, web, HPA and PDBs, routes
apps/splitly/overlays/local/   image tags, config.env, secrets.env (gitignored)
scripts/                       up, down, build-images, smoke-test, export-ca, scenario, check-network-policies
loadtest/                      k6 load test and runner; results in loadtest/results/
../docs/k8s-plan.md            goal, definition of done, decisions, sprints
```

## Pinned versions

| Component | Version |
| --- | --- |
| Kubernetes (kind node image) | v1.37.0 |
| kind | v0.33.0 |
| Envoy Gateway | v1.10.1 |
| cert-manager | v1.21.3 |
| metrics-server | v0.9.1 |
| MongoDB | 7.0.50 |

## Troubleshooting

- Start with `kubectl get pods -A`, then `kubectl -n splitly describe pod <name>`;
  the events at the bottom usually explain the problem.
- `up.ps1` cannot bind port 80 or 443: stop the program that listens on it.
