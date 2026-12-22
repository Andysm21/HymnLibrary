// Google Drive + Sheets access using the church Google account's OAuth refresh token.
// Secrets live in environment variables, never in the browser bundle.
import { env } from "$env/dynamic/private";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
let token: { value: string; expires: number } | null = null;

export const folderId = () => env.DRIVE_FOLDER_ID ?? "";
export const sheetId = () => env.SHEET_ID ?? "";
export const configured = () =>
  !!(
    env.GOOGLE_CLIENT_ID &&
    env.GOOGLE_CLIENT_SECRET &&
    env.GOOGLE_REFRESH_TOKEN &&
    sheetId() &&
    folderId()
  );

async function accessToken(): Promise<string> {
  if (token && Date.now() < token.expires) return token.value;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID ?? "",
      client_secret: env.GOOGLE_CLIENT_SECRET ?? "",
      refresh_token: env.GOOGLE_REFRESH_TOKEN ?? "",
      grant_type: "refresh_token",
    }),
  });
  const body = await res.json();
  if (!res.ok)
    throw new Error(
      `Google sign-in failed: ${body.error_description ?? body.error ?? res.status}`,
    );
  token = {
    value: body.access_token,
    expires: Date.now() + (body.expires_in - 120) * 1000,
  };
  return token.value;
}

async function api(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...init.headers,
      authorization: `Bearer ${await accessToken()}`,
    },
  });
  if (!res.ok)
    throw new Error(
      `Google API ${res.status}: ${(await res.text()).slice(0, 300)}`,
    );
  return res;
}

/* ---------- Drive ---------- */

export async function driveUpload(
  name: string,
  mime: string,
  bytes: ArrayBuffer,
): Promise<string> {
  const meta = JSON.stringify({ name, parents: [folderId()] });
  const b = "-".repeat(12) + crypto.randomUUID().replace(/-/g, "");
  const head = `--${b}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\ncontent-type: ${mime}\r\n\r\n`;
  const body = new Blob([head, bytes, `\r\n--${b}--`]);
  const res = await api(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
    {
      method: "POST",
      headers: { "content-type": `multipart/related; boundary=${b}` },
      body,
    },
  );
  return (await res.json()).id as string;
}

export async function driveDelete(id: string) {
  try {
    await api(`https://www.googleapis.com/drive/v3/files/${id}`, {
      method: "DELETE",
    });
  } catch {
    // Already gone, or no longer ours - the row is being removed either way.
  }
}

/** Raw bytes of one Drive file, streamed back through our own /file/<id> route. */
export async function driveStream(id: string): Promise<Response> {
  return api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
}

/* ---------- Sheets ---------- */

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

/** Read every tab in one request. */
export async function sheetReadAll(
  tabs: string[],
): Promise<Record<string, string[][]>> {
  const q = tabs
    .map((t) => `ranges=${encodeURIComponent(t + "!A2:Z")}`)
    .join("&");
  const res = await api(
    `${SHEETS}/${sheetId()}/values:batchGet?${q}&majorDimension=ROWS`,
  );
  const { valueRanges } = await res.json();
  return Object.fromEntries(
    tabs.map((t, i) => [t, valueRanges[i]?.values ?? []]),
  );
}

export async function sheetAppend(tab: string, rows: (string | number)[][]) {
  await api(
    `${SHEETS}/${sheetId()}/values/${encodeURIComponent(tab + "!A:Z")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ values: rows }),
    },
  );
}

/** Overwrite one row. `line` is the sheet row number (data starts at 2). */
export async function sheetWriteRow(
  tab: string,
  line: number,
  row: (string | number)[],
) {
  await api(
    `${SHEETS}/${sheetId()}/values/${encodeURIComponent(`${tab}!A${line}`)}?valueInputOption=RAW`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ values: [row] }),
    },
  );
}

/** Blank one row in place, so every other row keeps its line number. */
export async function sheetClearRow(tab: string, line: number) {
  await api(
    `${SHEETS}/${sheetId()}/values/${encodeURIComponent(`${tab}!A${line}:Z${line}`)}:clear`,
    { method: "POST" },
  );
}
