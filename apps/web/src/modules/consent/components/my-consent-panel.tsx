"use client";

import { Switch } from "@school-os/ui/components/switch";
import { useToast } from "@school-os/ui/components/toaster";
import { useMyConsentQuery, useUpdateMyConsentMutation } from "../hooks/use-consent";
import type { ConsentChannel } from "../types/consent.types";

const CHANNELS: { channel: ConsentChannel; label: string; description: string }[] = [
	{
		channel: "whatsapp",
		label: "WhatsApp",
		description: "Absence alerts, notices and replies from the school",
	},
	{ channel: "sms", label: "SMS", description: "When a WhatsApp message is not read in time" },
];

/** A parent says yes or no to hearing from the school outside the app. */
export function MyConsentPanel({ tenantId }: { tenantId: string }) {
	const toast = useToast();
	const mine = useMyConsentQuery(tenantId);
	const update = useUpdateMyConsentMutation(tenantId);
	if (!mine.data || mine.data.guardianRecords === 0) return null;
	const unanswered = mine.data.whatsapp === null;

	return (
		<section
			aria-labelledby="my-consent-title"
			className="mb-6 rounded-[12px] border border-dashboard-border bg-dashboard-surface px-4 py-3"
		>
			<h2 id="my-consent-title" className="font-medium text-[15px] text-dashboard-text-primary">
				Messages from the school
			</h2>
			<p className="text-[13px] text-dashboard-text-dim">
				{unanswered
					? "The school asks before messaging you outside the app. Say yes to get absence alerts and notices on WhatsApp."
					: "You can change this at any time."}
			</p>
			<ul className="mt-2">
				{CHANNELS.map((item) => (
					<li
						key={item.channel}
						className="flex items-center gap-4 border-dashboard-border border-t py-2.5 first:border-0"
					>
						<div className="min-w-0 flex-1">
							<p className="font-medium text-[14px] text-dashboard-text-primary">{item.label}</p>
							<p className="text-[13px] text-dashboard-text-dim">{item.description}</p>
						</div>
						<Switch
							aria-label={`Messages on ${item.label}`}
							checked={mine.data?.[item.channel] === true}
							disabled={update.isPending}
							className="data-checked:bg-[var(--rx-accent)]"
							onCheckedChange={(granted) =>
								update.mutate(
									{ channel: item.channel, granted },
									{
										onError: (error) =>
											toast.show({
												title: "Not saved",
												description: error instanceof Error ? error.message : "Try again.",
												status: "error",
											}),
									},
								)
							}
						/>
					</li>
				))}
			</ul>
		</section>
	);
}
