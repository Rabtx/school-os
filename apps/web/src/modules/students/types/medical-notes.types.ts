export type MedicalAccessReason = "unwell" | "trip" | "family_asked" | "other";

export type OpenedMedicalNotes = {
	student: { id: string; name: string };
	medicalNotes: string | null;
	bloodGroup: string | null;
	openedAt: string;
	familyTold: boolean;
};

export type MedicalAccessEntry = {
	id: string;
	openedBy: string;
	role: string | null;
	reason: MedicalAccessReason;
	note: string | null;
	familyTold: boolean;
	openedAt: string;
};
