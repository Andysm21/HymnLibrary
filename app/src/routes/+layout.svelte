<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { t, ui, toggleLang, toggleTheme } from '$lib/ui.svelte';

	let { children, data } = $props();

	const ICONS = {
		library: 'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z',
		upload: 'M12 4a1 1 0 0 1 1 1v6h6a1 1 0 1 1 0 2h-6v6a1 1 0 1 1-2 0v-6H5a1 1 0 1 1 0-2h6V5a1 1 0 0 1 1-1z',
		admin: 'M12 2l8 3.5v5.9c0 4.9-3.4 9.1-8 10.6-4.6-1.5-8-5.7-8-10.6V5.5zm0 6a2.2 2.2 0 0 0-1 4.2V15a1 1 0 1 0 2 0v-2.8A2.2 2.2 0 0 0 12 8z'
	};
	const links = $derived([
		{ href: '/', label: t('nav.library'), icon: ICONS.library },
		{ href: '/upload', label: t('nav.upload'), icon: ICONS.upload },
		{ href: '/admin', label: data.admin ? t('nav.admin') : t('nav.signIn'), icon: ICONS.admin }
	]);
	const here = (href: string) => (page.url.pathname === href ? 'page' : undefined);
</script>

<div class="shell">
	<aside class="rail">
		<a class="wordmark" href="/">
			<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M27 6h10v13h13v10H37v29H27V29H14V19h13z" /></svg>
			{t('app.name')}
		</a>

		<nav class="railnav">
			{#each links as l (l.href)}
				<a href={l.href} aria-current={here(l.href)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d={l.icon} /></svg>
					{l.label}
				</a>
			{/each}
		</nav>

		<div class="railfoot">
			<div class="switches">
				<button onclick={toggleLang} title={t('nav.lang')}>{ui.lang === 'ar' ? 'EN' : 'ع'}</button>
				<button
					onclick={toggleTheme}
					title={ui.theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}
					aria-label={ui.theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}
				>
					{#if ui.theme === 'dark'}
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-13a1 1 0 0 1-1-1V2a1 1 0 1 1 2 0v1a1 1 0 0 1-1 1zm0 18a1 1 0 0 1-1-1v-1a1 1 0 1 1 2 0v1a1 1 0 0 1-1 1zM4 13H3a1 1 0 1 1 0-2h1a1 1 0 1 1 0 2zm17 0h-1a1 1 0 1 1 0-2h1a1 1 0 1 1 0 2zM5.6 6.99l-.7-.7a1 1 0 0 1 1.4-1.42l.71.71A1 1 0 0 1 5.6 6.99zm12.78 12.8-.7-.71a1 1 0 0 1 1.41-1.42l.71.71a1 1 0 0 1-1.42 1.42zM18.38 6.99a1 1 0 0 1-.7-1.71l.7-.71a1 1 0 1 1 1.42 1.41l-.71.71a1 1 0 0 1-.71.3zM5.6 19.79a1 1 0 0 1-.7-1.71l.71-.71a1 1 0 0 1 1.41 1.42l-.7.7a1 1 0 0 1-.72.3z" /></svg>
					{:else}
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.3 22a10 10 0 0 1-1.6-19.87 1 1 0 0 1 1.1 1.43 8 8 0 0 0 10.64 10.64 1 1 0 0 1 1.42 1.1A10 10 0 0 1 12.3 22z" /></svg>
					{/if}
				</button>
			</div>
			<div class="legal">
				<a href="/privacy">{t('footer.privacy')}</a>
				<a href="/terms">{t('footer.terms')}</a>
			</div>
		</div>
	</aside>

	<main>{@render children()}</main>
</div>

<nav class="tabbar">
	{#each links as l (l.href)}
		<a href={l.href} aria-current={here(l.href)}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d={l.icon} /></svg>
			{l.label}
		</a>
	{/each}
</nav>
