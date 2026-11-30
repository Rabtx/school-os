"use client";

import { Button } from "@rabtx/ui/button";
import { Input } from "@rabtx/ui/input";
import { Select } from "@rabtx/ui/select";
import { Textarea } from "@rabtx/ui/textarea";
import { Spinner } from "@school-os/ui/components/spinner";
import { type FormEvent, useState } from "react";
import { ApiError } from "@/lib/api/client";
import {
	SettingsHeader,
	SettingsNotice,
	SettingsRow,
	SettingsSection,
	SettingsSwitch,
} from "@/modules/settings/components/settings-parts";
import { useTenantContext } from "@/modules/tenants";
import {
	useAiSettingsMutations,
	useAiSettingsQuery,
	useSchoolDocumentMutations,
	useSchoolDocumentsQuery,
} from "../hooks/use-assistant";
import type { DocumentAudience, DocumentKind } from "../types/assistant.types";

const KIND_LABEL: Record<DocumentKind, string> = {
	handbook: "Handbook",
	fee_policy: "Fee policy",
	syllabus: "Syllabus",
	policy: "Policy",
	other: "Other",
};

const AUDIENCE_LABEL: Record<DocumentAudience, string> = {
	staff: "All staff",
	leadership: "Leadership only",
};

const ROLE_LABEL: Record<string, string> = {
	owner: "Owner",
	principal: "Principal",
	vice_principal: "Vice principal",
	admin: "Administrator",
	teacher: "Teacher",
};

/** Settings · AI assistant: the school's switches, who may use it, and the documents it quotes. */
export function AiSettingsPage() {
	const tenantId = useTenantContext().activeTenant?.id ?? null;
	const settings = useAiSettingsQuery(tenantId);
	const { school, member } = useAiSettingsMutations(tenantId);

	if (settings.isLoading) {
		return (
			<div className="flex h-40 items-center justify-center">
				<Spinner className="size-5" />
			</div>
		);
	}
	if (!settings.data) {
		return (
			<>
				<SettingsHeader title="AI assistant" description="Ask School OS for this school." />
				<SettingsNotice>Only school leadership can change the assistant settings.</SettingsNotice>
			</>
		);
	}
	const data = settings.data;

	return (
		<>
			<SettingsHeader
				title="AI assistant"
				description="Ask School OS answers from your own records and proposes changes you confirm."
			/>
			{!data.configured ? (
				<p className="mb-6 rounded-[12px] border border-[var(--rx-warning)] px-4 py-3 text-[13px] text-dashboard-text-secondary">
					Not set up yet: the AI key is missing on the School OS server. These settings apply as
					soon as it is added.
				</p>
			) : null}

			<SettingsSection title="For the school">
				<SettingsRow
					label="Use the assistant"
					description="Off hides it everywhere; every screen still works."
				>
					<SettingsSwitch
						label="Use the assistant"
						checked={data.aiEnabled}
						disabled={school.isPending}
						onCheckedChange={(aiEnabled) => school.mutate({ aiEnabled })}
					/>
				</SettingsRow>
				<DailyLimitRow
					key={data.dailyLimit ?? "default"}
					value={data.dailyLimit}
					fallback={data.defaultDailyLimit}
					saving={school.isPending}
					onSave={(dailyLimit) => school.mutate({ dailyLimit })}
				/>
			</SettingsSection>

			<SettingsSection
				title="Who can use it"
				description="Staff only. Turn it off for one person without affecting anyone else."
			>
				{data.members.map((person) => (
					<SettingsRow
						key={person.membershipId}
						label={person.name}
						description={`${ROLE_LABEL[person.role] ?? person.role} · ${person.questionsToday} ${person.questionsToday === 1 ? "question" : "questions"} today`}
					>
						<SettingsSwitch
							label={`Assistant for ${person.name}`}
							checked={person.aiEnabled}
							disabled={member.isPending}
							onCheckedChange={(aiEnabled) =>
								member.mutate({ membershipId: person.membershipId, aiEnabled })
							}
						/>
					</SettingsRow>
				))}
			</SettingsSection>

			<DocumentsSection tenantId={tenantId} />
		</>
	);
}

function DailyLimitRow({
	value,
	fallback,
	saving,
	onSave,
}: {
	value: number | null;
	fallback: number;
	saving: boolean;
	onSave: (limit: number | null) => void;
}) {
	const [draft, setDraft] = useState(value === null ? "" : String(value));
	const parsed = draft.trim() === "" ? null : Number(draft);
	const valid = parsed === null || (Number.isInteger(parsed) && parsed >= 1 && parsed <= 10_000);
	return (
		<SettingsRow
			label="Questions per person per day"
			description={`Leave empty for the default of ${fallback}.`}
			htmlFor="ai-daily-limit"
		>
			<Input
				id="ai-daily-limit"
				inputMode="numeric"
				value={draft}
				placeholder={String(fallback)}
				aria-invalid={!valid || undefined}
				onChange={(event) => setDraft(event.target.value)}
				className="w-24"
			/>
			<Button
				variant="secondary"
				size="md"
				disabled={!valid || parsed === value}
				loading={saving}
				onClick={() => onSave(parsed)}
			>
				Save
			</Button>
		</SettingsRow>
	);
}

function DocumentsSection({ tenantId }: { tenantId: string | null }) {
	const documents = useSchoolDocumentsQuery(tenantId);
	const { add, remove } = useSchoolDocumentMutations(tenantId);
	const [title, setTitle] = useState("");
	const [kind, setKind] = useState<DocumentKind>("handbook");
	const [audience, setAudience] = useState<DocumentAudience>("staff");
	const [body, setBody] = useState("");
	const [message, setMessage] = useState<string | null>(null);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		setMessage(null);
		add.mutate(
			{ title: title.trim(), kind, audience, body },
			{
				onSuccess: (result) => {
					setTitle("");
					setBody("");
					setMessage(
						`Added "${result.title}" in ${result.passages} ${result.passages === 1 ? "passage" : "passages"}.`,
					);
				},
				onError: (error) =>
					setMessage(
						error instanceof ApiError ? error.message : "The document could not be added.",
					),
			},
		);
	};

	const loadFile = async (file: File | undefined) => {
		if (!file) return;
		setBody(await file.text());
		if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ""));
	};

	return (
		<SettingsSection
			title="School documents"
			description="The assistant answers rule and policy questions from these, and says which passage it used."
		>
			<ul>
				{(documents.data ?? []).map((document) => (
					<li
						key={document.id}
						className="flex flex-wrap items-center gap-x-4 gap-y-1 border-dashboard-border border-b py-3"
					>
						<div className="min-w-0 flex-1">
							<p className="text-[14px] text-dashboard-text-primary">{document.title}</p>
							<p className="text-[12px] text-dashboard-text-dim">
								{KIND_LABEL[document.kind]} · {AUDIENCE_LABEL[document.audience]} ·{" "}
								{document.passages} {document.passages === 1 ? "passage" : "passages"}
							</p>
						</div>
						<Button
							variant="ghost"
							size="md"
							disabled={remove.isPending}
							onClick={() => remove.mutate(document.id)}
						>
							Remove
						</Button>
					</li>
				))}
				{documents.data?.length === 0 ? (
					<li className="border-dashboard-border border-b py-3 text-[13px] text-dashboard-text-dim">
						No documents yet. Add the handbook or fee policy so staff can ask about them.
					</li>
				) : null}
			</ul>
			<form onSubmit={submit} className="flex flex-col gap-3 py-4" aria-label="Add a document">
				<div className="flex flex-wrap gap-2">
					<Input
						aria-label="Document title"
						placeholder="Title, e.g. Parent handbook 2026"
						value={title}
						maxLength={160}
						onChange={(event) => setTitle(event.target.value)}
						className="min-w-[220px] flex-1"
					/>
					<Select
						aria-label="Kind of document"
						value={kind}
						onChange={(event) => setKind(event.target.value as DocumentKind)}
						className="w-40"
					>
						{Object.entries(KIND_LABEL).map(([value, label]) => (
							<option key={value} value={value}>
								{label}
							</option>
						))}
					</Select>
					<Select
						aria-label="Who may read it"
						value={audience}
						onChange={(event) => setAudience(event.target.value as DocumentAudience)}
						className="w-40"
					>
						{Object.entries(AUDIENCE_LABEL).map(([value, label]) => (
							<option key={value} value={value}>
								{label}
							</option>
						))}
					</Select>
				</div>
				<Textarea
					aria-label="Document text"
					placeholder="Paste the text. Headings like '# Fees' or 'Uniform:' keep passages tidy."
					value={body}
					rows={6}
					onChange={(event) => setBody(event.target.value)}
				/>
				<div className="flex flex-wrap items-center gap-3">
					<Button
						type="submit"
						variant="accent"
						size="md"
						loading={add.isPending}
						disabled={!title.trim() || body.trim().length < 20}
					>
						Add document
					</Button>
					<label className="cursor-pointer text-[13px] text-dashboard-text-secondary underline-offset-2 hover:underline">
						Or load a .txt or .md file
						<input
							type="file"
							accept=".txt,.md,text/plain,text/markdown"
							className="sr-only"
							onChange={(event) => void loadFile(event.target.files?.[0])}
						/>
					</label>
					{message ? (
						<p role="status" className="text-[13px] text-dashboard-text-dim">
							{message}
						</p>
					) : null}
				</div>
			</form>
		</SettingsSection>
	);
}
