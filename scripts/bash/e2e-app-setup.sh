#!/usr/bin/env bash
# Prepares a fresh database for the signed-in web e2e suite (apps/web/e2e-app):
# migrations, a demo school with ~900 students, the seed.* demo logins, and one
# parent with a known mobile number for phone sign-in.
# Usage: DATABASE_URL=postgresql://... scripts/bash/e2e-app-setup.sh
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to an empty Postgres database}"
# Seeds parse the API env; these are throwaway values for a local test database.
export JWT_SECRET="${JWT_SECRET:-e2e-only-jwt-secret-0123456789abcdef}"
export AUTH_TOKEN_SECRET="${AUTH_TOKEN_SECRET:-e2e-only-token-secret-0123456789abcdef}"
E2E_PARENT_PHONE="${E2E_PARENT_PHONE:-0300 0000123}"

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root/apps/nest-api"

bun run db:migrate
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c \
	"insert into tenants (name, slug) select 'Northwood School', 'northwood' where not exists (select 1 from tenants)"
bun run db:seed
tenant_id="$(psql "$DATABASE_URL" -tA -c "select id from tenants order by created_at limit 1")"
SEED_TENANT_ID="$tenant_id" bun run db:seed-demo-logins

# A guardian with no app account yet, so phone sign-in creates their parent account.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -v phone="$E2E_PARENT_PHONE" <<'SQL'
update guardians set phone = :'phone'
where id = (
	select g.id from guardians g
	join student_guardians sg on sg.guardian_id = g.id
	where g.membership_id is null and g.deleted_at is null
	order by g.created_at limit 1
);
SQL
echo "e2e database ready (tenant $tenant_id, parent phone $E2E_PARENT_PHONE)"
