import { apiClient } from "@/lib/api/client";

export const aiService = {
	draftAcademics: (
		accessToken: string,
		tenantId: string,
		input: {
			kind: "homework" | "assessment";
			topic: string;
			subjectName?: string;
			sectionName?: string;
			gradeLevel?: string;
			durationMinutes?: number;
			maxScore?: number;
			assessmentType?: "quiz" | "test" | "exam";
			tone?: "standard" | "challenge" | "support";
		},
	) =>
		apiClient.post<{
			title: string;
			description: string;
			materials: string | null;
			instructions: string | null;
			provider: string;
			model: string;
		}>(`/tenants/${tenantId}/ai/academics/draft`, input, { accessToken }),
};
