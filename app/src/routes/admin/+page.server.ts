import { configured } from '$lib/server/google';
import {
	readLibrary, addTag, setTagApproved, deleteTag, mergeTags, setLinkApproved, unlinkTag,
	setVersionKey, setRequireApproval, mergeHymns, deleteVersion, type Library
} from '$lib/server/store';
import { isAdmin, signIn, signOut } from '$lib/server/auth';
import { similarity } from '$lib/text';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

// Every branch returns the same shape, so the page never guards for missing fields.
const blank = {
	requireApproval: false,
	counts: { hymns: 0, versions: 0, pages: 0, tags: 0 },
	noKey: [] as { id: number; hymnId: number; hymn: string; uploader: string }[],
	pendingLinks: [] as { hymnId: number; hymn: string; tagId: number; tag: string; by: string }[],
	pendingTags: [] as { id: number; name: string }[],
	tags: [] as { id: number; name: string }[],
	twins: [] as { keep: number; keepName: string; drop: number; dropName: string }[],
	recent: [] as { id: number; hymnId: number; hymn: string; key: string; by: string; when: string }[]
};

export const load: PageServerLoad = async ({ cookies }) => {
	if (!isAdmin(cookies)) return { ...blank, ready: configured(), signedIn: false };
	if (!configured()) return { ...blank, ready: false, signedIn: true };

	const lib = await readLibrary();
	const hymnName = (id: number) => lib.hymns.find((h) => h.id === id)?.name ?? '';
	const tagName = (id: number) => lib.tags.find((t) => t.id === id)?.name ?? '';

	// Hymns whose names are near-identical: probably the same hymn twice.
	const twins: { keep: number; keepName: string; drop: number; dropName: string }[] = [];
	for (let i = 0; i < lib.hymns.length; i++)
		for (let j = i + 1; j < lib.hymns.length; j++)
			if (similarity(lib.hymns[i].name, lib.hymns[j].name) > 0.72)
				twins.push({
					keep: lib.hymns[i].id, keepName: lib.hymns[i].name,
					drop: lib.hymns[j].id, dropName: lib.hymns[j].name
				});

	return {
		...blank,
		ready: true,
		signedIn: true,
		requireApproval: lib.requireApproval,
		counts: { hymns: lib.hymns.length, versions: lib.versions.length, pages: lib.pages.length, tags: lib.tags.length },
		noKey: lib.versions
			.filter((v) => !v.key)
			.map((v) => ({ id: v.id, hymnId: v.hymnId, hymn: hymnName(v.hymnId), uploader: v.uploader })),
		pendingLinks: lib.hymnTags
			.filter((l) => !l.approved)
			.map((l) => ({ hymnId: l.hymnId, hymn: hymnName(l.hymnId), tagId: l.tagId, tag: tagName(l.tagId), by: l.addedBy })),
		pendingTags: lib.tags.filter((t) => !t.approved).map((t) => ({ id: t.id, name: t.name })),
		tags: lib.tags.filter((t) => t.approved).map((t) => ({ id: t.id, name: t.name })),
		twins: twins.slice(0, 20),
		recent: lib.versions
			.slice()
			.sort((a, b) => b.created.localeCompare(a.created))
			.slice(0, 12)
			.map((v) => ({ id: v.id, hymnId: v.hymnId, hymn: hymnName(v.hymnId), key: v.key, by: v.uploader, when: v.created.slice(0, 10) }))
	};
};

const guard = async (cookies: Parameters<typeof isAdmin>[0], run: (lib: Library) => Promise<unknown>) => {
	if (!isAdmin(cookies)) return fail(403, { message: 'للمشرف فقط' });
	await run(await readLibrary());
	return { ok: true };
};

export const actions: Actions = {
	login: async ({ request, cookies }) => {
		const form = await request.formData();
		const user = String(form.get('user') ?? '');
		const pass = String(form.get('password') ?? '');
		if (!signIn(cookies, user, pass)) return fail(401, { message: 'اسم المستخدم أو كلمة السر غير صحيحة' });
		return { ok: true };
	},
	logout: ({ cookies }) => {
		signOut(cookies);
		redirect(303, '/');
	},

	key: async ({ request, cookies }) => {
		const form = await request.formData();
		return guard(cookies, async (lib) => {
			const v = lib.versions.find((x) => x.id === Number(form.get('versionId')));
			if (v) await setVersionKey(v, String(form.get('key') ?? ''));
		});
	},

	approveLink: async ({ request, cookies }) => {
		const form = await request.formData();
		return guard(cookies, async (lib) => {
			const l = lib.hymnTags.find((x) => x.hymnId === Number(form.get('hymnId')) && x.tagId === Number(form.get('tagId')));
			if (l) await setLinkApproved(l);
		});
	},
	rejectLink: async ({ request, cookies }) => {
		const form = await request.formData();
		return guard(cookies, async (lib) => {
			const l = lib.hymnTags.find((x) => x.hymnId === Number(form.get('hymnId')) && x.tagId === Number(form.get('tagId')));
			if (l) await unlinkTag(l);
		});
	},

	newTag: async ({ request, cookies }) => {
		const name = String((await request.formData()).get('name') ?? '').trim();
		return guard(cookies, async (lib) => name && addTag(lib, name, true));
	},
	approveTag: async ({ request, cookies }) => {
		const id = Number((await request.formData()).get('tagId'));
		return guard(cookies, async (lib) => {
			const t = lib.tags.find((x) => x.id === id);
			if (t) await setTagApproved(t, true);
		});
	},
	dropTag: async ({ request, cookies }) => {
		const id = Number((await request.formData()).get('tagId'));
		return guard(cookies, async (lib) => {
			const t = lib.tags.find((x) => x.id === id);
			if (t) await deleteTag(lib, t);
		});
	},
	mergeTag: async ({ request, cookies }) => {
		const form = await request.formData();
		return guard(cookies, async (lib) => {
			const keep = lib.tags.find((x) => x.id === Number(form.get('keep')));
			const drop = lib.tags.find((x) => x.id === Number(form.get('drop')));
			if (keep && drop && keep.id !== drop.id) await mergeTags(lib, keep, drop);
		});
	},

	mergeHymn: async ({ request, cookies }) => {
		const form = await request.formData();
		return guard(cookies, async (lib) => {
			const keep = lib.hymns.find((x) => x.id === Number(form.get('keep')));
			const drop = lib.hymns.find((x) => x.id === Number(form.get('drop')));
			if (keep && drop && keep.id !== drop.id) await mergeHymns(lib, keep, drop);
		});
	},

	dropVersion: async ({ request, cookies }) => {
		const id = Number((await request.formData()).get('versionId'));
		return guard(cookies, async (lib) => {
			const v = lib.versions.find((x) => x.id === id);
			if (v) await deleteVersion(lib, v);
		});
	},

	approvalMode: async ({ request, cookies }) => {
		const on = String((await request.formData()).get('on')) === 'true';
		return guard(cookies, () => setRequireApproval(on));
	}
};
