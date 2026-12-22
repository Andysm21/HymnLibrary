import { configured } from '$lib/server/google';
import {
	readLibrary, addTag, linkTags, unlinkTag, setHymn, setVersion, addPages, deletePage,
	deleteVersion, deleteHymn, type Library, type Kind
} from '$lib/server/store';
import { isAdmin } from '$lib/server/auth';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

const files = (lib: Library, versionId: number, kind: Kind) =>
	lib.pages
		.filter((p) => p.versionId === versionId && p.kind === kind)
		.sort((a, b) => a.position - b.position)
		.map((p) => ({ id: p.fileId, mime: p.mime }));

async function find(id: number) {
	const lib = await readLibrary();
	const hymn = lib.hymns.find((h) => h.id === id);
	if (!hymn) throw error(404, 'الترنيمة غير موجودة');
	return { lib, hymn };
}

export const load: PageServerLoad = async ({ params }) => {
	if (!configured()) throw error(503, 'المكتبة لم تُربط بـ Google بعد');
	const { lib, hymn } = await find(Number(params.id));

	return {
		hymn: { id: hymn.id, name: hymn.name, lyricsBy: hymn.lyricsBy, composedBy: hymn.composedBy },
		versions: lib.versions
			.filter((v) => v.hymnId === hymn.id)
			.map((v) => ({
				id: v.id,
				key: v.key,
				uploader: v.uploader,
				notes: v.notes,
				chords: files(lib, v.id, 'chords'),
				melody: files(lib, v.id, 'melody'),
				slides: files(lib, v.id, 'slides')
			})),
		marks: lib.hymnTags
			.filter((l) => l.hymnId === hymn.id)
			.map((l) => ({
				id: l.tagId,
				name: lib.tags.find((t) => t.id === l.tagId)?.name ?? '',
				approved: l.approved
			}))
			.filter((m) => m.name),
		allTags: lib.tags.map((t) => ({ id: t.id, name: t.name, approved: t.approved }))
	};
};

export const actions: Actions = {
	// Open to everyone: tags wait for approval once go-live mode is on.
	tags: async ({ request, params, cookies }) => {
		const form = await request.formData();
		const chosen = JSON.parse(String(form.get('tags') ?? '[]')) as { id?: number; name: string }[];
		if (!chosen.length) return { ok: true };
		const { lib, hymn } = await find(Number(params.id));
		const approve = isAdmin(cookies) || !lib.requireApproval;
		const ids: number[] = [];
		for (const t of chosen) ids.push(t.id ?? (await addTag(lib, t.name, approve)));
		await linkTags(lib, hymn.id, ids, String(form.get('by') ?? '').trim(), approve);
		return { ok: true, waiting: !approve };
	},

	untag: async ({ request, params, cookies }) => {
		if (!isAdmin(cookies)) return fail(403, { message: 'admin' });
		const tagId = Number((await request.formData()).get('tagId'));
		const { lib, hymn } = await find(Number(params.id));
		const link = lib.hymnTags.find((l) => l.hymnId === hymn.id && l.tagId === tagId);
		if (link) await unlinkTag(link);
		return { ok: true };
	},

	details: async ({ request, params, cookies }) => {
		if (!isAdmin(cookies)) return fail(403, { message: 'admin' });
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim();
		if (!name) return fail(400, { message: 'name' });
		const { hymn } = await find(Number(params.id));
		await setHymn({
			...hymn,
			name,
			lyricsBy: String(form.get('lyricsBy') ?? '').trim(),
			composedBy: String(form.get('composedBy') ?? '').trim()
		});
		return { ok: true };
	},

	// Scale, credit and notes for one version.
	version: async ({ request, params, cookies }) => {
		if (!isAdmin(cookies)) return fail(403, { message: 'admin' });
		const form = await request.formData();
		const { lib } = await find(Number(params.id));
		const version = lib.versions.find((v) => v.id === Number(form.get('versionId')));
		if (!version) return fail(404, { message: 'version' });
		await setVersion(
			version,
			String(form.get('key') ?? version.key).trim(),
			String(form.get('uploader') ?? version.uploader).trim(),
			String(form.get('notes') ?? version.notes).trim()
		);
		return { ok: true };
	},

	// More sheets, melody pages or slides for a version that already exists.
	addFiles: async ({ request, params, cookies }) => {
		if (!isAdmin(cookies)) return fail(403, { message: 'admin' });
		const form = await request.formData();
		const files = JSON.parse(String(form.get('files') ?? '[]')) as { id: string; kind: Kind; mime: string }[];
		if (!files.length) return fail(400, { message: 'files' });
		const { lib } = await find(Number(params.id));
		const version = lib.versions.find((v) => v.id === Number(form.get('versionId')));
		if (!version) return fail(404, { message: 'version' });
		await addPages(lib, version.id, files.map((f) => ({ fileId: f.id, kind: f.kind, mime: f.mime })));
		return { ok: true };
	},

	dropPage: async ({ request, params, cookies }) => {
		if (!isAdmin(cookies)) return fail(403, { message: 'admin' });
		const fileId = String((await request.formData()).get('fileId'));
		const { lib } = await find(Number(params.id));
		const page = lib.pages.find((p) => p.fileId === fileId);
		if (page) await deletePage(page);
		return { ok: true };
	},

	dropVersion: async ({ request, params, cookies }) => {
		if (!isAdmin(cookies)) return fail(403, { message: 'admin' });
		const versionId = Number((await request.formData()).get('versionId'));
		const { lib } = await find(Number(params.id));
		const version = lib.versions.find((v) => v.id === versionId);
		if (version) await deleteVersion(lib, version);
		return { ok: true };
	},

	dropHymn: async ({ params, cookies }) => {
		if (!isAdmin(cookies)) return fail(403, { message: 'admin' });
		const { lib, hymn } = await find(Number(params.id));
		await deleteHymn(lib, hymn);
		redirect(303, '/');
	}
};
