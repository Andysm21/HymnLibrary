// A dated JSON copy of every row, for the church to keep off Google.
import { readLibrary } from '$lib/server/store';
import { isAdmin } from '$lib/server/auth';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ cookies }) => {
	if (!isAdmin(cookies)) throw error(403, 'للمشرف فقط');
	const lib = await readLibrary();
	return json(lib, {
		headers: { 'content-disposition': `attachment; filename="hymns-${new Date().toISOString().slice(0, 10)}.json"` }
	});
};
