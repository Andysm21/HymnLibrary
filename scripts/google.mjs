// Shared Google helpers for the setup and migration scripts.
import { readFileSync, existsSync } from 'node:fs';

export const SCOPES = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/spreadsheets';
export const TABS = {
	hymns: ['id', 'name', 'lyrics_by', 'composed_by', 'created_at'],
	versions: ['id', 'hymn_id', 'key', 'uploader', 'notes', 'thumb', 'created_at'],
	pages: ['id', 'version_id', 'file_id', 'kind', 'position', 'mime'],
	tags: ['id', 'name', 'approved', 'created_at'],
	hymn_tags: ['hymn_id', 'tag_id', 'approved', 'added_by', 'created_at'],
	settings: ['key', 'value']
};

export function env(file = 'app/.env') {
	const out = { ...process.env };
	if (existsSync(file))
		for (const line of readFileSync(file, 'utf8').split('\n')) {
			const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
			if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
		}
	return out;
}

export async function accessToken(e) {
	const res = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			client_id: e.GOOGLE_CLIENT_ID,
			client_secret: e.GOOGLE_CLIENT_SECRET,
			refresh_token: e.GOOGLE_REFRESH_TOKEN,
			grant_type: 'refresh_token'
		})
	});
	const body = await res.json();
	if (!res.ok) throw new Error(`Google sign-in failed: ${JSON.stringify(body)}`);
	return body.access_token;
}

export async function api(token, url, init = {}) {
	const res = await fetch(url, { ...init, headers: { ...init.headers, authorization: `Bearer ${token}` } });
	const text = await res.text();
	if (!res.ok) throw new Error(`${res.status} ${url}\n${text.slice(0, 400)}`);
	return text ? JSON.parse(text) : {};
}

export async function upload(token, folderId, name, mime, bytes) {
	const boundary = 'hymnlib' + Math.random().toString(36).slice(2);
	const head =
		`--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n` +
		`${JSON.stringify({ name, parents: [folderId] })}\r\n--${boundary}\r\ncontent-type: ${mime}\r\n\r\n`;
	const body = Buffer.concat([Buffer.from(head), Buffer.from(bytes), Buffer.from(`\r\n--${boundary}--`)]);
	const out = await api(token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
		method: 'POST',
		headers: { 'content-type': `multipart/related; boundary=${boundary}` },
		body
	});
	return out.id;
}

export const appendRows = (token, sheetId, tab, values) =>
	api(
		token,
		`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(tab + '!A:Z')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
		{ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values }) }
	);
