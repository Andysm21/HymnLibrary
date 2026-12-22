// One-time setup: sign in to the church Google account, then create the Drive
// folder and the spreadsheet the site uses. Prints the values for app/.env.
import { createServer } from 'node:http';
import { createInterface } from 'node:readline/promises';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { SCOPES, TABS, env, api } from './google.mjs';

const PORT = 5899;
const REDIRECT = `http://localhost:${PORT}/oauth`;
const ask = async (q, fallback = '') => {
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	const a = (await rl.question(fallback ? `${q} [${fallback}] ` : `${q} `)).trim();
	rl.close();
	return a || fallback;
};

const e = env();
const clientId = await ask('Google client ID:', e.GOOGLE_CLIENT_ID ?? '');
const clientSecret = await ask('Google client secret:', e.GOOGLE_CLIENT_SECRET ?? '');
if (!clientId || !clientSecret) throw new Error('Both the client ID and secret are needed.');

const url =
	'https://accounts.google.com/o/oauth2/v2/auth?' +
	new URLSearchParams({
		client_id: clientId,
		redirect_uri: REDIRECT,
		response_type: 'code',
		access_type: 'offline',
		prompt: 'consent',
		scope: SCOPES
	});

console.log('\nOpen this address in the browser, signed in as the church Google account:\n\n' + url + '\n');

const code = await new Promise((done, fail) => {
	const server = createServer((req, res) => {
		const got = new URL(req.url, REDIRECT).searchParams.get('code');
		res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
		res.end(`<p style="font:16px sans-serif">${got ? 'تم. ارجع للترمينال.' : 'No code received.'}</p>`);
		server.close();
		got ? done(got) : fail(new Error('Google did not send a code.'));
	}).listen(PORT);
	setTimeout(() => (server.close(), fail(new Error('Timed out waiting for sign-in.'))), 5 * 60_000);
});

const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
	method: 'POST',
	headers: { 'content-type': 'application/x-www-form-urlencoded' },
	body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: REDIRECT, grant_type: 'authorization_code' })
});
const tokens = await tokenRes.json();
if (!tokens.refresh_token) throw new Error('No refresh token came back: ' + JSON.stringify(tokens));
const token = tokens.access_token;

console.log('Signed in. Creating the Drive folder and the spreadsheet...');

const folder = await api(token, 'https://www.googleapis.com/drive/v3/files?fields=id', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ name: 'Hymn Library', mimeType: 'application/vnd.google-apps.folder' })
});

const sheet = await api(token, 'https://sheets.googleapis.com/v4/spreadsheets', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({
		properties: { title: 'Hymn Library data' },
		sheets: Object.keys(TABS).map((title) => ({ properties: { title } }))
	})
});

await api(token, `https://sheets.googleapis.com/v4/spreadsheets/${sheet.spreadsheetId}/values:batchUpdate`, {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({
		valueInputOption: 'RAW',
		data: [
			...Object.entries(TABS).map(([tab, head]) => ({ range: `${tab}!A1`, values: [head] })),
			{ range: 'settings!A2', values: [['require_tag_approval', 'FALSE']] }
		]
	})
});

// Keep the spreadsheet beside the sheets in the same folder.
await api(token, `https://www.googleapis.com/drive/v3/files/${sheet.spreadsheetId}?addParents=${folder.id}&fields=id`, { method: 'PATCH' });

const secret = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
const password = await ask('Choose the admin password:', '');
const lines = {
	GOOGLE_CLIENT_ID: clientId,
	GOOGLE_CLIENT_SECRET: clientSecret,
	GOOGLE_REFRESH_TOKEN: tokens.refresh_token,
	DRIVE_FOLDER_ID: folder.id,
	SHEET_ID: sheet.spreadsheetId,
	ADMIN_USER: await ask('Choose the admin username:', 'admin'),
	ADMIN_PASSWORD: password,
	SESSION_SECRET: secret
};

const path = 'app/.env';
const keep = existsSync(path)
	? readFileSync(path, 'utf8').split('\n').filter((l) => l.trim() && !Object.keys(lines).some((k) => l.startsWith(k + '=')))
	: [];
writeFileSync(path, [...keep, ...Object.entries(lines).map(([k, v]) => `${k}=${v}`)].join('\n') + '\n');

console.log(`\nDone. Written to ${path}.`);
console.log(`Drive folder: https://drive.google.com/drive/folders/${folder.id}`);
console.log(`Spreadsheet:  https://docs.google.com/spreadsheets/d/${sheet.spreadsheetId}`);
console.log('\nPut the same values into Vercel as Environment Variables.');
