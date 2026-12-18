#!/bin/sh
# Teste supabase/schema.sql dans un Postgres local (port 5433, socket /tmp).
set -e
cd "$(dirname "$0")/.."
P="psql -h /tmp -p 5433 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists essai" -c "create database essai"
$P -d essai -f tests/supabase-simule.sql 2>/dev/null
$P -d essai -f supabase/schema.sql 2>&1 | grep -v NOTICE || true
$P -d essai -f supabase/schema.sql 2>&1 | grep -v NOTICE || true   # relançable
$P -d essai -f tests/schema-scenario.sql | grep "RÉUSSI"
