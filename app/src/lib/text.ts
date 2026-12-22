export const KEYS = [
	'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
	'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'
];

/** Folds the Arabic spellings people actually mix up, so عدرا matches العذراء. */
export const normalize = (s: string) =>
	(s ?? '')
		.toLowerCase()
		.replace(/[أإآ]/g, 'ا')
		.replace(/ى/g, 'ي')
		.replace(/ة/g, 'ه')
		.replace(/ذ/g, 'د')
		.replace(/ث/g, 'س')
		.replace(/ظ/g, 'ض')
		.replace(/[ؤئ]/g, 'ء')
		.replace(/[ءـً-ْ\s]/g, '');

/** 0-1 similarity on normalized text, for "did you mean" prompts. */
export function similarity(a: string, b: string): number {
	const x = normalize(a), y = normalize(b);
	if (!x || !y) return 0;
	if (x === y) return 1;
	const d: number[][] = [[...Array(y.length + 1).keys()]];
	for (let i = 1; i <= x.length; i++) {
		d[i] = [i];
		for (let j = 1; j <= y.length; j++)
			d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
	}
	return 1 - d[x.length][y.length] / Math.max(x.length, y.length);
}
