// Serves one Drive file through our own domain, so sheets load reliably
// and the Drive folder itself never has to be public.
// Add ?dl=1 to download it instead of viewing it, and &name= to name the saved file.
import { driveStream } from '$lib/server/google';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const safe = (name: string) => name.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80) || 'hymn';

export const GET: RequestHandler = async ({ params, url }) => {
	if (!/^[A-Za-z0-9_-]{10,}$/.test(params.id)) throw error(400, 'bad file id');
	let upstream: Response;
	try {
		upstream = await driveStream(params.id);
	} catch {
		throw error(404, 'file not found');
	}

	const type = upstream.headers.get('content-type') ?? 'application/octet-stream';
	const headers = new Headers({
		'content-type': type,
		// File contents never change once uploaded, so cache hard.
		'cache-control': 'public, max-age=31536000, immutable'
	});
	if (url.searchParams.has('dl')) {
		const ext = type.includes('pdf') ? 'pdf' : type.includes('presentation') ? 'pptx' : type.split('/')[1] || 'jpg';
		headers.set('content-disposition', `attachment; filename="${safe(url.searchParams.get('name') ?? '')}.${ext}"`);
	}
	return new Response(upstream.body, { headers });
};
