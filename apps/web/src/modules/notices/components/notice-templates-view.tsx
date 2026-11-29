"use client";

import { useToast } from "@school-os/ui/components/toaster";
import { ErrorState, useConfirm } from "@/components/states";
import { useNoticeMutations, useNoticeTemplatesQuery } from "../hooks/use-notices";

/**
 * Notices · Templates (Figma `295:159986`, Templates tab): notices the school writes often. New
 * notice offers them as a starting point; saving one is "Save as template" in the composer.
 */
export function NoticeTemplatesView({ tenantId }: { tenantId: string }) {
	const toast = useToast();
	const confirm = useConfirm();
	const templates = useNoticeTemplatesQuery(tenantId);
	const mutations = useNoticeMutations(tenantId);

	async function remove(id: string, name: string) {
		if (!(await confirm({ title: `Remove ${name}?`, confirmLabel: "Remove template" }))) return;
		try {
			await mutations.deleteTemplate.mutateAsync(id);
			void templates.refetch();
			toast.show({ title: "Template removed", status: "success" });
		} catch (error) {
			toast.show({
				title: "Not removed",
				description: error instanceof Error ? error.message : undefined,
				status: "error",
			});
		}
	}

	if (templates.error) {
		return <ErrorState error={templates.error} onRetry={() => void templates.refetch()} />;
	}
	const rows = templates.data?.templates ?? [];
	if (templates.data && rows.length === 0) {
		return (
			<div className="px-6 py-14 text-center">
				<p className="font-medium text-[14px] text-dashboard-text-primary">No templates yet</p>
				<p className="mt-1 text-[13px] text-dashboard-text-dim">
					Write a notice and choose Save as template. It shows up in New notice next time.
				</p>
			</div>
		);
	}
	return (
		<ul className="divide-y divide-dashboard-border">
			{rows.map((template) => (
				<li key={template.id} className="flex items-start gap-4 px-4 py-3 sm:px-6">
					<div className="min-w-0 flex-1">
						<p className="font-medium text-[14px] text-dashboard-text-primary">{template.name}</p>
						<p className="mt-0.5 line-clamp-2 text-[13px] text-dashboard-text-dim">
							{template.body}
						</p>
					</div>
					<button
						type="button"
						onClick={() => void remove(template.id, template.name)}
						className="inline-flex h-8 shrink-0 items-center rounded-[6px] px-3 text-[13px] text-dashboard-text-dim hover:bg-dashboard-hover hover:text-[var(--rx-danger)]"
					>
						Remove
					</button>
				</li>
			))}
		</ul>
	);
}
