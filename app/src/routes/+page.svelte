<script lang="ts">
	import { normalize } from '$lib/text';
	import { t } from '$lib/ui.svelte';

	let { data } = $props();
	let query = $state('');
	let picked = $state<number[]>([]);

	const tagName = (id: number) => data.tags.find((x) => x.id === id)?.name ?? '';
	const words = $derived(query.trim().split(/\s+/).filter(Boolean));

	// One box searches names, credits, tags and scales together.
	function hit(h: (typeof data.hymns)[number], word: string) {
		const w = normalize(word);
		return (
			normalize(h.name).includes(w) ||
			normalize(h.credit).includes(w) ||
			h.tagIds.some((id) => normalize(tagName(id)).includes(w)) ||
			h.keys.some((k) => k.toLowerCase() === word.toLowerCase())
		);
	}

	const shown = $derived(
		data.hymns.filter(
			(h) =>
				(normalize(h.name).includes(normalize(query)) || words.every((w) => hit(h, w))) &&
				picked.every((id) => h.tagIds.includes(id))
		)
	);
	const filtering = $derived(!!query.trim() || picked.length > 0);
	const clear = () => ((query = ''), (picked = []));
	const toggle = (id: number) => (picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
</script>

{#if !data.ready}
	<div class="panel">
		<h1>{t('setup.title')}</h1>
		<p class="muted">{t('setup.hint')}</p>
	</div>
{:else}
	<section class="hero">
		<h1>{t('app.name')}</h1>
		<p class="lead">
			{filtering ? t('find.countOf', { n: shown.length, all: data.hymns.length }) : t('find.count', { n: data.hymns.length })}
		</p>
		<div class="find">
			<span class="glass" aria-hidden="true">
				<svg viewBox="0 0 24 24"><path d="M10 2a8 8 0 1 1-4.9 14.32l-3.4 3.39a1 1 0 0 1-1.42-1.42l3.4-3.39A8 8 0 0 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" /></svg>
			</span>
			<input type="search" bind:value={query} placeholder={t('find.placeholder')} aria-label={t('find.placeholder')} />
			{#if filtering}<button class="btn clear" onclick={clear}>{t('find.clear')}</button>{/if}
		</div>
	</section>

	{#if data.tags.length}
		<div class="tagrow">
			<button class="chip" aria-pressed={picked.length === 0} onclick={() => (picked = [])}>{t('find.all')}</button>
			{#each data.tags as tag (tag.id)}
				<button class="chip" aria-pressed={picked.includes(tag.id)} onclick={() => toggle(tag.id)}>{tag.name}</button>
			{/each}
		</div>
	{/if}

	{#if !shown.length}
		<div class="panel empty">
			<h2>{t('find.none')}</h2>
			<p class="muted">{filtering ? t('find.noneHint') : t('find.emptyHint')}</p>
			<div class="row">
				{#if filtering}<button class="btn quiet" onclick={clear}>{t('find.clear')}</button>{/if}
				<a class="btn" href="/upload">{t('nav.upload')}</a>
			</div>
		</div>
	{:else}
		<ul class="shelf">
			{#each shown as h, i (h.id)}
				<li>
					<a class="sheet" href="/hymn/{h.id}" style="--i:{Math.min(i, 11)}">
						<span class="scan">
							{#if h.thumb}
								<img src="/file/{h.thumb}" alt="" loading="lazy" />
							{:else}
								<span class="blank" aria-hidden="true">♪</span>
							{/if}
							<span class="keys">
								{#each h.keys as k}<span class="key" class:none={!k}>{k || '?'}</span>{/each}
							</span>
						</span>
						<span class="title">{h.name}</span>
						<span class="muted sub">
							{h.sheets > 1 ? t('card.many', { n: h.sheets }) : t('card.one')}{h.credit ? ` · ${h.credit}` : ''}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
{/if}

<style>
	/* The hero carries the one bold gesture: lapis ground, gold halo. */
	.hero {
		position: relative;
		overflow: hidden;
		border-radius: 22px;
		padding: clamp(22px, 4vw, 36px) clamp(18px, 3.5vw, 32px) clamp(26px, 4vw, 34px);
		background: var(--rail);
		color: #fff;
		box-shadow: var(--shadow-2);
	}
	.hero::before {
		content: '';
		position: absolute;
		inset-block-start: -140px;
		inset-inline-end: -80px;
		width: 340px;
		height: 340px;
		border-radius: 50%;
		background: radial-gradient(circle, rgb(227 185 74 / 0.3), transparent 62%);
	}
	.hero h1 { position: relative; }
	.lead { position: relative; margin: 4px 0 18px; color: #c5cdf0; font-size: 0.92rem; }

	.find { position: relative; display: flex; gap: 10px; align-items: center; }
	.find input {
		font-size: 1.05rem;
		padding: 15px 50px 15px 18px;
		border-radius: 14px;
		border-color: transparent;
		box-shadow: 0 10px 26px -14px rgb(0 0 0 / 0.7);
	}
	:global(html[dir='ltr']) .find input { padding: 15px 18px 15px 50px; }
	.find input:focus { box-shadow: 0 0 0 4px rgb(255 255 255 / 0.22); }
	.clear { background: rgb(255 255 255 / 0.16); border-color: rgb(255 255 255 / 0.25); color: #fff; box-shadow: none; }
	.clear:hover { background: rgb(255 255 255 / 0.26); }
	.glass {
		position: absolute;
		inset-inline-start: 17px;
		top: 50%;
		translate: 0 -50%;
		pointer-events: none;
		color: var(--ink-soft);
		display: grid;
	}
	.glass svg { width: 19px; height: 19px; fill: currentColor; }

	.tagrow {
		display: flex;
		gap: 8px;
		margin: 18px 0 20px;
		overflow-x: auto;
		padding: 2px 2px 6px;
		scrollbar-width: thin;
	}
	.empty { text-align: center; display: grid; gap: 12px; justify-items: center; }

	.shelf {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: clamp(14px, 2.4vw, 24px);
		grid-template-columns: repeat(auto-fill, minmax(152px, 1fr));
	}
	.sheet {
		display: grid;
		gap: 8px;
		animation: deal 0.44s cubic-bezier(0.2, 0.7, 0.3, 1) both;
		animation-delay: calc(var(--i) * 40ms);
	}
	@keyframes deal { from { opacity: 0; transform: translateY(14px) scale(0.97); } }

	/* The scan itself is the card: paper proportions, a real page edge. */
	.scan {
		position: relative;
		display: block;
		aspect-ratio: 3 / 4;
		background: var(--shimmer) 0 0 / 220% 100%;
		animation: sweep 1.6s linear infinite;
		border: 1px solid var(--rule);
		border-radius: 6px;
		box-shadow: var(--shadow-1);
		overflow: hidden;
		transition: box-shadow 0.25s ease, transform 0.25s ease, border-color 0.25s ease;
	}
	@keyframes sweep { to { background-position: -220% 0; } }
	.sheet:hover .scan { transform: translateY(-6px); box-shadow: var(--shadow-2); border-color: var(--gold-edge); }
	.sheet:active .scan { transform: translateY(-2px); }
	.scan img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }
	.blank { display: grid; place-items: center; height: 100%; font-size: 2rem; color: var(--rule); background: var(--card); }
	.keys { position: absolute; inset-block-end: 8px; inset-inline-start: 8px; display: flex; gap: 4px; flex-wrap: wrap; }
	.title { font-weight: 600; font-size: 0.98rem; line-height: 1.4; transition: color 0.18s ease; }
	.sheet:hover .title { color: var(--lapis); }
	.sub { font-size: 0.8rem; }
</style>
