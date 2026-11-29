"use client";

import { Spinner } from "@school-os/ui/components/spinner";
import { ConsentSection } from "@/modules/consent";
import { useTenantContext } from "@/modules/tenants";
import { useOrganizationSettings } from "../hooks/use-organization-settings";
import { SettingsHeader, SettingsNotice } from "./settings-parts";

/** Figma "Settings · Privacy and consent" (`232:144456`). */
export function PrivacySettings() {
	const { config, loading, canRead, canWrite, save } = useOrganizationSettings();
	const { activeTenant } = useTenantContext();

	return (
		<>
			<SettingsHeader
				title="Privacy and consent"
				description="What families agreed to, and who can see private things."
			/>
			{loading ? (
				<div className="flex h-40 items-center justify-center">
					<Spinner className="size-5" />
				</div>
			) : !canRead || !config || !activeTenant ? (
				<SettingsNotice>You do not have access to privacy settings.</SettingsNotice>
			) : (
				<ConsentSection
					tenantId={activeTenant.id}
					canWrite={canWrite}
					requireConsent={config.communicationPolicy.requireConsent}
					onRequireConsentChange={(requireConsent) =>
						save({ communicationPolicy: { requireConsent } })
					}
				/>
			)}
		</>
	);
}
