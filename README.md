# مكتبة الترانيم — Hymn Library

A searchable library of hymn sheets: chords and melody scans, musical keys, and tags.
Anyone can search and upload. An admin approves tags and fixes details.

## How it is built

| Part | Where it lives | Cost |
| --- | --- | --- |
| Website | SvelteKit on Vercel | free |
| Sheet images | Google Drive folder on the church account | free (15 GB) |
| Names, keys, tags | One Google Sheet in that folder | free |
| Admin login | `ADMIN_USER` / `ADMIN_PASSWORD` environment variables | free |

There is no database service and no Supabase. The site reads and writes the
spreadsheet through the church Google account, and serves each image through
`/file/<id>` so the Drive folder itself stays private.

## Setting it up

1. **Make a Google OAuth client.** In <https://console.cloud.google.com>, create a
   project, enable the **Google Drive API** and the **Google Sheets API**, then under
   *Credentials* create an **OAuth client ID** of type **Web application** with the
   redirect URI `http://localhost:5899/oauth`. On the consent screen, add the church
   Google account as a test user.
2. **Run the setup script.** It signs in once, creates the Drive folder and the
   spreadsheet, and writes `app/.env`:
   ```bash
   node scripts/google-setup.mjs
   ```
3. **Move the old data across** (only needed once, and only if `backup/` is filled in):
   ```bash
   node scripts/migrate.mjs
   ```
4. **Run it locally:**
   ```bash
   npm --prefix app run dev
   ```
5. **Deploy.** Import the repository on Vercel, set **Root Directory** to `app`, and add
   every line of `app/.env` as an Environment Variable.

## Secrets

`app/.env` and `Credentials/` are never committed. The browser only ever receives the
page itself — the Google tokens and the admin password stay on the server.

## Backups

- The admin page has a **نسخة احتياطية** button that downloads every row as JSON.
- `backup/` holds the export taken from the old Supabase database, including the
  original image files.
