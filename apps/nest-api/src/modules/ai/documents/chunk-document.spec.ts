import { describe, expect, it } from 'vitest';

import { chunkDocument } from './chunk-document';

describe('chunkDocument', () => {
	it('keeps passages under their heading', () => {
		const chunks = chunkDocument(
			'# Fees\n\nFees are due by the 10th.\n\nA late fee of Rs 500 applies.\n\n## Uniform\n\nWhite shirt on Monday.',
		);
		expect(chunks).toEqual([
			{ heading: 'Fees', content: 'Fees are due by the 10th.\n\nA late fee of Rs 500 applies.' },
			{ heading: 'Uniform', content: 'White shirt on Monday.' },
		]);
	});

	it('treats a short line ending in a colon as a heading', () => {
		expect(chunkDocument('Leave policy:\n\nApply two days ahead.')).toEqual([
			{ heading: 'Leave policy', content: 'Apply two days ahead.' },
		]);
	});

	it('splits long text into passages of about a paragraph', () => {
		const sentence = 'Students must arrive before the bell rings at eight. ';
		const chunks = chunkDocument(sentence.repeat(60));
		expect(chunks.length).toBeGreaterThan(2);
		for (const chunk of chunks) expect(chunk.content.length).toBeLessThanOrEqual(1000);
	});
});
