# Postmortem: Short title

- Incident date:
- Authors:
- Status: Draft | Reviewed
- Severity: SEV1 (full outage) | SEV2 (degraded or partial) | SEV3 (minor)

Blameless: describe systems and decisions, not people.

## Summary

Two or three sentences: what happened, for how long, who was affected.

## Impact

- Duration (start to end, UTC+7):
- User impact (error rate, latency, failed requests; numbers from k6 or Grafana):
- SLO error budget consumed:

## Timeline (UTC+7)

| Time | Event |
| --- | --- |
| 10:00 | Example: rollout of image `api:abc1234` started |
| 10:02 | Example: alert `ApiHighErrorRate` fired |

## Root cause

The technical mechanism that caused the impact, and why existing safeguards
(probes, PDB, alerts, review) did not stop it.

## Detection

How we found out. Could we have found out sooner?

## Resolution

What restored service, and how long each step took.

## What went well, what went badly, where we got lucky

## Action items

| Action | Type (prevent / detect / mitigate) | Owner | Issue |
| --- | --- | --- | --- |
