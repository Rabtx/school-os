import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import type { Database } from './database.service';
import * as schema from './schema';

type TenantTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];

const tenantUuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Separate, explicitly provisioned pool for attendance RLS. Never pass DATABASE_URL
 * here. Only use a tenant ID already authorized by the server.
 */
export function createAttendanceTenantRuntime(databaseUrl: string) {
	if (!databaseUrl.trim()) throw new Error('A separate tenant database URL is required');

	const client = postgres(databaseUrl, { max: 4, prepare: false, ssl: 'require' });
	const database = drizzle(client, { schema });

	return {
		close: () => client.end({ timeout: 5 }),
		run<T>(tenantId: string, work: (tx: TenantTransaction) => Promise<T>): Promise<T> {
			if (!tenantUuid.test(tenantId)) return Promise.reject(new Error('Tenant UUID is required'));

			return database.transaction(async (tx) => {
				await tx.execute(sql`set local role school_os_tenant_runtime`);
				const [status] = await tx.execute<{ safe: boolean }>(sql`
					select exists (
						select 1 from pg_roles
						where rolname = session_user
						and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication)
					) and current_user = 'school_os_tenant_runtime' and (
						select count(*) = 9 from pg_class
						where relnamespace = 'public'::regnamespace
						and relname in ('campuses', 'academic_years', 'classes', 'sections',
							'students', 'enrollments', 'attendance_sessions', 'attendance_marks', 'attendance_events')
						and relrowsecurity and relforcerowsecurity and row_security_active(oid)
						and not pg_has_role(session_user, relowner, 'MEMBER')
						and not pg_has_role(current_user, relowner, 'MEMBER')
					) as safe
				`);
				if (!status?.safe) throw new Error('Attendance tenant database is not isolated');

				await tx.execute(sql`select set_config('school_os.tenant_id', ${tenantId}, true)`);
				return work(tx);
			});
		},
	};
}
