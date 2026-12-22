<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';

	let { children, data } = $props();
	const links = $derived([
		['/', 'المكتبة'],
		['/upload', 'رفع ترنيمة'],
		['/admin', data.admin ? 'الإدارة' : 'دخول']
	]);
</script>

<header class="topbar">
	<a class="wordmark" href="/">
		<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M27 6h10v13h13v10H37v29H27V29H14V19h13z" /></svg>
		مكتبة الترانيم
	</a>
	<nav>
		{#each links as [href, label]}
			<a {href} aria-current={page.url.pathname === href ? 'page' : undefined}>{label}</a>
		{/each}
	</nav>
</header>

<main>{@render children()}</main>

<footer>
	<a href="/privacy">سياسة الخصوصية</a>
	<a href="/terms">شروط الاستخدام</a>
</footer>

<style>
	footer {
		display: flex;
		gap: 18px;
		justify-content: center;
		padding: 24px 16px calc(24px + env(safe-area-inset-bottom));
		border-top: 1px solid var(--rule);
		font-size: 0.85rem;
		color: var(--ink-soft);
	}
	footer a:hover { color: var(--ink); }
</style>
