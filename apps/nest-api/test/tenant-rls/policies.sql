-- Staging only. Included inside the rehearsal transaction, never by Drizzle.
-- A pre-existing role is an error: never silently inherit its grants or memberships.
CREATE ROLE school_os_tenant_runtime
    NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT;
GRANT USAGE ON SCHEMA public TO school_os_tenant_runtime;

DO $policies$
DECLARE
    relation_name text;
    predicate constant text :=
        $expr$tenant_id = nullif(current_setting('school_os.tenant_id', true), '')::uuid$expr$;
BEGIN
    -- No automatic grants on future tables, identity tables or worker queues.
    FOREACH relation_name IN ARRAY ARRAY[
        'campuses', 'academic_years', 'classes', 'sections', 'students', 'enrollments',
        'attendance_sessions', 'attendance_marks', 'attendance_events'
    ] LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', relation_name);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', relation_name);
        -- Keep the tenant boundary even if another permissive policy is added.
        EXECUTE format(
            'CREATE POLICY tenant_boundary ON public.%I AS RESTRICTIVE FOR ALL
             TO school_os_tenant_runtime USING (%s) WITH CHECK (%s)',
            relation_name, predicate, predicate
        );
        EXECUTE format(
            'CREATE POLICY tenant_access ON public.%I AS PERMISSIVE FOR ALL
             TO school_os_tenant_runtime USING (%s) WITH CHECK (%s)',
            relation_name, predicate, predicate
        );
        EXECUTE format('GRANT SELECT ON public.%I TO school_os_tenant_runtime', relation_name);
    END LOOP;
END
$policies$;

GRANT INSERT, UPDATE ON public.attendance_sessions, public.attendance_marks
    TO school_os_tenant_runtime;
GRANT INSERT ON public.attendance_events TO school_os_tenant_runtime;
