# Stage 1: Get MySQL client from official MySQL image
FROM mysql:8.4 AS mysql-source

# Stage 2: Build app
FROM oven/bun:debian

# Copy MySQL client binaries from official MySQL image
COPY --from=mysql-source /usr/bin/mysql /usr/bin/mysql
COPY --from=mysql-source /usr/bin/mysqldump /usr/bin/mysqldump

# Install runtime dependencies (including OpenSSL libs that MySQL needs)
RUN apt-get update && apt-get install -y --no-install-recommends \
    bash \
    pv \
    libncurses6 \
    openssl \
    libssl3 \
    rsync \
    openssh-client \
    && rm -rf /var/lib/apt/lists/* \
    && ldconfig

WORKDIR /app

# Copy package files
COPY package.json bun.lockb* ./
RUN bun install --frozen-lockfile || bun install

# Copy source and build config
COPY src ./src
COPY tsconfig.json build.ts ./

# Build frontend
RUN bun run build.ts

# Create data directory for SQLite
RUN mkdir -p /app/data

# Environment
ENV PORT=3000
ENV SCRIPTS_DIR=/app/db-scripts
ENV CONFIG_FILE=/app/config.json
ENV DB_FILE=/app/data/db-sync.sqlite

EXPOSE 3000

CMD ["bun", "run", "src/index.ts"]
