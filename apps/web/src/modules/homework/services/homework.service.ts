import { apiClient } from "@/lib/api/client";
import { LIST_PAGE_SIZE } from "@/lib/api/list-page";
import type {
	CreateHomeworkInput,
	HomeworkAssignment,
	HomeworkDetail,
	UpdateHomeworkInput,
} from "../types/homework.types";
import type {
	BulkUpdateSubmissionsInput,
	HomeworkSubmissionsResponse,
} from "../types/homework-submissions.types";

export const homeworkService = {
	list: (
		accessToken: string,
		tenantId: string,
		params?: {
			sectionSubjectId?: string;
			status?: string;
			studentId?: string;
			offset?: number;
		},
	) => {
		const search = new URLSearchParams({ limit: String(LIST_PAGE_SIZE) });
		if (params?.sectionSubjectId) search.set("sectionSubjectId", params.sectionSubjectId);
		if (params?.status) search.set("status", params.status);
		if (params?.studentId) search.set("studentId", params.studentId);
		if (params?.offset) search.set("offset", String(params.offset));
		const query = search.toString();
		return apiClient.get<{ assignments: HomeworkAssignment[]; nextOffset: number | null }>(
			`/tenants/${tenantId}/homework${query ? `?${query}` : ""}`,
			{ accessToken },
		);
	},
	getById: (accessToken: string, tenantId: string, homeworkId: string) =>
		apiClient.get<{ assignment: HomeworkDetail }>(`/tenants/${tenantId}/homework/${homeworkId}`, {
			accessToken,
		}),
	create: (accessToken: string, tenantId: string, input: CreateHomeworkInput) =>
		apiClient.post<{ assignment: HomeworkDetail }>(`/tenants/${tenantId}/homework`, input, {
			accessToken,
		}),
	update: (accessToken: string, tenantId: string, homeworkId: string, input: UpdateHomeworkInput) =>
		apiClient.patch<{ assignment: HomeworkDetail }>(
			`/tenants/${tenantId}/homework/${homeworkId}`,
			input,
			{ accessToken },
		),
	listSubmissions: (accessToken: string, tenantId: string, homeworkId: string) =>
		apiClient.get<HomeworkSubmissionsResponse>(
			`/tenants/${tenantId}/homework/${homeworkId}/submissions`,
			{ accessToken },
		),
	bulkUpdateSubmissions: (
		accessToken: string,
		tenantId: string,
		homeworkId: string,
		input: BulkUpdateSubmissionsInput,
	) =>
		apiClient.put<HomeworkSubmissionsResponse>(
			`/tenants/${tenantId}/homework/${homeworkId}/submissions`,
			input,
			{ accessToken },
		),
};
