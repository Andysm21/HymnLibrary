import { configured } from '$lib/server/google';
import { readLibrary, addHymn, addVersion, addPages, addTag, linkTags } from '$lib/server/store';
import { isAdmin } from '$lib/server/auth';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	if (!configured()) return { ready: false as const, hymns: [], tags: [] };
	const lib = await readLibrary();
	return {
		ready: true as const,
		hymns: lib.hymns.map((h) => ({ id: h.id, name: h.name })),
		tags: lib.tags.map((t) => ({ id: t.id, name: t.name, approved: t.approved }))
	};
};

export const actions: Actions = {
	default: async ({ request, cookies }) => {
		const form = await request.formData();
		const text = (k: string) => String(form.get(k) ?? '').trim();
		const admin = isAdmin(cookies);

		const name = text('name');
		const files = JSON.parse(text('files') || '[]') as { id: string; kind: 'chords' | 'melody' }[];
		const tags = JSON.parse(text('tags') || '[]') as { id?: number; name: string }[];
		if (!name) return fail(400, { message: 'اكتب اسم الترنيمة' });
		if (!files.length) return fail(400, { message: 'أضف ورقة واحدة على الأقل' });

		const lib = await readLibrary();
		const approve = admin || !lib.requireApproval;

		const existing = Number(text('hymnId')) || 0;
		const hymnId = existing || (await addHymn(lib, name, text('lyricsBy'), text('composedBy')));

		const versionId = await addVersion(lib, {
			hymnId,
			key: text('key'),
			uploader: text('uploader'),
			notes: text('notes'),
			thumb: text('thumb')
		});
		await addPages(lib, versionId, files.map((f) => ({ fileId: f.id, kind: f.kind })));

		const ids: number[] = [];
		for (const t of tags) ids.push(t.id ?? (await addTag(lib, t.name, approve)));
		if (ids.length) await linkTags(lib, hymnId, ids, text('uploader'), approve);

		redirect(303, `/hymn/${hymnId}`);
	}
};
