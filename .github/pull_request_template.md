## What

<!-- One or two sentences. -->

## Why

<!-- The problem this solves. Link the issue: Closes #123 -->

## How it was tested

- [ ] `npm test` and `npm run build` (frontend)
- [ ] `npm --prefix be run build` (backend)
- [ ] `docker compose up --build` still works (if Dockerfiles, compose or env vars changed)
- [ ] Evidence for behavior changes is attached (logs, screenshots, k6 summary)

## Risk and rollback

<!-- What could break? How do we roll back (git revert, previous image tag)? -->

## Checklist

- [ ] No secrets or real `.env` values committed
- [ ] Docs or ADR updated when behavior or architecture changed
