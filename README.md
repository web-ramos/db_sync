# DB Sync UI

Web interface for managing and executing database synchronization scripts.

## Features

- Execute shell scripts with real-time output via WebSocket
- Manage database credentials (grouped by PROD/LOCAL)
- Script editor with syntax highlighting (CodeMirror)
- SQL dump file management (list, download, delete)
- Dark/Light theme support

## Tech Stack

- **Runtime:** Bun
- **Framework:** Hono
- **UI:** Bootstrap 5.3, Lucide Icons, CodeMirror
- **Container:** Docker (oven/bun:alpine + mysql-client)

## Quick Start

### 1. Setup

```bash
# Copy example files
cp docker-compose.yml.example docker-compose.yml

# Create data directories
mkdir -p data/db-scripts

# Create config.json with your database credentials
cat > data/config.json << 'EOF'
{
  "scripts": {},
  "databases": {
    "S_01": {
      "name": "Production DB",
      "type": "PROD",
      "status": "ACTIVE",
      "host": "prod-db.example.com",
      "port": 3306,
      "user": "admin",
      "password": "secret",
      "database": "mydb"
    },
    "S_02": {
      "name": "Local DB",
      "type": "LOCAL",
      "status": "ACTIVE",
      "host": "localhost",
      "port": 3306,
      "user": "root",
      "password": "root",
      "database": "mydb_local"
    }
  }
}
EOF
```

### 2. Edit docker-compose.yml

Update volume paths to point to your data directory:

```yaml
volumes:
  - "./data/db-scripts:/app/db-scripts"
  - "./data/config.json:/app/config.json"
```

### 3. Build & Run

```bash
# Build the image
docker compose build

# Start the container
docker compose up -d

# Check logs
docker compose logs -f
```

### 4. Access

Open http://localhost:8765

## Docker

### What's in the Image

The Dockerfile builds an image based on `oven/bun:alpine` with:
- Bun runtime
- MySQL client (`mysql`, `mysqldump`)
- Bash for script execution
- `pv` for progress display in scripts

### Build Manually

```bash
docker build -t db-sync-ui .
```

### Run Without Compose

```bash
docker run -d \
  --name db_sync_ui \
  -p 8765:3000 \
  -v $(pwd)/data/db-scripts:/app/db-scripts \
  -v $(pwd)/data/config.json:/app/config.json \
  db-sync-ui
```

### Network Access

If your scripts need to access databases in other Docker containers, add the container to the same network:

```yaml
networks:
  - your_network
```

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port inside container |
| `SCRIPTS_DIR` | `/app/db-scripts` | Path to shell scripts |
| `CONFIG_FILE` | `/app/config.json` | Path to config file |

### Database Config Structure

```json
{
  "scripts": {
    "script-name.sh": {
      "name": "Display Name",
      "description": "What this script does",
      "source": "S_01",
      "target": "S_02",
      "dangerous": true
    }
  },
  "databases": {
    "S_XX": {
      "name": "Display Name",
      "type": "PROD|LOCAL",
      "status": "ACTIVE|DEACTIVATED",
      "host": "hostname",
      "port": 3306,
      "user": "username",
      "password": "password",
      "database": "dbname",
      "databases": "db1,db2,db3"
    }
  }
}
```

### Script Environment Variables

Scripts receive database credentials as environment variables based on the config prefix:

- `S_XX_HOST` - Database host
- `S_XX_PORT` - Database port
- `S_XX_USER` - Database user
- `S_XX_PASSWORD` - Database password
- `S_XX_DATABASE` - Single database name
- `S_XX_DATABASES` - Comma-separated list of databases

Example script usage:
```bash
#!/bin/bash
mysqldump -h "$S_01_HOST" -u "$S_01_USER" -p"$S_01_PASSWORD" "$S_01_DATABASE" > dump.sql
mysql -h "$S_02_HOST" -u "$S_02_USER" -p"$S_02_PASSWORD" "$S_02_DATABASE" < dump.sql
```

See [example-script.sh](example-script.sh) for a complete annotated example with:
- Production database dump with progress display
- Local database backup before overwrite
- Database recreation with proper charset
- Import with progress
- Post-import modifications (URL replacements, etc.)

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/config` | Get full config |
| PUT | `/api/config` | Save config |
| GET | `/api/scripts` | List scripts |
| GET | `/api/scripts/:name` | Get script content |
| PUT | `/api/scripts/:name` | Save script |
| POST | `/api/scripts` | Create script |
| DELETE | `/api/scripts/:name` | Delete script |
| PUT | `/api/scripts/:name/meta` | Save script metadata |
| POST | `/api/scripts/:name/check` | Check bash syntax |
| POST | `/api/scripts/:name/stop` | Stop running script |
| GET | `/api/dumps` | List SQL dumps |
| DELETE | `/api/dumps/:name` | Delete dump |
| GET | `/api/dumps/:name/download` | Download dump |
| WS | `/ws/run/:name` | Execute script (WebSocket) |

## Development

### Local Development (without Docker)

```bash
# Install Bun if not installed
curl -fsSL https://bun.sh/install | bash

# Install dependencies
bun install

# Run dev server
bun run src/index.ts
```

### Project Structure

```
sa_db_sync/
├── src/
│   ├── index.ts              # Entry point, Bun.serve
│   ├── app.ts                # Hono app with routes
│   ├── config.ts             # Environment config
│   ├── types.ts              # TypeScript interfaces
│   ├── websocket.ts          # WebSocket handlers
│   ├── routes/
│   │   ├── config.ts         # /api/config
│   │   ├── scripts.ts        # /api/scripts/*
│   │   └── dumps.ts          # /api/dumps/*
│   ├── services/
│   │   ├── config.ts         # Config load/save
│   │   └── process.ts        # Process management
│   └── views/
│       └── index.html        # SPA UI
├── Dockerfile
├── docker-compose.yml.example
├── biome.json                # Linter/formatter config
├── package.json
├── tsconfig.json
└── data/                     # Your data (gitignored)
    ├── config.json
    └── db-scripts/
```

### Scripts

```bash
bun run dev        # Dev server with watch
bun run start      # Production server
bun run typecheck  # TypeScript check
bun run lint       # Biome lint
bun run lint:fix   # Auto-fix lint issues
bun run test       # Run tests
bun run qa         # Full QA (types + lint + tests)
```

## Author

**Ramos** - [webmaster.ramos@gmail.com](mailto:webmaster.ramos@gmail.com)

## License

MIT
