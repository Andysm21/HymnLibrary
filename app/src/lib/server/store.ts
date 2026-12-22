// The library's data lives in one Google Sheet, a tab per table.
// Every row keeps its sheet line number so a single row can be rewritten or blanked.
import { sheetReadAll, sheetAppend, sheetWriteRow, sheetClearRow, driveDelete } from './google';
import { normalize } from '$lib/text';

export type Hymn = { id: number; name: string; lyricsBy: string; composedBy: string; line: number };
export type Version = {
	id: number; hymnId: number; key: string; uploader: string; notes: string;
	thumb: string; created: string; line: number;
};
export type Kind = 'chords' | 'melody' | 'slides';
export type Page = { id: number; versionId: number; fileId: string; kind: Kind; position: number; mime: string; line: number };
export type Tag = { id: number; name: string; approved: boolean; line: number };
export type HymnTag = { hymnId: number; tagId: number; approved: boolean; addedBy: string; line: number };

export type Library = {
	hymns: Hymn[]; versions: Version[]; pages: Page[];
	tags: Tag[]; hymnTags: HymnTag[]; requireApproval: boolean;
};

const TABS = ['hymns', 'versions', 'pages', 'tags', 'hymn_tags', 'settings'];
const num = (v: string | undefined) => Number(v ?? 0) || 0;
const str = (v: string | undefined) => (v ?? '').trim();
const bool = (v: string | undefined) => str(v).toUpperCase() !== 'FALSE' && str(v) !== '0' && str(v) !== '';

export async function readLibrary(): Promise<Library> {
	const d = await sheetReadAll(TABS);
	const rows = <T>(tab: string, map: (r: string[], line: number) => T) =>
		d[tab].map((r, i) => map(r, i + 2)).filter((x) => (x as { id?: number; hymnId?: number }).id !== 0);

	return {
		hymns: rows('hymns', (r, line) => ({
			id: num(r[0]), name: str(r[1]), lyricsBy: str(r[2]), composedBy: str(r[3]), line
		})),
		versions: rows('versions', (r, line) => ({
			id: num(r[0]), hymnId: num(r[1]), key: str(r[2]), uploader: str(r[3]),
			notes: str(r[4]), thumb: str(r[5]), created: str(r[6]), line
		})),
		pages: rows('pages', (r, line) => ({
			id: num(r[0]), versionId: num(r[1]), fileId: str(r[2]),
			kind: (['melody', 'slides'].includes(str(r[3])) ? str(r[3]) : 'chords') as Kind,
			position: num(r[4]), mime: str(r[5]) || 'image/jpeg', line
		})),
		tags: rows('tags', (r, line) => ({ id: num(r[0]), name: str(r[1]), approved: bool(r[2]), line })),
		hymnTags: d['hymn_tags']
			.map((r, i) => ({
				hymnId: num(r[0]), tagId: num(r[1]), approved: bool(r[2]), addedBy: str(r[3]), line: i + 2
			}))
			.filter((x) => x.hymnId && x.tagId),
		requireApproval: d['settings'].some((r) => str(r[0]) === 'require_tag_approval' && bool(r[1]))
	};
}

const nextId = (rows: { id: number }[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
const now = () => new Date().toISOString();

export async function addHymn(lib: Library, name: string, lyricsBy: string, composedBy: string) {
	const id = nextId(lib.hymns);
	await sheetAppend('hymns', [[id, name, lyricsBy, composedBy, now()]]);
	return id;
}

export async function addVersion(
	lib: Library,
	v: { hymnId: number; key: string; uploader: string; notes: string; thumb: string }
) {
	const id = nextId(lib.versions);
	await sheetAppend('versions', [[id, v.hymnId, v.key, v.uploader, v.notes, v.thumb, now()]]);
	return id;
}

export async function addPages(lib: Library, versionId: number, files: { fileId: string; kind: string; mime: string }[]) {
	let id = nextId(lib.pages);
	// Keep each kind's pages in the order they were added.
	const after: Record<string, number> = {};
	for (const p of lib.pages.filter((x) => x.versionId === versionId))
		after[p.kind] = Math.max(after[p.kind] ?? -1, p.position);
	await sheetAppend(
		'pages',
		files.map((f) => [id++, versionId, f.fileId, f.kind, (after[f.kind] = (after[f.kind] ?? -1) + 1), f.mime])
	);
}

/** Removes one sheet, slide or page, and the Drive file behind it. */
export async function deletePage(page: Page) {
	await driveDelete(page.fileId);
	await sheetClearRow('pages', page.line);
}

export const setVersion = (v: Version, key: string, uploader: string, notes: string) =>
	sheetWriteRow('versions', v.line, [v.id, v.hymnId, key, uploader, notes, v.thumb, v.created]);

/** Creates the tag if it is new. Returns its id. */
export async function addTag(lib: Library, name: string, approved: boolean) {
	const found = lib.tags.find((t) => normalize(t.name) === normalize(name));
	if (found) return found.id;
	const id = nextId(lib.tags);
	await sheetAppend('tags', [[id, name, approved ? 'TRUE' : 'FALSE', now()]]);
	lib.tags.push({ id, name, approved, line: 0 });
	return id;
}

export async function linkTags(lib: Library, hymnId: number, tagIds: number[], addedBy: string, approved: boolean) {
	const fresh = tagIds.filter((t) => !lib.hymnTags.some((h) => h.hymnId === hymnId && h.tagId === t));
	if (fresh.length) await sheetAppend('hymn_tags', fresh.map((t) => [hymnId, t, approved ? 'TRUE' : 'FALSE', addedBy, now()]));
}

export const setHymn = (h: Hymn) =>
	sheetWriteRow('hymns', h.line, [h.id, h.name, h.lyricsBy, h.composedBy, now()]);

export const setVersionKey = (v: Version, key: string) =>
	sheetWriteRow('versions', v.line, [v.id, v.hymnId, key, v.uploader, v.notes, v.thumb, v.created]);

export const setTagApproved = (t: Tag, approved: boolean) =>
	sheetWriteRow('tags', t.line, [t.id, t.name, approved ? 'TRUE' : 'FALSE', now()]);

export const setLinkApproved = (l: HymnTag) =>
	sheetWriteRow('hymn_tags', l.line, [l.hymnId, l.tagId, 'TRUE', l.addedBy, now()]);

export const unlinkTag = (l: HymnTag) => sheetClearRow('hymn_tags', l.line);

export async function setRequireApproval(on: boolean) {
	await sheetWriteRow('settings', 2, ['require_tag_approval', on ? 'TRUE' : 'FALSE']);
}

/** Deletes a version, its pages and the Drive files behind them. */
export async function deleteVersion(lib: Library, v: Version) {
	const pages = lib.pages.filter((p) => p.versionId === v.id);
	for (const id of [...pages.map((p) => p.fileId), v.thumb].filter(Boolean)) await driveDelete(id);
	for (const p of pages) await sheetClearRow('pages', p.line);
	await sheetClearRow('versions', v.line);
}

export async function deleteHymn(lib: Library, hymn: Hymn) {
	for (const v of lib.versions.filter((x) => x.hymnId === hymn.id)) await deleteVersion(lib, v);
	for (const l of lib.hymnTags.filter((x) => x.hymnId === hymn.id)) await sheetClearRow('hymn_tags', l.line);
	await sheetClearRow('hymns', hymn.line);
}

export async function deleteTag(lib: Library, tag: Tag) {
	for (const l of lib.hymnTags.filter((x) => x.tagId === tag.id)) await sheetClearRow('hymn_tags', l.line);
	await sheetClearRow('tags', tag.line);
}

/** Moves everything from `drop` onto `keep`, then removes `drop`. */
export async function mergeHymns(lib: Library, keep: Hymn, drop: Hymn) {
	for (const v of lib.versions.filter((x) => x.hymnId === drop.id))
		await sheetWriteRow('versions', v.line, [v.id, keep.id, v.key, v.uploader, v.notes, v.thumb, v.created]);
	const have = lib.hymnTags.filter((x) => x.hymnId === keep.id).map((x) => x.tagId);
	for (const l of lib.hymnTags.filter((x) => x.hymnId === drop.id)) {
		if (have.includes(l.tagId)) await sheetClearRow('hymn_tags', l.line);
		else await sheetWriteRow('hymn_tags', l.line, [keep.id, l.tagId, l.approved ? 'TRUE' : 'FALSE', l.addedBy, now()]);
	}
	await sheetClearRow('hymns', drop.line);
}

export async function mergeTags(lib: Library, keep: Tag, drop: Tag) {
	const have = lib.hymnTags.filter((x) => x.tagId === keep.id).map((x) => x.hymnId);
	for (const l of lib.hymnTags.filter((x) => x.tagId === drop.id)) {
		if (have.includes(l.hymnId)) await sheetClearRow('hymn_tags', l.line);
		else await sheetWriteRow('hymn_tags', l.line, [l.hymnId, keep.id, l.approved ? 'TRUE' : 'FALSE', l.addedBy, now()]);
	}
	await sheetClearRow('tags', drop.line);
}
