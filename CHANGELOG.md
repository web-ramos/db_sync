# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added

- [API] Script status endpoint (GET /api/scripts/:name/status)
- [WS] Output buffering with ring buffer (1000 lines max)
- [WS] History replay on WebSocket reconnect
- [WS] 60-second process retention after exit for late reconnects
- [UI] Auto-reconnect with 5-second status polling
- [UI] Carriage return (\r) handling for pv progress display
- [UI] Running script detection on page load
- [Test] Tests for output buffering and status endpoint (64 total)
- [Docker] Multi-stage build for smaller image

### Changed

- [WS] Process no longer killed on WebSocket close (allows tab switching)

## [0.1.0] - 2026-02-04

### Added

- [API] REST API for config, scripts, and dumps management
- [API] WebSocket endpoint for real-time script execution
- [API] Script syntax validation (bash -n)
- [Config] JSON-based database credentials configuration
- [Config] Biome linter/formatter setup
- [Docker] Dockerfile with Bun, MySQL client, bash, pv
- [Docker] docker-compose.yml.example template
- [Docs] README with setup instructions and API reference
- [Docs] Example migration script with annotations
- [Test] Unit tests for all API routes (58 tests)
- [Test] Service tests for config and process management
