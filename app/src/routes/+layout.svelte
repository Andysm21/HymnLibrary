<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { refreshAuth } from '$lib/auth.svelte';

	let { children } = $props();
	onMount(refreshAuth);

	const links = [
		['/', 'المكتبة'],
		['/upload', 'رفع ترنيمة'],
		['/admin', 'المشرف']
	];
</script>

<svelte:head><link rel="icon" href="/favicon.svg" /></svelte:head>

<header>
	<a href="/" class="logo">✝ مكتبة <span>الترانيم</span></a>
	<nav>
		{#each links as [href, label]}
			<a {href} class:on={page.url.pathname === href}>{label}</a>
		{/each}
	</nav>
</header>

<main>{@render children()}</main>
