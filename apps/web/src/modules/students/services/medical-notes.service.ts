import { apiClient } from "@/lib/api/client";
import type {
	MedicalAccessEntry,
	MedicalAccessReason,
	OpenedMedicalNotes,
} from "../types/medical-notes.types";

const base = (tenantId: string, studentId: string) =>
	`/tenants/${tenantId}/students/${encodeURIComponent(studentId)}/medical-notes`;

export const medicalNotesService = {
	/** Never cached: each opening is logged on the server. */
	open: (
		accessToken: string,
		tenantId: string,
		studentId: string,
		input: { reason: MedicalAccessReason; note?: string },
	) =>
		apiClient.post<OpenedMedicalNotes>(`${base(tenantId, studentId)}/open`, input, { accessToken }),
	log: (accessToken: string, tenantId: string, studentId: string) =>
		apiClient.get<{ entries: MedicalAccessEntry[] }>(`${base(tenantId, studentId)}/log`, {
			accessToken,
		}),
};
