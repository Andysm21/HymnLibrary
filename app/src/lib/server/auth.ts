// Admin sign-in. The username and password come from environment variables
// (set in .env locally and in Vercel), never from anything the browser can read.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import type { Cookies } from '@sveltejs/kit';

const COOKIE = 'hymn_admin';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const secret = () => env.SESSION_SECRET || env.ADMIN_PASSWORD || 'change-me';

const sign = (value: string) => createHmac('sha256', secret()).update(value).digest('base64url');

const same = (a: string, b: string) => {
	const x = Buffer.from(a), y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
};

export function signIn(cookies: Cookies, user: string, password: string): boolean {
	const okUser = env.ADMIN_USER ?? 'admin';
	const okPass = env.ADMIN_PASSWORD ?? '';
	if (!okPass || !same(user.trim(), okUser) || !same(password, okPass)) return false;
	const until = String(Date.now() + MAX_AGE * 1000);
	cookies.set(COOKIE, `${until}.${sign(until)}`, {
		path: '/', httpOnly: true, sameSite: 'lax', secure: true, maxAge: MAX_AGE
	});
	return true;
}

export const signOut = (cookies: Cookies) => cookies.delete(COOKIE, { path: '/' });

export function isAdmin(cookies: Cookies): boolean {
	const [until, mac] = (cookies.get(COOKIE) ?? '').split('.');
	if (!until || !mac || Number(until) < Date.now()) return false;
	return same(mac, sign(until));
}
