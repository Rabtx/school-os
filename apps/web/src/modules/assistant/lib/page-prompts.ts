import type { AssistantPageContext } from "../types/assistant.types";

type PageHelp = { match: (path: string) => boolean; title: string; prompts: string[] };

/**
 * What the assistant offers on each screen. Leadership-only prompts are fine for teachers too:
 * the assistant says plainly when something is not theirs to see.
 */
const PAGES: PageHelp[] = [
	{
		match: (path) => path === "/admin" || path === "/admin/",
		title: "Dashboard",
		prompts: [
			"How is today going?",
			"Who needs follow-up for attendance this month?",
			"What is waiting for my approval?",
		],
	},
	{
		match: (path) => path.startsWith("/admin/attendance") || path.startsWith("/admin/reports"),
		title: "Attendance",
		prompts: [
			"Who was absent more than 3 times this month?",
			"Which class has the lowest attendance this week?",
			"How does this month compare with last month?",
		],
	},
	{
		match: (path) => path.startsWith("/admin/students") || path.startsWith("/admin/guardians"),
		title: "Students",
		prompts: [
			"Find a student",
			"Show the students in 7-B",
			"Who needs follow-up for attendance this month?",
		],
	},
	{
		match: (path) => path.startsWith("/admin/homework"),
		title: "Homework",
		prompts: [
			"Which homework has the fewest hand-ins?",
			"What homework is due this week?",
			"Show my draft homework",
		],
	},
	{
		match: (path) => path.startsWith("/admin/assessments") || path.startsWith("/admin/gradebook"),
		title: "Tests",
		prompts: [
			"Which tests are still waiting for marks?",
			"Which recent test had the lowest average?",
			"Show the tests coming up",
		],
	},
	{
		match: (path) => path.startsWith("/admin/notices"),
		title: "Notices",
		prompts: [
			"Draft a notice to all parents about the winter holidays",
			"Which notices did families not read?",
			"Show my draft notices",
		],
	},
	{
		match: (path) => path.startsWith("/admin/messages"),
		title: "Messages",
		prompts: [
			"Message a student's parents",
			"Draft a notice to all parents",
			"How is today going?",
		],
	},
	{
		match: (path) => path.startsWith("/admin/approvals"),
		title: "Approvals",
		prompts: ["What is waiting for my approval?", "How is today going?"],
	},
];

const GENERAL = [
	"How is today going?",
	"Who was absent more than 3 times this month?",
	"Draft a notice to all parents",
];

export function pageHelp(path: string): { title?: string; prompts: string[] } {
	const page = PAGES.find((candidate) => candidate.match(path));
	return page ? { title: page.title, prompts: page.prompts } : { prompts: GENERAL };
}

/** The screen the question was asked from, for the assistant's context. */
export function pageContext(path: string, search: URLSearchParams): AssistantPageContext {
	const studentId = search.get("student") ?? undefined;
	const sectionId = search.get("sectionId") ?? undefined;
	return {
		path,
		title: pageHelp(path).title,
		...(studentId ? { studentId } : {}),
		...(sectionId ? { sectionId } : {}),
	};
}
