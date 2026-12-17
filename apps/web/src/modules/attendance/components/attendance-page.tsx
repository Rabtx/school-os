"use client";

import { Calendar03Icon, ClipboardIcon, QrCodeIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert, AlertDescription } from "@school-os/ui/components/alert";
import { Button } from "@school-os/ui/components/button";
import { DatePicker } from "@school-os/ui/components/date-picker";
import { SearchInput } from "@school-os/ui/components/search-input";
import { SelectField } from "@school-os/ui/components/select-field";
import { Skeleton } from "@school-os/ui/components/skeleton";
import { Spinner } from "@school-os/ui/components/spinner";
import { useToast } from "@school-os/ui/components/toaster";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ListPage } from "@/components/list-page";
import { EASE_OUT } from "@/lib/ease";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { useClassesQuery, useSectionsQuery } from "@/modules/academic";
import { formatSectionLabel } from "@/modules/academic/utils/format-section-label";
import {
	useConfirmAllPresentMutation,
	useGetOrCreateSessionMutation,
	useMarkAttendanceMutation,
} from "@/modules/attendance/hooks/use-attendance-queries";
import {
	type ChangeRequestDraft,
	pendingChangesForSession,
	RequestChangeDialog,
	useMyApprovalsQuery,
	useRequestAttendanceChange,
} from "@/modules/approvals";
import type { SessionRules } from "@/modules/rules/types/rules.types";
import type {
	AttendanceMarkStatus,
	AttendanceStudentContext,
} from "@/modules/attendance/types/attendance.types";
import {
	useMySectionStudentsQuery,
	useMyTeacherDashboardQuery,
	useMyTeacherProfileQuery,
} from "@/modules/staff/hooks/use-staff-queries";
import { useSectionEnrollmentsQuery, useStudentsQuery } from "@/modules/students";
import { PermissionCodes, usePermissions, useTenantContext } from "@/modules/tenants";
import { AttendanceScannerPanel, type ScanResult } from "../scanner/attendance-scanner-panel";
import { scanFeedback } from "../scanner/scan-feedback";
import {
	type AttendanceStatusFilter,
	buildSmartDefaultDraft,
	computeDraftSummary,
	filterRosterByStatus,
} from "../utils/attendance-ui.utils";
import { AttendanceRollCallTable } from "./attendance-roll-call-table";
import { NoAccess } from "@/components/states";

/** Layout-matched skeleton for the session form card. */
function SessionFormSkeleton() {
	return (
		<div className="rounded-[14px] border border-dashboard-border bg-dashboard-surface p-4 sm:p-5">
			<div className="mb-4 flex items-center gap-2">
				<Skeleton className="size-4 rounded" />
				<Skeleton className="h-4 w-28 rounded-md" />
				<Skeleton className="h-5 w-32 rounded-full" />
			</div>
			<div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto]">
				<div className="space-y-1.5">
					<Skeleton className="h-3 w-14 rounded" />
					<Skeleton className="h-9 w-full rounded-lg" />
				</div>
				<div className="space-y-1.5">
					<Skeleton className="h-3 w-10 rounded" />
					<Skeleton className="h-9 w-full rounded-lg" />
				</div>
				<div className="flex items-end">
					<Skeleton className="h-9 w-32 rounded-lg" />
				</div>
			</div>
			<Skeleton className="mt-4 h-12 w-full rounded-lg" />
		</div>
	);
}

/** Layout-matched skeleton for the live summary strip. */
function SummaryStripSkeleton() {
	return (
		<div className="rounded-[14px] border border-dashboard-border bg-dashboard-surface p-4 sm:p-5">
			<div className="flex items-center justify-between gap-3">
				<div className="space-y-1.5">
					<Skeleton className="h-3.5 w-24 rounded" />
					<Skeleton className="h-3 w-44 rounded" />
				</div>
				<Skeleton className="hidden h-8 w-[160px] rounded-md sm:block" />
			</div>
			<div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
				{["sk-1", "sk-2", "sk-3", "sk-4", "sk-5", "sk-6"].map((skKey) => (
					<div
						key={skKey}
						className="space-y-1.5 rounded-[12px] border border-dashboard-border bg-dashboard-surface px-3 py-2.5"
					>
						<Skeleton className="h-2.5 w-12 rounded" />
						<Skeleton className="h-5 w-8 rounded" />
					</div>
				))}
			</div>
			<Skeleton className="mt-3 h-1.5 w-full rounded-full" />
		</div>
	);
}

const PILL_CONTROL =
	"h-full min-w-[120px] rounded-none border-0 bg-transparent font-medium text-[13px] text-dashboard-text-primary shadow-none dark:bg-transparent";

/** Figma filter pill: tertiary label, then the control. */
function FilterPill({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="flex h-7 items-center overflow-hidden rounded-full border border-dashboard-border-strong bg-dashboard-surface">
			<span className="flex h-full shrink-0 items-center border-dashboard-border border-e px-3 text-dashboard-text-dim">
				{label}
			</span>
			{children}
		</div>
	);
}

function statusFromParam(value: string | null): AttendanceStatusFilter {
	return value === "late" || value === "absent" ? value : "all";
}

function markedAtByStudent(marks: { studentId: string; markedAt: string | null }[]) {
	return new Map(
		marks.flatMap((mark) => (mark.markedAt ? [[mark.studentId, mark.markedAt] as const] : [])),
	);
}

export function AttendancePage() {
	const reduce = useReducedMotion();
	const toast = useToast();
	const searchParams = useSearchParams();
	const initialSectionId = searchParams.get("sectionId") ?? "";
	const initialSessionDate = searchParams.get("sessionDate") ?? "";
	const wantConfirmAll = searchParams.get("confirmAll") === "1";
	// Late arrivals and Absences tabs are the same roster, filtered by ?status=.
	const statusParam = searchParams.get("status");
	const { activeTenant, activeCampus, campuses } = useTenantContext();
	const { can, role, isLoading: permissionsLoading } = usePermissions();
	const tenantId = activeTenant?.id ?? null;
	const campusId = activeCampus?.id ?? campuses[0]?.id ?? null;
	const canRead = can(PermissionCodes.ATTENDANCE_READ);
	const canMark = can(PermissionCodes.ATTENDANCE_MARK);
	const canReadAcademic = can(PermissionCodes.ACADEMIC_READ);
	const isTeacherScoped = role === "teacher" && !can(PermissionCodes.TENANT_MEMBERSHIP_READ);

	const sectionsQuery = useSectionsQuery(tenantId, campusId, canRead && !isTeacherScoped);
	const classesQuery = useClassesQuery(tenantId, canReadAcademic);
	const today = useNow().toLocaleDateString("en-CA");
	const myProfileQuery = useMyTeacherProfileQuery(tenantId, canRead && isTeacherScoped);
	const teacherDashboardQuery = useMyTeacherDashboardQuery(
		tenantId,
		today,
		canRead && isTeacherScoped,
	);
	const studentsQuery = useStudentsQuery(tenantId, campusId, canRead && !isTeacherScoped);

	const classNameById = useMemo(
		() => new Map((classesQuery.data ?? []).map((item) => [item.id, item.name])),
		[classesQuery.data],
	);
	const campusNameById = useMemo(
		() => new Map(campuses.map((campus) => [campus.id, campus.name])),
		[campuses],
	);

	const selectableSections = useMemo(() => {
		if (isTeacherScoped) {
			return (
				myProfileQuery.data?.homeroomSections ??
				myProfileQuery.data?.accessibleSections.filter(
					(section) => section.accessType === "homeroom",
				) ??
				[]
			);
		}
		return (sectionsQuery.data ?? []).filter(
			(section) => !campusId || section.campusId === campusId,
		);
	}, [campusId, isTeacherScoped, myProfileQuery.data, sectionsQuery.data]);

	const sectionSelectItems = useMemo(
		() =>
			selectableSections.map((section) => ({
				label: formatSectionLabel(
					section,
					classNameById.get(section.classId),
					campusNameById.get(section.campusId),
				),
				value: section.id,
			})),
		[campusNameById, classNameById, selectableSections],
	);

	const [sectionId, setSectionId] = useState(initialSectionId);
	const [sessionDate, setSessionDate] = useState(
		() => initialSessionDate || new Date().toLocaleDateString("en-CA"),
	);
	const [sessionId, setSessionId] = useState<string | null>(null);
	// One-way latch: once a session has loaded, the attendance content subtree stays
	// mounted forever. This prevents the whole summary/toolbar/roster/sticky-bar subtree
	// from unmounting (and visually "jumping") when the section or date changes and the
	// sessionId transitions — only the data inside swaps, never the component tree.
	const [sessionLoaded, setSessionLoaded] = useState(false);
	const [savedMarks, setSavedMarks] = useState<Record<string, AttendanceMarkStatus>>({});
	const [studentContext, setStudentContext] = useState<Map<string, AttendanceStudentContext>>(
		() => new Map(),
	);
	const [markedAt, setMarkedAt] = useState<Map<string, string>>(() => new Map());
	const [markDraft, setMarkDraft] = useState<Record<string, AttendanceMarkStatus>>({});
	const [statusFilter, setStatusFilter] = useState<AttendanceStatusFilter>("all");
	const [search, setSearch] = useState("");
	const [scanMode, setScanMode] = useState(false);
	const [pendingScanIds, setPendingScanIds] = useState<ReadonlySet<string>>(() => new Set());
	const [lastScanResult, setLastScanResult] = useState<ScanResult | null>(null);
	const [highlightStudentId, setHighlightStudentId] = useState<string | null>(null);
	const [message, setMessage] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const autoLoadedKey = useRef<string | null>(null);
	const confirmAllRan = useRef(false);

	const [sessionRules, setSessionRules] = useState<SessionRules | null>(null);
	// The school's edit window locks a past day for teachers; leadership can always correct it.
	const dayLocked = sessionRules?.canEdit === false;
	const canMarkThisSection =
		canMark &&
		!dayLocked &&
		(!isTeacherScoped || selectableSections.some((section) => section.id === sectionId));

	// On a locked day a teacher asks the principal instead (Approvals, attendance change).
	const canRequestChange =
		canMark &&
		dayLocked &&
		Boolean(sessionId) &&
		(!isTeacherScoped || selectableSections.some((section) => section.id === sectionId));
	const myApprovalsQuery = useMyApprovalsQuery(tenantId, canRequestChange);
	const pendingChanges = useMemo(
		() => pendingChangesForSession(myApprovalsQuery.data, sessionId),
		[myApprovalsQuery.data, sessionId],
	);
	const requestChange = useRequestAttendanceChange(tenantId);
	const [changeDraft, setChangeDraft] = useState<
		(ChangeRequestDraft & { studentId: string; status: AttendanceMarkStatus }) | null
	>(null);

	const enrollmentsQuery = useSectionEnrollmentsQuery(
		tenantId,
		sectionId || null,
		Boolean(sectionId) && !isTeacherScoped,
	);
	const sectionStudentsQuery = useMySectionStudentsQuery(
		tenantId,
		sectionId || null,
		Boolean(sectionId) && isTeacherScoped,
	);
	const loadSession = useGetOrCreateSessionMutation(tenantId ?? "");
	// Stable across renders (react-query binds it to the observer once). Using the object
	// itself would make loadSessionForSelection — and the auto-load effect below — re-run
	// on every render and retry failed loads in a loop.
	const loadSessionMutateAsync = loadSession.mutateAsync;
	const markAttendance = useMarkAttendanceMutation(tenantId ?? "", sessionId ?? "");
	const confirmAllPresent = useConfirmAllPresentMutation(tenantId ?? "");

	/** True while a filter change is loading a new session — used for subtle UI feedback. */
	const isSwitchingSection =
		loadSession.isPending ||
		(isTeacherScoped ? sectionStudentsQuery.isFetching : enrollmentsQuery.isFetching);

	/**
	 * True while the session for the *current* section/date is being fetched. Unlike
	 * `isSwitchingSection` (which also covers the initial load), this is only set once a
	 * session has already been shown, so the content subtree stays mounted and only the
	 * data inside it swaps during a section/date change.
	 */
	const isSwitchingSession = sessionLoaded && isSwitchingSection;

	const applySessionView = useCallback(
		(result: Awaited<ReturnType<typeof loadSession.mutateAsync>>) => {
			setSessionId(result.session.id);
			setSessionLoaded(true);
			setSessionRules(result.rules);
			const existing: Record<string, AttendanceMarkStatus> = {};
			for (const mark of result.marks) {
				existing[mark.studentId] = mark.status;
			}
			setSavedMarks(existing);
			setPendingScanIds(new Set());
			setLastScanResult(null);
			setMarkDraft(existing);
			setStudentContext(new Map(result.students.map((row) => [row.studentId, row])));
			setMarkedAt(markedAtByStudent(result.marks));
		},
		[],
	);

	// Open on a class instead of an empty page: for a teacher, the first homeroom with students.
	useEffect(() => {
		if (sectionId || sectionSelectItems.length === 0) return;
		if (isTeacherScoped && teacherDashboardQuery.isLoading) return;
		const withStudents = (teacherDashboardQuery.data?.sections ?? []).find(
			(item) =>
				item.section.accessType === "homeroom" &&
				item.studentCount > 0 &&
				sectionSelectItems.some((option) => option.value === item.section.id),
		);
		setSectionId(withStudents?.section.id ?? sectionSelectItems[0]?.value ?? "");
	}, [
		isTeacherScoped,
		sectionId,
		sectionSelectItems,
		teacherDashboardQuery.data,
		teacherDashboardQuery.isLoading,
	]);

	useEffect(() => {
		setStatusFilter(statusFromParam(statusParam));
	}, [statusParam]);

	// Sidebar class links change ?sectionId while the page stays mounted.
	useEffect(() => {
		if (initialSectionId) setSectionId(initialSectionId);
	}, [initialSectionId]);

	useEffect(() => {
		if (!initialSectionId || sectionId) return;
		if (sectionSelectItems.some((item) => item.value === initialSectionId)) {
			setSectionId(initialSectionId);
		}
	}, [initialSectionId, sectionId, sectionSelectItems]);

	const rosterStudents = useMemo(() => {
		if (isTeacherScoped) {
			return (sectionStudentsQuery.data ?? [])
				.map((row) => row.student)
				.toSorted((a, b) => a.fullName.localeCompare(b.fullName));
		}

		const students = studentsQuery.data ?? [];
		const studentMap = new Map(students.map((student) => [student.id, student]));
		return (enrollmentsQuery.data ?? [])
			.filter((enrollment) => enrollment.status === "active")
			.map((enrollment) => studentMap.get(enrollment.studentId))
			.filter((student): student is NonNullable<typeof student> => Boolean(student))
			.toSorted((a, b) => a.fullName.localeCompare(b.fullName));
	}, [enrollmentsQuery.data, isTeacherScoped, sectionStudentsQuery.data, studentsQuery.data]);

	const rosterIds = useMemo(() => rosterStudents.map((student) => student.id), [rosterStudents]);
	const rollNumbers = useMemo(
		() => new Map(rosterIds.map((id, index) => [id, index + 1])),
		[rosterIds],
	);

	const liveSummary = useMemo(
		() => computeDraftSummary(rosterIds, markDraft),
		[rosterIds, markDraft],
	);

	const filteredRoster = useMemo(() => {
		const query = search.trim().toLowerCase();
		let ids = filterRosterByStatus(rosterIds, markDraft, statusFilter);
		if (query) {
			ids = ids.filter((id) => {
				const student = rosterStudents.find((row) => row.id === id);
				if (!student) return false;
				return (
					student.fullName.toLowerCase().includes(query) ||
					student.studentCode.toLowerCase().includes(query)
				);
			});
		}
		return rosterStudents.filter((student) => ids.includes(student.id));
	}, [rosterIds, markDraft, statusFilter, search, rosterStudents]);

	const unsavedCount = useMemo(() => {
		return rosterIds.filter((id) => {
			const draft = markDraft[id] ?? "unknown";
			const baseline = savedMarks[id] ?? "present";
			return draft !== baseline || pendingScanIds.has(id);
		}).length;
	}, [rosterIds, markDraft, savedMarks, pendingScanIds]);

	useEffect(() => {
		if (unsavedCount === 0) return;
		const warnBeforeUnload = (event: BeforeUnloadEvent) => {
			event.preventDefault();
			event.returnValue = true;
		};
		window.addEventListener("beforeunload", warnBeforeUnload);
		return () => window.removeEventListener("beforeunload", warnBeforeUnload);
	}, [unsavedCount]);

	function confirmDiscardRollCall() {
		return unsavedCount === 0 || window.confirm("Discard unsaved roll call changes?");
	}

	const loadSessionForSelection = useCallback(async (): Promise<boolean> => {
		if (!sectionId) {
			setError("Select a section");
			return false;
		}
		setError(null);
		setMessage(null);
		try {
			const result = await loadSessionMutateAsync({ sectionId, sessionDate });
			applySessionView(result);
			setStatusFilter(statusFromParam(statusParam));
			return true;
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not load attendance session");
			return false;
		}
	}, [applySessionView, loadSessionMutateAsync, sectionId, sessionDate, statusParam]);

	useEffect(() => {
		if (!sectionId || !sessionDate || !tenantId) return;
		const key = `${sectionId}:${sessionDate}`;
		if (autoLoadedKey.current === key) return;
		// Don't clear sessionId/savedMarks/markDraft here — keepPreviousData on the
		// roster queries and the mutation's onSuccess (applySessionView) handle the
		// transition so the UI never collapses mid-switch.
		// Latch only on success so a failed auto-load stays retryable instead of leaving
		// the page stuck on its error until the teacher resubmits the toolbar form.
		void loadSessionForSelection().then((loaded) => {
			if (loaded) autoLoadedKey.current = key;
		});
	}, [sectionId, sessionDate, tenantId, loadSessionForSelection]);

	useEffect(() => {
		if (!sessionId || rosterIds.length === 0) return;
		setMarkDraft(buildSmartDefaultDraft(rosterIds, savedMarks));
	}, [sessionId, rosterIds, savedMarks]);

	const handleConfirmAllPresentSave = useCallback(async () => {
		if (!sessionId) {
			setError("Load a session first");
			return;
		}
		if (!canMarkThisSection) {
			setError("You do not have permission to mark attendance for this section");
			return;
		}
		if (rosterIds.length === 0) {
			setError("No enrolled students found for this section");
			return;
		}
		setError(null);
		setMessage(null);
		try {
			const result = await confirmAllPresent.mutateAsync({ sessionId });
			applySessionView(result);
			setMessage("All students marked present and saved · parent alerts queue when enabled");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not confirm attendance");
		}
	}, [applySessionView, canMarkThisSection, confirmAllPresent, rosterIds.length, sessionId]);

	useEffect(() => {
		if (!wantConfirmAll || !sessionId || !canMarkThisSection || rosterIds.length === 0) return;
		if (confirmAllRan.current) return;
		confirmAllRan.current = true;
		void handleConfirmAllPresentSave();
	}, [
		wantConfirmAll,
		sessionId,
		canMarkThisSection,
		rosterIds.length,
		handleConfirmAllPresentSave,
	]);

	if (!tenantId) {
		return (
			<Alert>
				<AlertDescription>Create an organization first to mark attendance.</AlertDescription>
			</Alert>
		);
	}

	if (permissionsLoading || (isTeacherScoped && myProfileQuery.isLoading)) {
		return (
			<div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6 sm:px-6">
				<SessionFormSkeleton />
				<SummaryStripSkeleton />
				<SessionFormSkeleton />
			</div>
		);
	}

	if (!canRead) {
		return (
			<NoAccess
				title="Attendance is not part of your role"
				description="Ask the principal or an admin if you need access."
			/>
		);
	}

	if (isTeacherScoped && selectableSections.length === 0) {
		return (
			<Alert>
				<AlertDescription>
					No homeroom sections are assigned to you. Ask an administrator to set you as homeroom
					teacher before marking attendance.
				</AlertDescription>
			</Alert>
		);
	}

	function handleMarkAllPresent() {
		setMarkDraft((current) => {
			const next = { ...current };
			for (const id of rosterIds) next[id] = "present";
			return next;
		});
		setMessage("Marked entire roster as present");
	}

	function handleMarkUnmarkedAbsent() {
		setMarkDraft((current) => {
			const next = { ...current };
			for (const id of rosterIds) {
				if ((next[id] ?? "unknown") === "unknown") next[id] = "absent";
			}
			return next;
		});
		setMessage("Unmarked students flagged absent for follow-up");
	}

	function handleScanDecode(rawValue: string) {
		if (markAttendance.isPending || isSwitchingSession) return;
		const code = rawValue.trim().toLowerCase();
		if (!code) return;
		const student = rosterStudents.find(
			(row) => row.studentCode.toLowerCase() === code || row.id === code,
		);
		if (!student) {
			scanFeedback.error();
			setLastScanResult({
				message: `No match for "${rawValue.trim()}" in this section`,
				tone: "error",
			});
			return;
		}
		const alreadySaved = savedMarks[student.id] === "present" && markDraft[student.id] === "present";
		setMarkDraft((current) => ({ ...current, [student.id]: "present" }));
		setHighlightStudentId(student.id);
		if (alreadySaved) {
			scanFeedback.alreadyMarked();
			setLastScanResult({ message: `${student.fullName} already saved as present`, tone: "already" });
		} else {
			setPendingScanIds((current) => new Set([...current, student.id]));
			scanFeedback.success();
			setLastScanResult({
				message: `${student.fullName} present in draft · Save roll call to confirm`,
				tone: "success",
			});
		}
		window.setTimeout(() => setHighlightStudentId(null), 1200);
	}

	async function handleSaveMarks() {
		if (!sessionId) {
			setError("Load a session first");
			return;
		}
		if (!canMarkThisSection) {
			setError("You do not have permission to mark attendance for this section");
			return;
		}
		const marks = rosterIds.map((studentId) => ({
			studentId,
			status: markDraft[studentId] ?? "unknown",
		}));
		if (marks.length === 0) {
			setError("No enrolled students found for this section");
			return;
		}
		setError(null);
		setMessage(null);
		try {
			const saved = await markAttendance.mutateAsync({ marks });
			setMarkedAt(markedAtByStudent(saved.marks));
			// A save is a roll-call mark; show that until the session reloads with its events.
			setStudentContext((current) => {
				const next = new Map(current);
				for (const mark of saved.marks) {
					const row = next.get(mark.studentId);
					if (row && !row.checkInSource)
						next.set(mark.studentId, { ...row, checkInSource: "manual" });
				}
				return next;
			});
			setSavedMarks(Object.fromEntries(saved.marks.map((mark) => [mark.studentId, mark.status])));
			setPendingScanIds(new Set());
			setLastScanResult(null);
			setMessage("Attendance saved · parent alerts will queue when enabled");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save attendance");
		}
	}

	const statusFilterItems: { label: string; value: AttendanceStatusFilter }[] = [
		{ label: `All · ${liveSummary.total}`, value: "all" },
		{ label: `Present · ${liveSummary.present}`, value: "present" },
		{ label: `Late · ${liveSummary.late}`, value: "late" },
		{ label: `Absent · ${liveSummary.absent}`, value: "absent" },
		{ label: `Excused · ${liveSummary.excused}`, value: "excused" },
		{ label: `Unmarked · ${liveSummary.unknown}`, value: "unmarked" },
	];

	const tabHref = (status?: "late" | "absent") => {
		const params = new URLSearchParams();
		if (sectionId) params.set("sectionId", sectionId);
		if (sessionDate) params.set("sessionDate", sessionDate);
		if (status) params.set("status", status);
		return `/admin/attendance?${params.toString()}`;
	};
	const profileHref = (studentId: string) =>
		isTeacherScoped ? `/admin/my-classes/${sectionId}` : `/admin/students?student=${studentId}`;
	const showRoster = sessionLoaded && rosterStudents.length > 0;

	return (
		<ListPage
			title="Roll call"
			tabs={[
				{
					label: "Roll call",
					href: tabHref(),
					active: statusFilter !== "late" && statusFilter !== "absent",
				},
				{ label: "Late arrivals", href: tabHref("late"), active: statusFilter === "late" },
				{ label: "Absences", href: tabHref("absent"), active: statusFilter === "absent" },
			]}
			toolbar={
				<form
					onSubmit={(event) => {
						event.preventDefault();
						if (confirmDiscardRollCall()) void loadSessionForSelection();
					}}
					className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-[13px] sm:px-6"
				>
					<FilterPill label="Class">
						<SelectField
							id="attendance-section"
							aria-label="Class"
							value={sectionId}
							onValueChange={(value) => {
								if (value !== sectionId && confirmDiscardRollCall()) setSectionId(value);
							}}
							nullable
							placeholder={isTeacherScoped ? "Your homeroom" : "Select"}
							items={sectionSelectItems}
							className={PILL_CONTROL}
						/>
					</FilterPill>
					<FilterPill label="Date">
						<DatePicker
							id="attendance-date"
							value={sessionDate}
							onValueChange={(value) => {
								if (value !== sessionDate && confirmDiscardRollCall()) setSessionDate(value);
							}}
							className={PILL_CONTROL}
						/>
					</FilterPill>
					{sessionLoaded ? (
						<FilterPill label="Status">
							<SelectField
								aria-label="Status filter"
								value={statusFilter}
								onValueChange={(value) => setStatusFilter(value as AttendanceStatusFilter)}
								items={statusFilterItems}
								className={PILL_CONTROL}
							/>
						</FilterPill>
					) : null}
					{showRoster ? (
						<SearchInput
							className="h-7 w-full rounded-full sm:w-[200px]"
							value={search}
							onValueChange={setSearch}
							placeholder="Search students"
							aria-label="Search roster"
						/>
					) : null}
					{showRoster && canMarkThisSection ? (
						<div className="ms-auto flex flex-wrap items-center gap-2">
							<Button
								type="button"
								size="sm"
								variant="ghost"
								className="h-7 rounded-full"
								onClick={handleMarkAllPresent}
							>
								All present
							</Button>
							<Button
								type="button"
								size="sm"
								variant="ghost"
								className="h-7 rounded-full"
								onClick={handleMarkUnmarkedAbsent}
							>
								Unmarked → absent
							</Button>
							<Button
								type="button"
								size="sm"
								variant="outline"
								className="h-7 rounded-full"
								onClick={() => setScanMode(!scanMode)}
							>
								<HugeiconsIcon icon={QrCodeIcon} data-icon="inline-start" strokeWidth={1.8} />
								{scanMode ? "Close scanner" : "Open scanner"}
							</Button>
							<Button
								type="button"
								size="sm"
								className="h-7 rounded-full"
								onClick={() => void handleSaveMarks()}
								disabled={markAttendance.isPending}
							>
								{markAttendance.isPending ? (
									<Spinner className="size-4" />
								) : (
									<HugeiconsIcon icon={Tick02Icon} data-icon="inline-start" strokeWidth={1.8} />
								)}
								Save roll call
							</Button>
						</div>
					) : null}
				</form>
			}
			banner={
				error || message ? (
					<Alert variant={error ? "destructive" : "default"}>
						<AlertDescription>{error ?? message}</AlertDescription>
					</Alert>
				) : canMark && dayLocked ? (
					<Alert>
						<AlertDescription>
							Marks for this day are locked for teachers under the school&apos;s attendance rules.
							To change one, open the student&apos;s menu and ask the principal.
						</AlertDescription>
					</Alert>
				) : undefined
			}
			footer={
				showRoster ? (
					<div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 text-[13px] text-dashboard-text-dim tracking-[-0.15px] sm:px-6">
						<span>
							<span className="text-dashboard-text-primary">{filteredRoster.length}</span> of{" "}
							{rosterStudents.length} students shown
						</span>
						<span>
							Present <span className="text-dashboard-text-primary">{liveSummary.present}</span>
						</span>
						<span>
							Late <span className="text-[var(--rx-warning)]">{liveSummary.late}</span>
						</span>
						<span>
							Absent <span className="text-[var(--rx-danger)]">{liveSummary.absent}</span>
						</span>
						<span>
							Unmarked <span className="text-dashboard-text-primary">{liveSummary.unknown}</span>
						</span>
						{sessionRules ? (
							<span>
								Roll call closes {clockLabel(sessionRules.rollCallClosesAt)} · late from{" "}
								{clockLabel(sessionRules.lateFrom)}
							</span>
						) : null}
						{canMarkThisSection ? (
							<div className="ms-auto flex items-center gap-3">
								{unsavedCount > 0 ? (
									<span className="text-[var(--rx-warning)]">{unsavedCount} unsaved</span>
								) : (
									<span>All changes saved</span>
								)}
								<Button
									type="button"
									size="sm"
									variant="outline"
									className="h-7 rounded-full"
									onClick={() => void handleConfirmAllPresentSave()}
									disabled={confirmAllPresent.isPending}
								>
									{confirmAllPresent.isPending ? (
										<Spinner className="size-4" />
									) : (
										"Confirm all present"
									)}
								</Button>
							</div>
						) : null}
					</div>
				) : undefined
			}
		>
			<AnimatePresence initial={false}>
				{sessionLoaded && scanMode && canMarkThisSection ? (
					<motion.div
						key="scanner-panel"
						initial={false}
						animate={reduce ? undefined : { opacity: 1, height: "auto" }}
						exit={
							reduce
								? undefined
								: { opacity: 0, height: 0, transition: { duration: 0.2, ease: EASE_OUT } }
						}
						className="overflow-hidden border-dashboard-border border-b"
					>
						<div className="p-4 sm:px-6">
							<AttendanceScannerPanel
								onDecode={handleScanDecode}
								lastResult={lastScanResult}
								markedCount={liveSummary.present + liveSummary.late}
								totalCount={rosterIds.length}
							/>
						</div>
					</motion.div>
				) : null}
			</AnimatePresence>

			{sessionLoaded ? (
				<div
					className={cn(
						"relative min-h-[220px] transition-opacity duration-200",
						isSwitchingSession && "opacity-50",
					)}
					aria-busy={isSwitchingSession}
				>
					{isSwitchingSession ? (
						<div className="absolute inset-0 z-10 flex items-center justify-center" aria-hidden>
							<Spinner className="size-5 text-dashboard-text-dim" />
						</div>
					) : null}
					{rosterStudents.length === 0 ? (
						isSwitchingSession ? null : (
							<p className="py-10 text-center text-[13px] text-dashboard-text-dim">
								No active enrollments in this section.
							</p>
						)
					) : (
						<AttendanceRollCallTable
							roster={filteredRoster}
							rollNumbers={rollNumbers}
							markDraft={markDraft}
							context={studentContext}
							markedAt={markedAt}
							highlightStudentId={highlightStudentId}
							canMark={canMarkThisSection}
							profileHref={profileHref}
							onStatusChange={(studentId, status) =>
								setMarkDraft((current) => ({ ...current, [studentId]: status }))
							}
							pendingChanges={canRequestChange ? pendingChanges : undefined}
							onRequestChange={
								canRequestChange
									? (studentId, status) =>
											setChangeDraft({
												studentId,
												status,
												studentName:
													rosterStudents.find((student) => student.id === studentId)?.fullName ??
													"this student",
												dayLabel: new Date(`${sessionDate}T00:00:00`).toLocaleDateString(
													undefined,
													{
														weekday: "short",
														day: "numeric",
														month: "short",
													},
												),
												fromLabel: STATUS_LABEL[savedMarks[studentId] ?? "unknown"],
												toLabel: STATUS_LABEL[status],
											})
									: undefined
							}
						/>
					)}
				</div>
			) : (
				<div className="flex flex-col items-center gap-1 px-4 py-14 text-center">
					<HugeiconsIcon
						icon={selectableSections.length === 0 ? Calendar03Icon : ClipboardIcon}
						size={20}
						strokeWidth={1.8}
						className="mb-2 text-dashboard-text-dim"
					/>
					<p className="font-medium text-[14px] text-dashboard-text-primary">
						{selectableSections.length === 0 ? "No classes available" : "Loading the class…"}
					</p>
					<p className="max-w-md text-[13px] text-dashboard-text-dim">
						{selectableSections.length === 0 ? (
							"Once an administrator creates classes, you can take roll call here."
						) : (
							<>
								Or pick another class above. <Link href="/admin/my-classes">See your classes</Link>
							</>
						)}
					</p>
				</div>
			)}
			<RequestChangeDialog
				draft={changeDraft}
				busy={requestChange.isPending}
				onClose={() => setChangeDraft(null)}
				onSend={(note) => {
					if (!changeDraft || !sessionId || changeDraft.status === "unknown") return;
					const draft = { ...changeDraft, status: changeDraft.status };
					requestChange.mutate(
						{
							input: { sessionId, studentId: draft.studentId, status: draft.status },
							note,
						},
						{
							onSuccess: () => {
								setChangeDraft(null);
								toast.show({
									title: "Sent to the principal",
									description: `${draft.studentName}: ${draft.fromLabel} → ${draft.toLabel}. You will see it here once they decide.`,
									status: "success",
								});
							},
							onError: (requestError) =>
								toast.show({
									title: "Request not sent",
									description: requestError instanceof Error ? requestError.message : undefined,
									status: "error",
								}),
						},
					);
				}}
			/>
		</ListPage>
	);
}

const STATUS_LABEL: Record<AttendanceMarkStatus, string> = {
	present: "Present",
	late: "Late",
	absent: "Absent",
	excused: "Excused",
	left_early: "Left early",
	unknown: "Not marked",
};

/** "08:30" → "8:30", as the school's times are shown elsewhere. */
function clockLabel(time: string): string {
	const [hours = "0", minutes = "00"] = time.split(":");
	return `${Number(hours)}:${minutes}`;
}
