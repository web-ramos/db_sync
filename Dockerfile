FROM oven/bun:alpine

# Install MySQL client and bash for script execution
RUN apk add --no-cache mysql-client bash pv

WORKDIR /app

# Copy package files
COPY package.json bun.lockb* ./
RUN bun install --frozen-lockfile || bun install

# Copy source
COPY src ./src
COPY tsconfig.json ./

# Environment
ENV PORT=3000
ENV SCRIPTS_DIR=/app/db-scripts
ENV CONFIG_FILE=/app/config.json

EXPOSE 3000

CMD ["bun", "run", "src/index.ts"]
