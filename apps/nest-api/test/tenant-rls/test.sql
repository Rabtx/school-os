\set ON_ERROR_STOP on
-- Only run in an empty disposable database after migrating through 0043.
BEGIN;
SET LOCAL lock_timeout = '2s';
INSERT INTO public.tenants (id, name, slug) VALUES
    ('00000000-0000-4000-8000-000000000001', 'Fixture A', 'rls-fixture-a'),
    ('00000000-0000-4000-8000-000000000002', 'Fixture B', 'rls-fixture-b');
INSERT INTO public.campuses (id, tenant_id, name, code)
SELECT id, id, name, slug FROM public.tenants WHERE slug IN ('rls-fixture-a', 'rls-fixture-b');

\ir policies.sql

CREATE ROLE school_os_fixture_login LOGIN NOSUPERUSER NOBYPASSRLS;
GRANT school_os_tenant_runtime TO school_os_fixture_login;
SET LOCAL SESSION AUTHORIZATION school_os_fixture_login;
SET LOCAL ROLE school_os_tenant_runtime;
DO $checks$
DECLARE
    school uuid;
    affected integer;
BEGIN
    IF current_user <> 'school_os_tenant_runtime'
        OR EXISTS (SELECT FROM pg_roles WHERE rolname = current_user AND (rolsuper OR rolbypassrls))
        OR (SELECT count(*) FROM pg_class
            WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
                AND has_table_privilege(oid, 'SELECT') AND relowner <> current_user::regrole
                AND relrowsecurity AND relforcerowsecurity AND row_security_active(oid)) <> 9
        OR EXISTS (SELECT FROM pg_class
            WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
                AND has_table_privilege(oid, 'SELECT') AND NOT row_security_active(oid))
    THEN
        RAISE EXCEPTION 'Unexpected runtime role or policy coverage';
    END IF;
    IF EXISTS (SELECT FROM public.campuses) THEN
        RAISE EXCEPTION 'Expected no rows without tenant context';
    END IF;

    FOREACH school IN ARRAY ARRAY[
        '00000000-0000-4000-8000-000000000001'::uuid,
        '00000000-0000-4000-8000-000000000002'::uuid
    ] LOOP
        PERFORM set_config('school_os.tenant_id', school::text, true);
        INSERT INTO public.attendance_sessions (tenant_id, campus_id, session_date, session_type)
        SELECT tenant_id, id, DATE '2026-01-01', 'gate' FROM public.campuses;
        GET DIAGNOSTICS affected = ROW_COUNT;
        IF affected <> 1 OR (SELECT count(*) FROM public.attendance_sessions) <> 1
            OR NOT EXISTS (SELECT FROM public.attendance_sessions WHERE tenant_id = school)
        THEN
            RAISE EXCEPTION 'Expected exactly the current school session';
        END IF;
        UPDATE public.attendance_sessions SET session_date = DATE '2026-01-02';
        GET DIAGNOSTICS affected = ROW_COUNT;
        IF affected <> 1 THEN
            RAISE EXCEPTION 'Expected one scoped update';
        END IF;
    END LOOP;
    PERFORM set_config('school_os.tenant_id', '', true);
    IF EXISTS (SELECT FROM public.attendance_sessions) THEN
        RAISE EXCEPTION 'Expected no rows after context reset';
    END IF;
END
$checks$;
ROLLBACK;
