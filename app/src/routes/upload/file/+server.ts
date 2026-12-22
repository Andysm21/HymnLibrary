// One file per request: keeps each upload well under the serverless body limit
// and lets the page show real progress.
import { driveUpload } from '$lib/server/google';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX = 8 * 1024 * 1024;

export const POST: RequestHandler = async ({ request, url }) => {
	const mime = request.headers.get('content-type') ?? '';
	if (!ALLOWED.includes(mime)) throw error(415, 'صور أو PDF فقط');
	const bytes = await request.arrayBuffer();
	if (!bytes.byteLength) throw error(400, 'ملف فارغ');
	if (bytes.byteLength > MAX) throw error(413, 'الملف كبير جداً');

	const ext = mime === 'application/pdf' ? 'pdf' : mime.split('/')[1];
	const name = `${(url.searchParams.get('name') ?? 'sheet').slice(0, 60)}.${ext}`;
	return json({ id: await driveUpload(name, mime, bytes) });
};
