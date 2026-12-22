/** Shrinks a photo in the browser so a phone upload is a few hundred KB, not several MB. */
export async function shrink(file: File, maxSide: number, quality: number): Promise<Blob> {
	const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
	const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(bitmap.width * scale);
	canvas.height = Math.round(bitmap.height * scale);
	const ctx = canvas.getContext('2d')!;
	ctx.fillStyle = '#fff';
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	return new Promise((ok, no) =>
		canvas.toBlob((b) => (b ? ok(b) : no(new Error('could not read the photo'))), 'image/jpeg', quality)
	);
}
