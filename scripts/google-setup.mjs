// One-time setup: sign in to the church Google account, then create the Drive
// folder and the spreadsheet the site uses. Prints the values for app/.env.
import { createServer } from 'node:http';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { SCOPES, TABS, env, api, accessToken } from './google.mjs';

const PORT = 5899;
const REDIRECT = `http://localhost:${PORT}/oauth`;

// Nothing is typed at the terminal: values come from app/.env or from flags.
const flag = (name, fallback = '') =>
	process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const strong = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');

const e = env();
const clientId = flag('client-id', e.GOOGLE_CLIENT_ID ?? '');
const clientSecret = flag('client-secret', e.GOOGLE_CLIENT_SECRET ?? '');
if (!clientId || !clientSecret)
	throw new Error('Put GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in app/.env, or pass --client-id= and --client-secret=.');

const PATH = 'app/.env';
function remember(values) {
	const keep = existsSync(PATH)
		? readFileSync(PATH, 'utf8').split('\n').filter((l) => l.trim() && !Object.keys(values).some((k) => l.startsWith(k + '=')))
		: [];
	writeFileSync(PATH, [...keep, ...Object.entries(values).map(([k, v]) => `${k}=${v}`)].join('\n') + '\n');
}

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

let refreshToken = e.GOOGLE_REFRESH_TOKEN ?? '';
let token;

if (refreshToken) {
	console.log('Already signed in — reusing the saved token.');
	token = await accessToken({ ...e, GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, GOOGLE_REFRESH_TOKEN: refreshToken });
} else {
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
	refreshToken = tokens.refresh_token;
	token = tokens.access_token;
	// Save it now: signing in again is the slow part.
	remember({ GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, GOOGLE_REFRESH_TOKEN: refreshToken });
	console.log('Signed in.');
}

let folderId = e.DRIVE_FOLDER_ID ?? '';
if (folderId) {
	console.log('Reusing the Drive folder already in app/.env.');
} else {
	console.log('Creating the Drive folder...');
	folderId = (
		await api(token, 'https://www.googleapis.com/drive/v3/files?fields=id', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ name: 'Hymn Library', mimeType: 'application/vnd.google-apps.folder' })
		})
	).id;
	remember({ DRIVE_FOLDER_ID: folderId });
}

console.log('Creating the spreadsheet...');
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
await api(token, `https://www.googleapis.com/drive/v3/files/${sheet.spreadsheetId}?addParents=${folderId}&fields=id`, { method: 'PATCH' });

const password = flag('password', e.ADMIN_PASSWORD || `hymns-${strong(5)}`);
const lines = {
	GOOGLE_CLIENT_ID: clientId,
	GOOGLE_CLIENT_SECRET: clientSecret,
	GOOGLE_REFRESH_TOKEN: refreshToken,
	DRIVE_FOLDER_ID: folderId,
	SHEET_ID: sheet.spreadsheetId,
	ADMIN_USER: flag('user', e.ADMIN_USER || 'admin'),
	ADMIN_PASSWORD: password,
	SESSION_SECRET: e.SESSION_SECRET || strong(24)
};

remember(lines);

console.log(`\nDone. Written to ${PATH}.`);
console.log(`Drive folder: https://drive.google.com/drive/folders/${folderId}`);
console.log(`Spreadsheet:  https://docs.google.com/spreadsheets/d/${sheet.spreadsheetId}`);
console.log(`\nAdmin sign-in:  ${lines.ADMIN_USER}  /  ${lines.ADMIN_PASSWORD}`);
console.log('Change it any time by editing ADMIN_PASSWORD in app/.env (and in Vercel).');
console.log('\nPut every line of app/.env into Vercel as Environment Variables.');
