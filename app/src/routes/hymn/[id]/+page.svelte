<script lang="ts">
	import { enhance } from '$app/forms';
	import { KEYS } from '$lib/text';
	import { t } from '$lib/ui.svelte';
	import TagPicker from '$lib/TagPicker.svelte';

	type File = { id: string; mime: string };

	let { data } = $props();
	const admin = $derived(data.admin);

	let adding = $state(false);
	let fresh = $state<{ id?: number; name: string }[]>([]);
	let editing = $state(false);

	// Full-screen reading: one page at a time, screen kept awake for the musicians.
	let reading = $state<{ pages: File[]; at: number } | null>(null);
	let lock: WakeLockSentinel | null = null;
	let touch = 0;

	async function read(pages: File[], at: number) {
		reading = { pages, at };
		try { lock = (await navigator.wakeLock?.request('screen')) ?? null; } catch { /* unsupported */ }
	}
	function stop() { reading = null; lock?.release(); lock = null; }
	function step(by: number) {
		if (reading) reading.at = Math.max(0, Math.min(reading.pages.length - 1, reading.at + by));
	}

	const isImage = (f: File) => f.mime.startsWith('image/');
	const kindName = (f: File) => (f.mime.includes('pdf') ? 'PDF' : f.mime.includes('present') ? 'PowerPoint' : 'File');
	const link = (f: File, i: number, label: string, dl = false) =>
		`/file/${f.id}?name=${encodeURIComponent(`${data.hymn.name} - ${label} ${i + 1}`)}${dl ? '&dl=1' : ''}`;
	const credit = $derived(!!(data.hymn.lyricsBy || data.hymn.composedBy));
</script>

<svelte:window
	onkeydown={(e) => {
		if (!reading) return;
		if (e.key === 'Escape') stop();
		if (e.key === 'ArrowLeft') step(1);
		if (e.key === 'ArrowRight') step(-1);
	}}
/>

<a class="back" href="/">‹ {t('hymn.back')}</a>

{#if editing}
	<form class="panel edit" method="POST" action="?/details" use:enhance={() => () => location.reload()}>
		<label for="n">{t('form.name')}</label>
		<input id="n" name="name" type="text" value={data.hymn.name} />
		<label for="l">{t('hymn.lyricsBy')}</label>
		<input id="l" name="lyricsBy" type="text" value={data.hymn.lyricsBy} />
		<label for="c">{t('hymn.composedBy')}</label>
		<input id="c" name="composedBy" type="text" value={data.hymn.composedBy} />
		<div class="row space">
			<button class="btn">{t('form.save')}</button>
			<button class="btn quiet" type="button" onclick={() => (editing = false)}>{t('form.cancel')}</button>
		</div>
	</form>
{:else}
	<div class="head">
		<h1>{data.hymn.name}</h1>
		{#if admin}
			<div class="row">
				<button class="btn quiet small" onclick={() => (editing = true)}>{t('form.edit')}</button>
				<form method="POST" action="?/dropHymn" use:enhance>
					<button class="btn danger small" onclick={(e) => !confirm(t('confirm.hymn')) && e.preventDefault()}>
						{t('form.delete')}
					</button>
				</form>
			</div>
		{/if}
	</div>
{/if}

{#if credit}
	<p class="credit">
		{#if data.hymn.lyricsBy}<span>{t('hymn.lyricsBy')}: <strong>{data.hymn.lyricsBy}</strong></span>{/if}
		{#if data.hymn.composedBy}<span>{t('hymn.composedBy')}: <strong>{data.hymn.composedBy}</strong></span>{/if}
		<span class="muted">{t('hymn.fromChurch')}</span>
	</p>
{/if}

<div class="marks">
	{#each data.marks as m (m.id)}
		<span class="chip" class:waiting={!m.approved}>
			{m.name}{#if !m.approved}<span class="muted"> · {t('hymn.waiting')}</span>{/if}
			{#if admin}
				<form method="POST" action="?/untag" use:enhance>
					<input type="hidden" name="tagId" value={m.id} />
					<button class="drop" aria-label={m.name}>×</button>
				</form>
			{/if}
		</span>
	{/each}
	{#if !adding}<button class="chip" onclick={() => (adding = true)}>{t('hymn.addTag')}</button>{/if}
</div>

{#if adding}
	<form
		class="panel addtags"
		method="POST"
		action="?/tags"
		use:enhance={() => ({ result }) => { adding = false; fresh = []; if (result.type === 'success') location.reload(); }}
	>
		<p class="muted lead">{t('hymn.chooseTags')}</p>
		<input type="hidden" name="tags" value={JSON.stringify(fresh)} />
		<TagPicker all={data.allTags} bind:chosen={fresh} />
		<div class="row space">
			<button class="btn" disabled={!fresh.length}>{t('form.add')}</button>
			<button class="btn quiet" type="button" onclick={() => (adding = false, (fresh = []))}>{t('form.cancel')}</button>
		</div>
	</form>
{/if}

{#each data.versions as v, n (v.id)}
	<section class="version">
		<div class="row vhead">
			<h2>{data.versions.length > 1 ? t('hymn.version', { n: n + 1 }) : t('hymn.sheets')}</h2>
			{#if admin}
				<form method="POST" action="?/key" use:enhance={() => () => location.reload()}>
					<input type="hidden" name="versionId" value={v.id} />
					<select name="key" value={v.key} onchange={(e) => e.currentTarget.form?.requestSubmit()} aria-label={t('hymn.scale')}>
						<option value="">{t('hymn.noScale')}</option>
						{#each KEYS as k}<option>{k}</option>{/each}
					</select>
				</form>
			{:else}
				<span class="key" class:none={!v.key}>{v.key || t('hymn.noScale')}</span>
			{/if}
			{#if v.uploader}<span class="muted">{t('hymn.by', { name: v.uploader })}</span>{/if}
			<span class="grow"></span>
			{#if admin}
				<form method="POST" action="?/dropVersion" use:enhance>
					<input type="hidden" name="versionId" value={v.id} />
					<button class="btn danger small" onclick={(e) => !confirm(t('confirm.version')) && e.preventDefault()}>
						{t('form.delete')}
					</button>
				</form>
			{/if}
		</div>
		{#if v.notes}<p class="muted">{v.notes}</p>{/if}

		{#each [{ list: v.chords, label: t('hymn.chords') }, { list: v.melody, label: t('hymn.melody') }, { list: v.slides, label: t('hymn.slides') }] as part}
			{#if part.list.length}
				{@const sheets = part.list.filter(isImage)}
				<div class="part">
					<h3>{part.label}</h3>
					{#if sheets.length}
						<a class="btn quiet small" href={link(sheets[0], 0, part.label, true)} download>
							{sheets.length > 1 ? t('hymn.downloadAll') : t('hymn.download')}
						</a>
					{/if}
				</div>
				<ul class="pages">
					{#each part.list as f, i (f.id)}
						<li>
							{#if isImage(f)}
								<button class="page" onclick={() => read(sheets, sheets.indexOf(f))}>
									<img src="/file/{f.id}" alt="{part.label} — {t('hymn.page', { n: i + 1 })}" loading="lazy" />
								</button>
								<a class="grab" href={link(f, i, part.label, true)} download title={t('hymn.download')} aria-label={t('hymn.download')}>
									<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a1 1 0 0 1 1 1v9.59l3.3-3.3a1 1 0 1 1 1.4 1.42l-5 5a1 1 0 0 1-1.4 0l-5-5a1 1 0 1 1 1.4-1.42l3.3 3.3V4a1 1 0 0 1 1-1zM4 19a1 1 0 0 1 1-1h14a1 1 0 1 1 0 2H5a1 1 0 0 1-1-1z" /></svg>
								</a>
							{:else}
								<div class="doc">
									<span class="type">{kindName(f)}</span>
									<span class="muted small">{t('hymn.page', { n: i + 1 })}</span>
									<div class="row tight">
										<a class="btn quiet small" href={link(f, i, part.label)} target="_blank" rel="noopener">{t('hymn.view')}</a>
										<a class="btn quiet small" href={link(f, i, part.label, true)} download>{t('hymn.download')}</a>
									</div>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		{/each}
	</section>
{/each}

<a class="btn quiet more" href="/upload?hymn={data.hymn.id}">{t('hymn.addVersion')}</a>

{#if reading}
	<div
		class="reader"
		role="group"
		aria-label={t('hymn.sheets')}
		ontouchstart={(e) => (touch = e.touches[0].clientX)}
		ontouchend={(e) => {
			const dx = e.changedTouches[0].clientX - touch;
			if (Math.abs(dx) > 50) step(dx > 0 ? 1 : -1);
		}}
	>
		<img src="/file/{reading.pages[reading.at].id}" alt="" />
		<div class="bar">
			<button class="btn quiet small" onclick={() => step(-1)} disabled={reading.at === 0}>{t('hymn.prev')}</button>
			<span>{reading.at + 1} / {reading.pages.length}</span>
			<button class="btn quiet small" onclick={() => step(1)} disabled={reading.at === reading.pages.length - 1}>
				{t('hymn.next')}
			</button>
			<a class="btn quiet small" href={link(reading.pages[reading.at], reading.at, data.hymn.name, true)} download>
				{t('hymn.download')}
			</a>
			<button class="btn small" onclick={stop}>{t('hymn.close')}</button>
		</div>
	</div>
{/if}

<style>
	.back { color: var(--ink-soft); font-size: 0.9rem; }
	.back:hover { color: var(--ink); }
	.head { display: flex; gap: 14px; align-items: flex-start; margin: 10px 0 8px; flex-wrap: wrap; }
	.head h1 { flex: 1; min-width: 50%; }
	.edit { margin-top: 10px; }
	.lead { margin: 0 0 10px; }
	.space { margin-top: 16px; }
	.credit {
		display: flex;
		gap: 14px;
		flex-wrap: wrap;
		background: var(--warn-bg);
		border: 1px solid var(--gold-edge);
		border-inline-start: 3px solid var(--gold);
		border-radius: 11px;
		padding: 10px 14px;
		margin: 0 0 12px;
		font-size: 0.92rem;
	}
	.marks { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
	.marks form { display: contents; }
	.addtags { margin-top: 12px; }
	.version { margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--rule); }
	.vhead h2 { font-size: 1.05rem; }
	.vhead select { width: auto; padding: 5px 10px; font-size: 0.88rem; }
	.grow { flex: 1; }
	.tight { gap: 6px; margin-top: 4px; }
	.part { display: flex; align-items: center; gap: 10px; margin: 18px 0 9px; }
	.part h3 { font-size: 0.9rem; color: var(--ink-soft); font-weight: 500; }
	.pages { list-style: none; display: flex; flex-wrap: wrap; gap: 12px; margin: 0; padding: 0; }
	.pages li { position: relative; }
	.page {
		width: 150px;
		aspect-ratio: 3 / 4;
		padding: 0;
		border: 1px solid var(--rule);
		border-radius: 4px;
		background: var(--card);
		box-shadow: var(--shadow-1);
		overflow: hidden;
		cursor: zoom-in;
		display: block;
		transition: box-shadow 0.2s ease, transform 0.2s ease;
	}
	.page:hover { transform: translateY(-3px); box-shadow: var(--shadow-2); }
	.page img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }
	.grab {
		position: absolute;
		top: 6px;
		inset-inline-end: 6px;
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 8px;
		background: color-mix(in srgb, var(--card) 88%, transparent);
		border: 1px solid var(--rule);
		opacity: 0;
		transition: opacity 0.15s ease;
	}
	.pages li:hover .grab, .grab:focus-visible { opacity: 1; }
	.grab svg { width: 15px; height: 15px; fill: var(--ink); }
	.doc {
		display: grid;
		gap: 2px;
		align-content: center;
		justify-items: center;
		width: 150px;
		aspect-ratio: 3 / 4;
		padding: 10px;
		border: 1px dashed var(--rule);
		border-radius: 4px;
		background: var(--card);
		text-align: center;
	}
	.type { font-weight: 600; color: var(--ochre); }
	.small { font-size: 0.8rem; }
	.more { margin-top: 26px; }
	.reader { position: fixed; inset: 0; z-index: 60; background: #100e0c; display: flex; flex-direction: column; }
	.reader img { flex: 1; min-height: 0; width: 100%; object-fit: contain; background: #fff; }
	.bar {
		display: flex;
		gap: 10px;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		padding: 10px;
		padding-bottom: max(10px, env(safe-area-inset-bottom));
		color: #f6f1e8;
		font-size: 0.9rem;
	}
	@media (max-width: 480px) {
		.grab { opacity: 1; }
	}
</style>
