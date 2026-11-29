import { Injectable } from '@nestjs/common';

import { MembershipsService } from '@/modules/memberships/memberships.service';
import { classifyScan, localClock } from '@/modules/rules/attendance-rules';
import { RulesService } from '@/modules/rules/rules.service';
import { StudentsRepository } from '@/modules/students/students.repository';
import { AttendanceRepository } from './attendance.repository';
import { AttendanceService } from './attendance.service';
import type { GateScanInput, GateScanResult, GateScansInput } from './gate-scans.dto';

/** Scans older than this are refused; a scanner offline for longer should not rewrite history. */
const MAX_SCAN_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** Scanner clocks drift; a scan a little in the future is accepted. */
const MAX_CLOCK_SKEW_MS = 5 * 60_000;

/**
 * Gate scans from the school's scanners, sent one at a time or as an offline batch. The school's
 * policy (`classifyScan`) decides whether an arrival is present or late at the scan's local time.
 */
@Injectable()
export class GateScansService {
	constructor(
		private readonly attendance: AttendanceRepository,
		private readonly attendanceService: AttendanceService,
		private readonly students: StudentsRepository,
		private readonly rules: RulesService,
		private readonly membershipAccess: MembershipsService,
	) {}

	async record(userId: string, tenantId: string, input: GateScansInput, now = new Date()) {
		// Gate devices sign in as a leadership account until there is a gate role of their own.
		const membership = await this.membershipAccess.requireManagementAccess(userId, tenantId);
		const { policy, clock } = await this.rules.getAttendancePolicy(tenantId);
		const results: { scanId: string; result: GateScanResult }[] = [];
		for (const scan of input.scans) {
			// oxlint-disable-next-line no-await-in-loop -- scans apply in the order they happened
			const result = await this.recordOne(tenantId, scan, membership.id, policy, clock, now);
			results.push({ scanId: scan.scanId, result });
		}
		return { results };
	}

	private async recordOne(
		tenantId: string,
		scan: GateScanInput,
		scannerMembershipId: string,
		policy: Awaited<ReturnType<RulesService['getAttendancePolicy']>>['policy'],
		clock: Awaited<ReturnType<RulesService['getAttendancePolicy']>>['clock'],
		now: Date,
	): Promise<GateScanResult> {
		const scannedAt = new Date(scan.scannedAt);
		const age = now.getTime() - scannedAt.getTime();
		if (age > MAX_SCAN_AGE_MS || age < -MAX_CLOCK_SKEW_MS) return 'out_of_range';

		const studentId = scan.studentId
			? (await this.students.findStudentsByIds(tenantId, [scan.studentId]))[0]?.id
			: (await this.students.findStudentByCode(tenantId, scan.studentCode ?? ''))?.id;
		if (!studentId) return 'unknown_student';

		const studentClass = await this.attendanceService.findStudentClass(tenantId, studentId);
		if (!studentClass) return 'not_enrolled';

		const local = localClock(scannedAt, clock.timeZone);
		const session = await this.attendance.findOrCreateClassSession(
			tenantId,
			{ id: studentClass.sectionId, campusId: studentClass.campusId },
			local.date,
		);
		return this.attendance.recordGateScan({
			tenantId,
			session,
			studentId,
			scanId: scan.scanId,
			direction: scan.direction,
			scannedAt,
			outcome: classifyScan(policy, local.minutes),
			scannerMembershipId,
		});
	}
}
