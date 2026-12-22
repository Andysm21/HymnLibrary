import { configured } from '$lib/server/google';
import { readLibrary } from '$lib/server/store';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	if (!configured()) return { ready: false as const, hymns: [], tags: [] };
	const lib = await readLibrary();
	const approved = lib.hymnTags.filter((l) => l.approved);

	return {
		ready: true as const,
		tags: lib.tags.filter((t) => t.approved).map((t) => ({ id: t.id, name: t.name })),
		hymns: lib.hymns.map((h) => {
			const versions = lib.versions.filter((v) => v.hymnId === h.id);
			return {
				id: h.id,
				name: h.name,
				credit: [h.lyricsBy, h.composedBy].filter(Boolean).join(' · '),
				keys: [...new Set(versions.map((v) => v.key))],
				sheets: versions.length,
				thumb: versions.find((v) => v.thumb)?.thumb ?? '',
				tagIds: approved.filter((l) => l.hymnId === h.id).map((l) => l.tagId)
			};
		})
	};
};
