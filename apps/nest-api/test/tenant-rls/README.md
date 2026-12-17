# Tenant isolation rehearsal: attendance

**Not a migration or a production fix.** Run only on an empty disposable PostgreSQL
cluster with School OS migrations through 0043 applied. From this directory, using
a disposable cluster administrator able to create roles and switch roles:

```sh
psql -X --dbname="${DISPOSABLE_DATABASE_URL:?}" -f test.sql
```

Do not run policies.sql directly. The harness installs policies and fixtures in
one transaction, switches to a new unprivileged non-owner role and rolls back
all changes. ON_ERROR_STOP exits on failure; disconnect rolls back the transaction.
The role is deliberately created without login or credentials. The test requires
nine tables with active forced RLS, exercises scoped attendance reads and writes
for two synthetic schools and checks missing and reset context. This is not an
HTTP test or proof of coverage for every repository.

## Required before rollout

1. Split migration credentials from the API and worker credentials. Provision
   the dedicated runtime identity separately with login managed by the operator,
   no ownership, privileged memberships or bypass privileges. Verify effective
   grants including PUBLIC. Never use the migration pool as a runtime fallback.
2. Keep auth, session revocation and membership checks **before** selecting
   school context. Phone sign-in resolves guardians before a tenant is known.
   Tenant creation, invites, switching, global roles and nullable role scopes
   need separately reviewed minimal access, not a wildcard tenant. Outbox,
   delivery, notice and attendance rule workers need explicit per-school
   transactions after narrowly authorized job discovery.
3. Replace the shared DatabaseService.db access on scoped paths with a
   transaction on the dedicated pool. Only accept the tenant ID resolved by
   the server from an active membership. Use the opt-in `createAttendanceTenantRuntime` helper with a separate TLS URL. It is not wired into any endpoint or configuration by default. The helper implements this Drizzle pattern:

   ```ts
   return tenantDb.transaction(async (tx) => {
     await tx.execute(sql`select set_config('school_os.tenant_id', ${tenantId}, true)`);
     return work(tx);
   });
   ```

   Every query, including nested repository calls, must use that transaction.
   Never set a session-wide default. A custom setting is trusted application
   context, not proof of identity. Retain permission, campus, reference and
   explicit tenant checks. RLS does not validate foreign-key ownership.
4. Account for remaining tables (including audit and outbox writes) and test
   login, onboarding, switching, attendance, jobs, commit/rollback and pooled
   connection reuse under separate identities in CI. This grant set is not
   sufficient for a complete API request. Do not enable forced RLS on the
   current shared connection: legitimate calls would lose access or a
   privileged identity could bypass the policies.
5. Only after those gates pass, promote reviewed DDL into a coordinated
   migration. Rehearse recovery on a snapshot first; stop traffic on mismatch
   rather than falling back to privileged credentials.
