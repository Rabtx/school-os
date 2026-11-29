"use client";

import { SelectField } from "@school-os/ui/components/select-field";
import { Textarea } from "@school-os/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { requireToken } from "@/lib/api/require-token";
import { useAuth } from "@/modules/auth/context/auth-context";
import { medicalNotesService } from "../services/medical-notes.service";
import type { MedicalAccessReason } from "../types/medical-notes.types";

const REASONS: { value: MedicalAccessReason; label: (child: string) => string }[] = [
	{ value: "unwell", label: (child) => `${child} is unwell at school` },
	{ value: "trip", label: () => "Trip planning" },
	{ value: "family_asked", label: () => "The family asked" },
	{ value: "other", label: () => "Other" },
];

/**
 * "Open Ali's medical notes?" (Figma `210:132707`): what happens, why, then the notes. It opens
 * in place inside the student profile, which is already a modal drawer. Opening is logged and may
 * tell the family, so nothing is fetched until the person says why.
 */
export function MedicalNotesPanel({
	tenantId,
	studentId,
	studentName,
	familyIsTold,
	onClose,
}: {
	tenantId: string;
	studentId: string;
	studentName: string;
	familyIsTold: boolean | null;
	onClose: () => void;
}) {
	const { token } = useAuth();
	const child = studentName.split(" ")[0] ?? studentName;
	const [reason, setReason] = useState<MedicalAccessReason>("unwell");
	const [note, setNote] = useState("");
	const opening = useMutation({
		mutationFn: () =>
			medicalNotesService.open(requireToken(token), tenantId, studentId, {
				reason,
				note: note.trim() || undefined,
			}),
	});
	const opened = opening.data;
	const needsNote = reason === "other" && !note.trim();

	if (opened) {
		return (
			<div className="px-4 pt-4 pb-3">
				<h3 className="font-medium text-[16px] text-dashboard-text-primary leading-6">
					{child}&apos;s medical notes
				</h3>
				<p className="mt-0.5 text-[13px] text-dashboard-text-secondary">
					Opened{" "}
					{new Date(opened.openedAt).toLocaleTimeString(undefined, {
						hour: "numeric",
						minute: "2-digit",
					})}
					{opened.familyTold ? " · the family has been told" : ""}
				</p>
				<p className="mt-5 whitespace-pre-line rounded-[10px] bg-dashboard-hover px-4 py-3 text-[14px] text-dashboard-text-primary leading-5">
					{opened.medicalNotes?.trim() || "No medical notes on file."}
				</p>
				{opened.bloodGroup ? (
					<p className="mt-3 text-[13px] text-dashboard-text-secondary">
						Blood group {opened.bloodGroup}
					</p>
				) : null}
				<div className="mt-5 flex justify-end">
					<button
						type="button"
						onClick={onClose}
						className="inline-flex h-8 items-center rounded-[6px] border border-dashboard-border-strong px-3 font-medium text-[13px] text-dashboard-text-primary hover:bg-dashboard-hover"
					>
						Close
					</button>
				</div>
			</div>
		);
	}

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				if (!needsNote) opening.mutate();
			}}
		>
			<div className="px-4 pt-4 pb-3">
				<h3 className="font-medium text-[16px] text-dashboard-text-primary leading-6">
					Open {child}&apos;s medical notes?
				</h3>
				<p className="mt-0.5 text-[13px] text-dashboard-text-secondary">
					These are private to the family
				</p>

				<p className="mt-5 mb-2 text-[12px] text-dashboard-text-dim">What happens</p>
				<dl className="grid grid-cols-[96px_1fr] gap-y-1.5 rounded-[10px] bg-dashboard-hover px-4 py-3 text-[13px]">
					<dt className="text-dashboard-text-dim">Logged</dt>
					<dd className="text-dashboard-text-primary">Your name and the time</dd>
					<dt className="text-dashboard-text-dim">Told</dt>
					<dd className="text-dashboard-text-primary">
						{familyIsTold === false
							? "Nobody; the school keeps the log"
							: `${child}'s family, afterwards`}
					</dd>
					<dt className="text-dashboard-text-dim">Shown to</dt>
					<dd className="text-dashboard-text-primary">Only you</dd>
				</dl>

				<label
					htmlFor="medical-reason"
					className="mt-5 mb-2 block text-[12px] text-dashboard-text-dim"
				>
					Why do you need it?
				</label>
				<SelectField
					id="medical-reason"
					value={reason}
					onValueChange={(value) => setReason((value as MedicalAccessReason) ?? "unwell")}
					items={REASONS.map((item) => ({ value: item.value, label: item.label(child) }))}
				/>
				{reason === "other" ? (
					<Textarea
						value={note}
						onChange={(event) => setNote(event.target.value)}
						rows={2}
						maxLength={200}
						placeholder="A few words on why"
						aria-label="Why you need the medical notes"
						className="mt-2 min-h-[64px] text-[14px]"
					/>
				) : null}
				{opening.error ? (
					<p role="alert" className="mt-3 text-[13px] text-[var(--rx-danger)]">
						{opening.error instanceof Error ? opening.error.message : "Could not open the notes."}
					</p>
				) : null}
			</div>

			<footer className="flex flex-wrap items-center justify-end gap-2 border-dashboard-border border-t px-4 py-3">
				<button
					type="button"
					onClick={onClose}
					className="inline-flex h-8 items-center rounded-[6px] border border-dashboard-border-strong px-3 font-medium text-[13px] text-dashboard-text-primary hover:bg-dashboard-hover"
				>
					Cancel
				</button>
				<button
					type="submit"
					disabled={needsNote || opening.isPending}
					className="inline-flex h-8 items-center rounded-[6px] bg-[var(--rx-accent)] px-3 font-medium text-[13px] text-white hover:opacity-90 disabled:opacity-50"
				>
					Open notes
				</button>
			</footer>
		</form>
	);
}
