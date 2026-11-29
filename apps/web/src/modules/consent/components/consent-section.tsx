"use client";

import { Button } from "@rabtx/ui/button";
import { useToast } from "@school-os/ui/components/toaster";
import {
	SettingsRow,
	SettingsSection,
	SettingsSwitch,
} from "@/modules/settings/components/settings-parts";
import { useConsentSummaryQuery, useSendConsentLinkMutation } from "../hooks/use-consent";

function sentOn(iso: string | null): string {
	if (!iso) return "no reminder sent yet";
	const label = new Date(iso).toLocaleDateString(undefined, {
		weekday: "short",
		day: "numeric",
		month: "short",
	});
	return `last reminder sent ${label}`;
}

/**
 * Settings · Privacy & consent, the Consent section (Figma `232:144456`): how many families agreed
 * to WhatsApp, the link for those who have not answered, and whether to ask before messaging.
 */
export function ConsentSection({
	tenantId,
	canWrite,
	requireConsent,
	onRequireConsentChange,
}: {
	tenantId: string;
	canWrite: boolean;
	requireConsent: boolean;
	onRequireConsentChange: (value: boolean) => void;
}) {
	const toast = useToast();
	const summary = useConsentSummaryQuery(tenantId, canWrite);
	const sendLink = useSendConsentLinkMutation(tenantId);
	const data = summary.data;

	async function send() {
		try {
			const result = await sendLink.mutateAsync();
			toast.show({
				title:
					result.sent === 1 ? "Link sent to 1 guardian" : `Link sent to ${result.sent} guardians`,
				status: "success",
			});
		} catch (error) {
			toast.show({
				title: "Link not sent",
				description: error instanceof Error ? error.message : "Try again in a moment.",
				status: "error",
			});
		}
	}

	return (
		<>
			{data && requireConsent && data.pending > 0 ? (
				<div className="mb-6 flex flex-wrap items-center gap-3 rounded-[12px] border border-[var(--rx-accent)] bg-[color-mix(in_oklab,var(--rx-accent)_10%,transparent)] px-4 py-3 text-[14px] text-dashboard-text-primary">
					<p className="min-w-0 flex-1">
						{data.pending === 1 ? "1 guardian has" : `${data.pending} guardians have`} not given
						consent. School OS will not message them on WhatsApp until they do.
					</p>
					{canWrite ? (
						<Button
							variant="accent"
							size="md"
							loading={sendLink.isPending}
							onClick={() => void send()}
						>
							Send the link
						</Button>
					) : null}
				</div>
			) : null}
			<SettingsSection title="Consent" description="Needed before we message a family.">
				<SettingsRow
					label={
						data ? `${data.optedIn} of ${data.total} guardians opted in` : "Guardians opted in"
					}
					description={
						data
							? `${data.pending} pending${data.declined ? ` · ${data.declined} said no` : ""} · ${sentOn(data.consentLinkSentAt)}`
							: "Loading…"
					}
				>
					{canWrite ? (
						<Button
							variant="secondary"
							size="md"
							loading={sendLink.isPending}
							disabled={!data || data.pending === 0}
							onClick={() => void send()}
						>
							Send consent link
						</Button>
					) : null}
				</SettingsRow>
				<SettingsRow
					label="Ask before messaging"
					description="Off messages every family with a number, whether or not they agreed"
				>
					<SettingsSwitch
						label="Ask before messaging"
						checked={requireConsent}
						disabled={!canWrite}
						onCheckedChange={onRequireConsentChange}
					/>
				</SettingsRow>
			</SettingsSection>
		</>
	);
}
