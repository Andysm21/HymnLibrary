export const KEYS = [
	'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
	'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'
];

// Same rules as normalize_ar() in the database.
export const norm = (s: string) =>
	s.toLowerCase()
		.replace(/[أإآ]/g, 'ا')
		.replace(/ى/g, 'ي')
		.replace(/ة/g, 'ه')
		// Common spelling variants: عدرا = عذراء, كتير = كثير, ضلمة = ظلمة
		.replace(/ذ/g, 'د')
		.replace(/ث/g, 'س')
		.replace(/ظ/g, 'ض')
		.replace(/[ؤئ]/g, 'ء')
		.replace(/[ءـً-ْ\s]/g, '');

// Resize + recompress a photo in the browser so uploads stay small (~200-400KB).
export async function compress(file: File, max: number, quality: number): Promise<Blob> {
	const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
	const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
	const c = document.createElement('canvas');
	c.width = Math.round(bmp.width * s);
	c.height = Math.round(bmp.height * s);
	const ctx = c.getContext('2d')!;
	ctx.fillStyle = '#fff';
	ctx.fillRect(0, 0, c.width, c.height);
	ctx.drawImage(bmp, 0, 0, c.width, c.height);
	return new Promise((res, rej) =>
		c.toBlob((b) => (b ? res(b) : rej(new Error('compress failed'))), 'image/jpeg', quality)
	);
}
