"use client";

import { SelectField } from "@school-os/ui/components/select-field";
import { Spinner } from "@school-os/ui/components/spinner";
import { ConsentSection } from "@/modules/consent";
import { useTenantContext } from "@/modules/tenants";
import { useOrganizationSettings } from "../hooks/use-organization-settings";
import {
	SETTINGS_CONTROL,
	SettingsHeader,
	SettingsNotice,
	SettingsRow,
	SettingsSection,
	SettingsSwitch,
} from "./settings-parts";

const MEDICAL_ACCESS = [
	{ value: "leadership", label: "School leadership" },
	{ value: "leadership_and_class_teacher", label: "Leadership and the class teacher" },
];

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
				<>
					<ConsentSection
						tenantId={activeTenant.id}
						canWrite={canWrite}
						requireConsent={config.communicationPolicy.requireConsent}
						onRequireConsentChange={(requireConsent) =>
							save({ communicationPolicy: { requireConsent } })
						}
					/>
					<SettingsSection title="Medical notes" description="The most private thing we keep.">
						<SettingsRow label="Who can open them" htmlFor="medical-access">
							<SelectField
								id="medical-access"
								value={config.settings.medicalAccess}
								disabled={!canWrite}
								onValueChange={(value) =>
									value &&
									save({
										settings: { medicalAccess: value as typeof config.settings.medicalAccess },
									})
								}
								items={MEDICAL_ACCESS}
								className={SETTINGS_CONTROL}
							/>
						</SettingsRow>
						<SettingsRow label="Tell the family after someone looks">
							<SettingsSwitch
								label="Tell the family after someone looks"
								checked={config.settings.notifyFamilyOnMedicalAccess}
								disabled={!canWrite}
								onCheckedChange={(notifyFamilyOnMedicalAccess) =>
									save({ settings: { notifyFamilyOnMedicalAccess } })
								}
							/>
						</SettingsRow>
						<SettingsRow label="Log every time" description="Cannot be turned off">
							<SettingsSwitch
								label="Log every time"
								checked
								disabled
								onCheckedChange={() => undefined}
							/>
						</SettingsRow>
					</SettingsSection>
				</>
			)}
		</>
	);
}
