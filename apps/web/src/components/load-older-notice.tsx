import { Button } from "@rabtx/ui/button";

type LoadOlderNoticeProps = {
	/** What the list holds, in the plural: "homework", "tests". */
	noun: string;
	loading: boolean;
	onLoad: () => void;
};

/** Lists load the newest rows first; this asks for the next, older page. */
export function LoadOlderNotice({ noun, loading, onLoad }: LoadOlderNoticeProps) {
	return (
		<div className="flex items-center justify-between gap-3 rounded-(--rx-r-box) border border-(--rx-border) px-4 py-2.5 text-[13px]/5 text-(--rx-text-secondary)">
			<span>Showing the newest {noun}. Older ones are not loaded yet.</span>
			<Button variant="secondary" size="md" loading={loading} onClick={onLoad}>
				Load older
			</Button>
		</div>
	);
}
