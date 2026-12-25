# Meridian Service Deployment Guide

## Runtime Ports and Health Checks
The Meridian API server listens on port `8443` behind TLS termination.
Liveness probe endpoint is `/internal/livez` (returns HTTP 200 within 500ms).
Readiness probe endpoint is `/internal/readyz` and verifies both PostgreSQL and Redis connectivity before admitting traffic.

## Required Environment Settings
Configure `MERIDIAN_REGION` (default `eu-central-1`), `MERIDIAN_POOL_MAX` (default `24`), and `MERIDIAN_RETENTION_DAYS` (default `45`).
Log output uses structured JSON at `INFO` level in production.

## Backup Schedule
Automated PostgreSQL snapshots execute daily at `02:30 UTC` and replicate cross-region to `eu-west-1`.
Point-in-time recovery retention is `14 days` for Starter clusters and `35 days` for Enterprise clusters.
Quarterly restore drills are owned by the Platform Reliability team on the first Tuesday of each quarter.

## Container Build
Production images use a two-stage Alpine base and run as non-root UID `10001`.
Graceful shutdown drains in-flight requests for `25 seconds` after receiving `SIGTERM`.
