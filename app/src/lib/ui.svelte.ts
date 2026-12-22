// Language and theme, remembered per person in their own browser.
import { browser } from '$app/environment';
import { STRINGS, type Lang, type Key } from './strings';

export type Theme = 'light' | 'dark';

const read = <T extends string>(key: string, fallback: T, allowed: readonly T[]): T => {
	if (!browser) return fallback;
	const held = localStorage.getItem(key) as T | null;
	if (held && allowed.includes(held)) return held;
	if (key === 'theme' && matchMedia('(prefers-color-scheme: dark)').matches) return 'dark' as T;
	return fallback;
};

export const ui = $state({
	lang: read<Lang>('lang', 'ar', ['ar', 'en']),
	theme: read<Theme>('theme', 'light', ['light', 'dark'])
});

function apply() {
	if (!browser) return;
	const root = document.documentElement;
	root.lang = ui.lang;
	root.dir = ui.lang === 'ar' ? 'rtl' : 'ltr';
	root.dataset.theme = ui.theme;
	localStorage.setItem('lang', ui.lang);
	localStorage.setItem('theme', ui.theme);
}

export function setLang(lang: Lang) {
	ui.lang = lang;
	apply();
}
export function setTheme(theme: Theme) {
	ui.theme = theme;
	apply();
}
export const toggleLang = () => setLang(ui.lang === 'ar' ? 'en' : 'ar');
export const toggleTheme = () => setTheme(ui.theme === 'dark' ? 'light' : 'dark');

/** t('card.many', { n: 3 }) — falls back to the Arabic text if a key is ever missing. */
export function t(key: Key, vars?: Record<string, string | number>): string {
	const text: string = STRINGS[ui.lang][key] ?? STRINGS.ar[key] ?? key;
	return vars ? text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : text;
}
