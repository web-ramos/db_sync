# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added

- [Docker] Add rsync and openssh-client for media sync over SSH
- [DB] SQLite storage via bun:sqlite (databases, scripts, phases, variables, runs)
- [DB] Zod v4 schema validation for all API inputs
- [DB] Migration service from config.json + .sh files to SQLite (POST /api/migrate)
- [API] CRUD for databases (GET/POST/PUT/DELETE /api/databases)
- [API] Scripts with phases and variables (GET/POST/PUT/DELETE /api/scripts/:id)
- [API] Phase management (CRUD + reorder under /api/scripts/:id/phases)
- [API] Script variables (GET/PUT /api/scripts/:id/variables)
- [API] Global variables (GET/PUT /api/global-variables)
- [API] Run history (GET /api/runs, GET /api/runs/:id)
- [API] Script status endpoint (GET /api/scripts/:id/status)
- [WS] Phase-by-phase execution with ?phases=1,3,5 filter
- [WS] phase_start / phase_end WebSocket messages
- [WS] Run and phase_run recording in SQLite
- [WS] Output buffering with ring buffer (1000 lines max)
- [WS] History replay on WebSocket reconnect
- [WS] 60-second process retention after exit for late reconnects
- [UI] Preact + @preact/signals modular frontend (replaces monolithic index.html)
- [UI] Bun.build() frontend bundler with watch mode
- [UI] 3-column editor with phase accordion + CodeMirror 6 per phase
- [UI] Variables sidebar (script-level + global)
- [UI] Phase checkboxes for selective execution in Scripts tab
- [UI] Runs tab with execution history
- [UI] Database credentials CRUD table with inline editing
- [UI] Dumps tab with download and delete
- [UI] Dark/light theme toggle with localStorage persistence
- [UI] Auto-reconnect with 5-second status polling
- [UI] Carriage return (\r) handling for pv progress display
- [UI] Running script detection on page load
- [Test] 120 tests total (schema, database, migration, websocket, routes)
- [Docker] Multi-stage build with frontend build step
- [Docker] SQLite volume for persistent data
- [Docker] docker-compose.dev.yml for hot-reload development

### Fixed

- [WS] Filter readonly bash variables (EUID, UID, PPID) from shared env between phases
- [WS] Env sharing between phases uses `export -p` to safely quote multiline values
- [WS] Local shell variables (DUMP_FILE) now exported before saving shared env
- [UI] Terminal reactivity via `useSignalEffect` + `useState` bridge for real-time output
- [UI] Dump selector dropdown aligned to right edge to prevent horizontal overflow

### Changed

- [WS] Process no longer killed on WebSocket close (allows tab switching)
- [API] Scripts identified by numeric id (auto-increment)
- [Config] Credentials stored in SQLite instead of config.json
- [UI] All dependencies via npm (no CDN): Bootstrap 5, CodeMirror 6, Lucide icons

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
