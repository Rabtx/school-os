import { Suspense } from "react";
import { AssistantPage } from "@/modules/assistant";

export default function AdminAiPage() {
	return (
		<div className="h-full min-h-0 overflow-hidden">
			<Suspense>
				<AssistantPage />
			</Suspense>
		</div>
	);
}
