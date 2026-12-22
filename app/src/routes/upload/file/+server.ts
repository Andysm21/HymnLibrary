// One file per request: keeps each upload well under the serverless body limit
// and lets the page show real progress.
import { driveUpload } from '$lib/server/google';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const EXTENSIONS: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'application/pdf': 'pdf',
	'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
	'application/vnd.ms-powerpoint': 'ppt'
};
const MAX = 25 * 1024 * 1024;

export const POST: RequestHandler = async ({ request, url }) => {
	const mime = (request.headers.get('content-type') ?? '').split(';')[0].trim();
	const ext = EXTENSIONS[mime];
	if (!ext) throw error(415, 'Images, PDF or PowerPoint only');
	const bytes = await request.arrayBuffer();
	if (!bytes.byteLength) throw error(400, 'Empty file');
	if (bytes.byteLength > MAX) throw error(413, 'File is too large (25 MB max)');

	const name = `${(url.searchParams.get('name') ?? 'sheet').slice(0, 60)}.${ext}`;
	return json({ id: await driveUpload(name, mime, bytes) });
};
