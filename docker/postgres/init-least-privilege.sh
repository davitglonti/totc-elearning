#!/bin/sh
set -eu

# Validate required environment variables (no fallback defaults allowed)
: "${POSTGRES_USER:?POSTGRES_USER must be set}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD must be set}"
: "${POSTGRES_DB:?POSTGRES_DB must be set}"
: "${POSTGRES_APP_USER:?POSTGRES_APP_USER must be set}"
: "${POSTGRES_APP_PASSWORD:?POSTGRES_APP_PASSWORD must be set}"

# Block default or weak credentials during container initialization
validate_secret() {
  var_name="$1"
  eval "var_val=\$$var_name"
  lower_val="$(printf '%s' "$var_val" | tr '[:upper:]' '[:lower:]')"
  case "$lower_val" in
    postgres|password|pass|admin|root|sa|123456|12345678|123456789|qwerty|elearning|totc|changeme|secret|default|test|dev)
      echo "FATAL SECURITY ERROR: $var_name cannot use a default or weak password." >&2
      exit 1
      ;;
  esac
  case "$lower_val" in
    *replace_in_prod*|*replace_with*|*your_strong*|*your_password*|*change_me*|*placeholder*|*example*)
      echo "FATAL SECURITY ERROR: $var_name contains an unreplaced placeholder value." >&2
      exit 1
      ;;
  esac
  if [ "${#var_val}" -lt 16 ]; then
    echo "FATAL SECURITY ERROR: $var_name must be at least 16 characters long." >&2
    exit 1
  fi
}

validate_secret POSTGRES_PASSWORD
validate_secret POSTGRES_APP_PASSWORD

if [ "$POSTGRES_APP_USER" = "$POSTGRES_USER" ] || [ "$POSTGRES_APP_USER" = "postgres" ] || [ "$POSTGRES_APP_USER" = "root" ] || [ "$POSTGRES_APP_USER" = "admin" ]; then
  echo "FATAL SECURITY ERROR: POSTGRES_APP_USER must be a dedicated non-privileged role, distinct from '$POSTGRES_USER' and default superuser names." >&2
  exit 1
fi

# Create least-privilege runtime application role with DML-only privileges (no SUPERUSER, CREATEDB, CREATEROLE, BYPASSRLS, or schema CREATE)
psql -v ON_ERROR_STOP=1 \
     --username "$POSTGRES_USER" \
     --dbname "$POSTGRES_DB" \
     -v app_user="$POSTGRES_APP_USER" \
     -v app_password="$POSTGRES_APP_PASSWORD" \
     -v db_name="$POSTGRES_DB" \
     -v admin_user="$POSTGRES_USER" <<'EOSQL'
SELECT format(
    'CREATE ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 50 PASSWORD %L',
    :'app_user',
    :'app_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user')\gexec

SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', :'db_name')\gexec
SELECT 'REVOKE ALL ON SCHEMA public FROM PUBLIC'\gexec
SELECT format('GRANT CONNECT, TEMP ON DATABASE %I TO %I', :'db_name', :'app_user')\gexec
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_user')\gexec
SELECT format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO %I', :'app_user')\gexec
SELECT format('GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO %I', :'app_user')\gexec
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', :'admin_user', :'app_user')\gexec
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO %I', :'admin_user', :'app_user')\gexec
EOSQL
