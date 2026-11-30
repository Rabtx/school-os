/** About a paragraph or two: long enough to answer from, short enough to quote. */
const TARGET_CHARS = 900;

export type DocumentChunk = { heading: string | null; content: string };

/**
 * Splits a document into passages under their nearest heading. Headings are Markdown `#` lines or
 * short lines ending in a colon; passages break at blank lines and stay near `TARGET_CHARS`.
 */
export function chunkDocument(body: string): DocumentChunk[] {
	const chunks: DocumentChunk[] = [];
	let heading: string | null = null;
	let paragraphs: string[] = [];
	let size = 0;

	const flush = () => {
		const content = paragraphs.join('\n\n').trim();
		if (content) chunks.push({ heading, content });
		paragraphs = [];
		size = 0;
	};

	const blocks = body.replace(/\r\n?/g, '\n').split(/\n{2,}/);
	for (const raw of blocks) {
		const block = raw.trim();
		if (!block) continue;
		const lines = block.split('\n');
		const first = lines[0]?.trim() ?? '';
		const isHeading =
			/^#{1,6}\s+/.test(first) || (first.length <= 80 && first.endsWith(':') && lines.length === 1);
		if (isHeading) {
			flush();
			heading = first
				.replace(/^#{1,6}\s+/, '')
				.replace(/:$/, '')
				.slice(0, 200);
			const rest = lines.slice(1).join('\n').trim();
			if (rest) {
				paragraphs.push(rest);
				size += rest.length;
			}
			continue;
		}
		for (const piece of splitLong(block)) {
			if (size > 0 && size + piece.length > TARGET_CHARS) flush();
			paragraphs.push(piece);
			size += piece.length;
		}
	}
	flush();
	return chunks;
}

/** A paragraph longer than a passage is cut at sentence ends. */
function splitLong(paragraph: string): string[] {
	if (paragraph.length <= TARGET_CHARS * 1.5) return [paragraph];
	const sentences = paragraph.match(/[^.!?۔]+[.!?۔]+\s*|[^.!?۔]+$/g) ?? [paragraph];
	const pieces: string[] = [];
	let current = '';
	for (const sentence of sentences) {
		if (current && current.length + sentence.length > TARGET_CHARS) {
			pieces.push(current.trim());
			current = '';
		}
		current += sentence;
	}
	if (current.trim()) pieces.push(current.trim());
	return pieces;
}
