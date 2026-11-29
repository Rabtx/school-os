import { Alert, AlertDescription, AlertTitle } from "@school-os/ui/components/alert";
import { Button } from "@school-os/ui/components/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@school-os/ui/components/field";
import { Input } from "@school-os/ui/components/input";
import { Spinner } from "@school-os/ui/components/spinner";

/**
 * Parents sign in with the mobile number their school has for them: first the number, then the
 * six-digit code sent to it by SMS.
 */
export function PhoneSignInForm({
	phone,
	code,
	codeSent,
	developmentCode,
	pending,
	onPhoneChange,
	onCodeChange,
	onSendCode,
	onVerify,
	onBack,
}: {
	phone: string;
	code: string;
	codeSent: boolean;
	developmentCode: string | null;
	pending: boolean;
	onPhoneChange: (value: string) => void;
	onCodeChange: (value: string) => void;
	onSendCode: (event: React.FormEvent) => void;
	onVerify: (event: React.FormEvent) => void;
	onBack: () => void;
}) {
	return (
		<form onSubmit={codeSent ? onVerify : onSendCode}>
			<FieldGroup>
				<Field>
					<FieldLabel htmlFor="phone-number">Mobile number</FieldLabel>
					<Input
						id="phone-number"
						type="tel"
						inputMode="tel"
						value={phone}
						onChange={(event) => onPhoneChange(event.target.value)}
						autoComplete="tel"
						placeholder="0300 1234567"
						readOnly={codeSent}
						required
					/>
					<FieldDescription>The number your child&apos;s school has for you.</FieldDescription>
				</Field>
				{codeSent ? (
					<>
						{developmentCode ? (
							<Alert>
								<AlertTitle>Development code</AlertTitle>
								<AlertDescription className="font-mono text-base">
									{developmentCode}
								</AlertDescription>
							</Alert>
						) : null}
						<Field>
							<FieldLabel htmlFor="phone-code">Code from the SMS</FieldLabel>
							<Input
								id="phone-code"
								value={code}
								onChange={(event) => onCodeChange(event.target.value.replace(/\D/g, ""))}
								autoComplete="one-time-code"
								inputMode="numeric"
								maxLength={6}
								placeholder="123456"
								required
							/>
						</Field>
					</>
				) : null}
				<Button type="submit" disabled={pending}>
					{pending ? <Spinner data-icon="inline-start" /> : null}
					{codeSent ? "Sign in" : "Send me a code"}
				</Button>
				<Button type="button" variant="ghost" onClick={onBack}>
					{codeSent ? "Use a different number" : "Back"}
				</Button>
			</FieldGroup>
		</form>
	);
}
