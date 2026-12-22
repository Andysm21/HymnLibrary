// Moves the Supabase backup in ./backup into Google Drive + the spreadsheet.
// Safe to stop and run again: finished uploads are remembered in backup/migrated.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { env, accessToken, upload, appendRows, api } from './google.mjs';

const e = env();
for (const k of ['GOOGLE_REFRESH_TOKEN', 'DRIVE_FOLDER_ID', 'SHEET_ID'])
	if (!e[k]) throw new Error(`${k} is missing from app/.env — run scripts/google-setup.mjs first.`);

const read = (f) => JSON.parse(readFileSync(`backup/${f}.json`, 'utf8'));
const hymns = read('hymns'), versions = read('versions'), pages = read('pages');
const tags = read('tags'), hymnTags = read('hymn_tags');

const DONE = 'backup/migrated.json';
const done = existsSync(DONE) ? JSON.parse(readFileSync(DONE, 'utf8')) : {};
const save = () => writeFileSync(DONE, JSON.stringify(done, null, 1));

let token = await accessToken(e);
const since = Date.now();
const refresh = async () => {
	if (Date.now() - since > 45 * 60_000) token = await accessToken(e);
};

// Refuse to run twice into the same spreadsheet.
const existing = await api(
	token,
	`https://sheets.googleapis.com/v4/spreadsheets/${e.SHEET_ID}/values/${encodeURIComponent('hymns!A2:A')}`
);
if (existing.values?.length && !process.argv.includes('--force'))
	throw new Error(`The spreadsheet already holds ${existing.values.length} hymns. Pass --force only if you mean to add them again.`);

const paths = [...pages.map((p) => p.path), ...versions.map((v) => v.thumb).filter(Boolean)];
console.log(`Uploading ${paths.length} files to Drive...`);

const missing = [];
for (const [i, path] of paths.entries()) {
	if (done[path]) continue;
	if (!existsSync(`backup/files/${path}`)) { missing.push(path); continue; }
	await refresh();
	const bytes = readFileSync(`backup/files/${path}`);
	done[path] = await upload(token, e.DRIVE_FOLDER_ID, path.replace('/', '-'), 'image/jpeg', bytes);
	save();
	if ((i + 1) % 10 === 0 || i + 1 === paths.length) console.log(`  ${i + 1}/${paths.length}`);
}

if (missing.length) console.log(`\n${missing.length} file(s) were not in the backup and were skipped:\n  ${missing.join('\n  ')}\n`);

console.log('Writing the rows...');
const at = (v) => v?.created_at ?? new Date().toISOString();

await appendRows(token, e.SHEET_ID, 'hymns', hymns.map((h) => [h.id, h.name, h.lyrics_by ?? '', h.composed_by ?? '', at(h)]));
await appendRows(token, e.SHEET_ID, 'versions', versions.map((v) => [v.id, v.hymn_id, v.key ?? '', v.uploader ?? '', v.notes ?? '', done[v.thumb] ?? '', at(v)]));
await appendRows(token, e.SHEET_ID, 'pages', pages.map((p) => [p.id, p.version_id, done[p.path] ?? '', p.kind ?? 'chords', p.position ?? 0, 'image/jpeg']));
await appendRows(token, e.SHEET_ID, 'tags', tags.map((t) => [t.id, t.name, t.approved ? 'TRUE' : 'FALSE', at(t)]));
await appendRows(token, e.SHEET_ID, 'hymn_tags', hymnTags.map((l) => [l.hymn_id, l.tag_id, l.approved ? 'TRUE' : 'FALSE', l.added_by ?? '', at(l)]));

console.log(`\nDone: ${hymns.length} hymns, ${versions.length} versions, ${paths.length} files, ${tags.length} tags.`);
console.log(`Spreadsheet: https://docs.google.com/spreadsheets/d/${e.SHEET_ID}`);
