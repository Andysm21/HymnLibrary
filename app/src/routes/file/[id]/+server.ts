// Serves one Drive file through our own domain, so sheets load reliably
// and the Drive folder itself never has to be public.
import { driveStream } from '$lib/server/google';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	if (!/^[A-Za-z0-9_-]{10,}$/.test(params.id)) throw error(400, 'bad file id');
	let upstream: Response;
	try {
		upstream = await driveStream(params.id);
	} catch {
		throw error(404, 'file not found');
	}
	return new Response(upstream.body, {
		headers: {
			'content-type': upstream.headers.get('content-type') ?? 'application/octet-stream',
			// File contents never change once uploaded, so cache hard.
			'cache-control': 'public, max-age=31536000, immutable'
		}
	});
};
