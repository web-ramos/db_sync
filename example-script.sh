#!/bin/bash
# =============================================================================
# Example: Production to Local Database Migration
# =============================================================================
# This script demonstrates a typical database sync workflow:
# 1. Dump production database
# 2. Backup existing local database
# 3. Recreate local database
# 4. Import production dump
# 5. Apply local modifications (e.g., change URLs)
#
# Environment variables (provided automatically from config.json):
#   S_XX_HOST     - Database hostname
#   S_XX_USER     - Database username
#   S_XX_PASSWORD - Database password
#   S_XX_DATABASE - Database name
#   S_XX_PORT     - Database port (optional)
# =============================================================================

# Exit immediately on any error
set -e

# Generate unique filename with timestamp
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DUMP_FILE="migration_${TIMESTAMP}.sql"

echo "=== Production to Local DB Migration ==="
echo "Start: $(date)"
echo "Dump file: $DUMP_FILE"
echo ""

# -----------------------------------------------------------------------------
# Step 1: Dump production database
# -----------------------------------------------------------------------------
# mysqldump options explained:
#   --add-drop-table    - Add DROP TABLE before CREATE (clean import)
#   --single-transaction - Consistent snapshot without locking (InnoDB)
#   --set-gtid-purged=OFF - Avoid GTID issues on different servers
#   --no-tablespaces    - Skip tablespace info (avoids permission issues)
#   --routines          - Include stored procedures and functions
#   --triggers          - Include triggers
#
# pv (pipe viewer) shows progress bar if available
# -----------------------------------------------------------------------------
echo "Step 1: Dumping production database..."

if command -v pv &> /dev/null; then
    mysqldump \
        --add-drop-table \
        --single-transaction \
        --set-gtid-purged=OFF \
        --no-tablespaces \
        --routines \
        --triggers \
        -h "$S_01_HOST" \
        -u "$S_01_USER" -p"$S_01_PASSWORD" \
        "$S_01_DATABASE" | pv > "$DUMP_FILE"
else
    echo "  (tip: 'pv' shows progress bar)"
    mysqldump \
        --add-drop-table \
        --single-transaction \
        --set-gtid-purged=OFF \
        --no-tablespaces \
        --routines \
        --triggers \
        -h "$S_01_HOST" \
        -u "$S_01_USER" -p"$S_01_PASSWORD" \
        "$S_01_DATABASE" > "$DUMP_FILE"
fi

echo "  Dump size: $(du -h "$DUMP_FILE" | cut -f1)"
echo ""

# -----------------------------------------------------------------------------
# Step 2: Backup existing local database (safety measure)
# -----------------------------------------------------------------------------
# Before overwriting, save the current local database state
# This allows recovery if something goes wrong
# -----------------------------------------------------------------------------
PREV_DUMP="${S_02_DATABASE}_prev.sql"
echo "Step 2: Backing up previous local database..."

# Check if local database exists
DB_EXISTS=$(mysql -h "$S_02_HOST" -u "$S_02_USER" -p"$S_02_PASSWORD" -N \
    -e "SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME='$S_02_DATABASE'" 2>/dev/null)

if [ -n "$DB_EXISTS" ]; then
    echo "  Saving to $PREV_DUMP..."
    mysqldump \
        --add-drop-table \
        --single-transaction \
        --set-gtid-purged=OFF \
        --no-tablespaces \
        -h "$S_02_HOST" \
        -u "$S_02_USER" -p"$S_02_PASSWORD" \
        "$S_02_DATABASE" > "$PREV_DUMP"
    echo "  Backup size: $(du -h "$PREV_DUMP" | cut -f1)"
else
    echo "  No existing database to backup"
fi
echo ""

# -----------------------------------------------------------------------------
# Step 3: Recreate local database
# -----------------------------------------------------------------------------
# Drop and recreate for a clean slate
# Using utf8mb4 for full Unicode support (including emojis)
# -----------------------------------------------------------------------------
echo "Step 3: Recreating database..."
mysql \
    -h "$S_02_HOST" \
    -u "$S_02_USER" -p"$S_02_PASSWORD" \
    -e "DROP DATABASE IF EXISTS \`$S_02_DATABASE\`; CREATE DATABASE \`$S_02_DATABASE\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
echo "  Database '$S_02_DATABASE' recreated"
echo ""

# -----------------------------------------------------------------------------
# Step 4: Import dump to local database
# -----------------------------------------------------------------------------
echo "Step 4: Importing to local database..."

if command -v pv &> /dev/null; then
    pv "$DUMP_FILE" | mysql \
        -h "$S_02_HOST" \
        -u "$S_02_USER" -p"$S_02_PASSWORD" \
        "$S_02_DATABASE"
else
    mysql \
        -h "$S_02_HOST" \
        -u "$S_02_USER" -p"$S_02_PASSWORD" \
        "$S_02_DATABASE" < "$DUMP_FILE"
fi
echo ""

# -----------------------------------------------------------------------------
# Step 5: Apply local modifications
# -----------------------------------------------------------------------------
# After import, adjust data for local environment:
# - Change production URLs to local URLs
# - Disable external integrations
# - Set debug/test mode flags
# - Remove sensitive data (optional)
#
# Example for Magento: update base URLs
# -----------------------------------------------------------------------------
echo "Step 5: Applying local modifications..."
mysql \
    -h "$S_02_HOST" \
    -u "$S_02_USER" -p"$S_02_PASSWORD" \
    -e "UPDATE core_config_data SET value = REPLACE(value, '://example.com', '://example.loc') WHERE value LIKE '%://example.com%';" \
    "$S_02_DATABASE"

# Add more modifications as needed:
# mysql ... -e "UPDATE users SET email = CONCAT('test_', email) WHERE email NOT LIKE '%@yourcompany.com';"
# mysql ... -e "UPDATE config SET value = '0' WHERE path = 'external_api/enabled';"

echo ""
echo "=== Complete: $(date) ==="
echo "Dump saved as: $DUMP_FILE"
echo ""
echo "Next steps:"
echo "  - Clear application cache"
echo "  - Reindex if needed"
echo "  - Test the local environment"
