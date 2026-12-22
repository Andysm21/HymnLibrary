<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { KEYS } from '$lib/text';
	import { shrink } from '$lib/image';
	import { t } from '$lib/ui.svelte';
	import TagPicker from '$lib/TagPicker.svelte';

	type Kind = 'chords' | 'melody' | 'slides';
	type File = { id: string; mime: string };

	let { data } = $props();
	const admin = $derived(data.admin);

	let adding = $state(false);
	let fresh = $state<{ id?: number; name: string }[]>([]);
	let editing = $state(false);
	let busy = $state('');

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

	// Upload straight into a version that already exists.
	async function attach(versionId: number, kind: Kind, e: Event & { currentTarget: HTMLInputElement }) {
		const picked = [...(e.currentTarget.files ?? [])];
		e.currentTarget.value = '';
		if (!picked.length) return;

		busy = t('hymn.uploading');
		try {
			const sent: { id: string; kind: Kind; mime: string }[] = [];
			for (const file of picked) {
				const image = file.type.startsWith('image/');
				const body = image ? await shrink(file, 2000, 0.82) : file;
				const mime = image ? 'image/jpeg' : file.type || 'application/octet-stream';
				const res = await fetch(`/upload/file?name=${encodeURIComponent(data.hymn.name)}`, {
					method: 'POST',
					headers: { 'content-type': mime },
					body
				});
				if (!res.ok) throw new Error((await res.text()).slice(0, 120));
				sent.push({ id: (await res.json()).id, kind, mime });
			}

			const form = new FormData();
			form.append('versionId', String(versionId));
			form.append('files', JSON.stringify(sent));
			const res = await fetch('?/addFiles', { method: 'POST', body: form, headers: { 'x-sveltekit-action': 'true' } });
			if (!res.ok) throw new Error(String(res.status));
			await invalidateAll();
		} catch (err) {
			alert(t('upload.failed', { error: (err as Error).message }));
		}
		busy = '';
	}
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

<div class="head">
	<h1>{data.hymn.name}</h1>
	{#if admin}
		<div class="row">
			<button class="btn small" class:quiet={!editing} onclick={() => (editing = !editing)}>
				{editing ? t('hymn.done') : t('hymn.editOn')}
			</button>
			{#if editing}
				<form method="POST" action="?/dropHymn" use:enhance>
					<button class="btn danger small" onclick={(e) => !confirm(t('confirm.hymn')) && e.preventDefault()}>
						{t('form.delete')}
					</button>
				</form>
			{/if}
		</div>
	{/if}
</div>

{#if editing}
	<p class="muted hint">{t('hymn.editHint')}</p>
	<form class="panel edit" method="POST" action="?/details" use:enhance={() => () => invalidateAll()}>
		<label for="n">{t('form.name')}</label>
		<input id="n" name="name" type="text" value={data.hymn.name} />
		<div class="two">
			<div>
				<label for="l">{t('hymn.lyricsBy')}</label>
				<input id="l" name="lyricsBy" type="text" value={data.hymn.lyricsBy} />
			</div>
			<div>
				<label for="c">{t('hymn.composedBy')}</label>
				<input id="c" name="composedBy" type="text" value={data.hymn.composedBy} />
			</div>
		</div>
		<button class="btn space">{t('form.save')}</button>
	</form>
{:else if credit}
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
			{#if admin && editing}
				<form method="POST" action="?/untag" use:enhance={() => () => invalidateAll()}>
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
		use:enhance={() => ({ result }) => { adding = false; fresh = []; if (result.type === 'success') invalidateAll(); }}
	>
		<p class="muted hint">{t('hymn.chooseTags')}</p>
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
			{#if !editing}
				<span class="key" class:none={!v.key}>{v.key || t('hymn.noScale')}</span>
				{#if v.uploader}<span class="muted">{t('hymn.by', { name: v.uploader })}</span>{/if}
			{/if}
			<span class="grow"></span>
			{#if admin && editing}
				<form method="POST" action="?/dropVersion" use:enhance={() => () => invalidateAll()}>
					<input type="hidden" name="versionId" value={v.id} />
					<button class="btn danger small" onclick={(e) => !confirm(t('confirm.version')) && e.preventDefault()}>
						{t('form.delete')}
					</button>
				</form>
			{/if}
		</div>

		{#if admin && editing}
			<form class="panel vedit" method="POST" action="?/version" use:enhance={() => () => invalidateAll()}>
				<input type="hidden" name="versionId" value={v.id} />
				<div class="three">
					<div>
						<label for="k{v.id}">{t('form.scale')}</label>
						<select id="k{v.id}" name="key" value={v.key}>
							<option value="">{t('form.unknownScale')}</option>
							{#each KEYS as k}<option>{k}</option>{/each}
						</select>
					</div>
					<div>
						<label for="u{v.id}">{t('form.addedBy')}</label>
						<input id="u{v.id}" name="uploader" type="text" value={v.uploader} />
					</div>
					<div>
						<label for="o{v.id}">{t('form.notes')}</label>
						<input id="o{v.id}" name="notes" type="text" value={v.notes} placeholder={t('form.notesHint')} />
					</div>
				</div>
				<button class="btn small space">{t('form.save')}</button>
			</form>
		{:else if v.notes}
			<p class="muted">{v.notes}</p>
		{/if}

		{#each [{ list: v.chords, label: t('hymn.chords'), kind: 'chords' as Kind, accept: 'image/*,application/pdf' }, { list: v.melody, label: t('hymn.melody'), kind: 'melody' as Kind, accept: 'image/*,application/pdf' }, { list: v.slides, label: t('hymn.slides'), kind: 'slides' as Kind, accept: '.pptx,.ppt,application/pdf' }] as part}
			{#if part.list.length || (admin && editing)}
				{@const sheets = part.list.filter(isImage)}
				<div class="part">
					<h3>{part.label}</h3>
					{#if sheets.length}
						<a class="btn quiet small" href={link(sheets[0], 0, part.label, true)} download>
							{sheets.length > 1 ? t('hymn.downloadAll') : t('hymn.download')}
						</a>
					{/if}
					{#if admin && editing}
						<label class="btn quiet small pick">
							+ {t('hymn.addFiles')}
							<input type="file" accept={part.accept} multiple hidden onchange={(e) => attach(v.id, part.kind, e)} />
						</label>
					{/if}
				</div>
				<ul class="pages">
					{#each part.list as f, i (f.id)}
						<li>
							{#if isImage(f)}
								<button class="page" onclick={() => read(sheets, sheets.indexOf(f))}>
									<img src="/file/{f.id}" alt="{part.label} — {t('hymn.page', { n: i + 1 })}" loading="lazy" />
								</button>
							{:else}
								<div class="doc">
									<span class="type">{kindName(f)}</span>
									<span class="muted tiny">{t('hymn.page', { n: i + 1 })}</span>
									<div class="row tight">
										<a class="btn quiet small" href={link(f, i, part.label)} target="_blank" rel="noopener">{t('hymn.view')}</a>
										<a class="btn quiet small" href={link(f, i, part.label, true)} download>{t('hymn.download')}</a>
									</div>
								</div>
							{/if}

							{#if admin && editing}
								<form class="corner" method="POST" action="?/dropPage" use:enhance={() => () => invalidateAll()}>
									<input type="hidden" name="fileId" value={f.id} />
									<button class="kill" aria-label={t('form.delete')} onclick={(e) => !confirm(t('confirm.page')) && e.preventDefault()}>×</button>
								</form>
							{:else if isImage(f)}
								<a class="corner grab" href={link(f, i, part.label, true)} download aria-label={t('hymn.download')}>
									<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a1 1 0 0 1 1 1v9.59l3.3-3.3a1 1 0 1 1 1.4 1.42l-5 5a1 1 0 0 1-1.4 0l-5-5a1 1 0 1 1 1.4-1.42l3.3 3.3V4a1 1 0 0 1 1-1zM4 19a1 1 0 0 1 1-1h14a1 1 0 1 1 0 2H5a1 1 0 0 1-1-1z" /></svg>
								</a>
							{/if}
						</li>
					{/each}
					{#if !part.list.length}<li class="none muted">—</li>{/if}
				</ul>
			{/if}
		{/each}
	</section>
{/each}

<a class="btn quiet more" href="/upload?hymn={data.hymn.id}">{t('hymn.addVersion')}</a>

{#if busy}<div class="toast">{busy}</div>{/if}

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
	.back:hover { color: var(--lapis); }
	.head { display: flex; gap: 14px; align-items: flex-start; margin: 10px 0 8px; flex-wrap: wrap; }
	.head h1 { flex: 1; min-width: 50%; }
	.hint { margin: 0 0 10px; }
	.edit, .vedit { margin-top: 10px; animation: open 0.28s cubic-bezier(0.2, 0.7, 0.3, 1) both; }
	@keyframes open { from { opacity: 0; transform: translateY(-6px); } }
	.vedit { margin-bottom: 4px; }
	.two, .three { display: grid; gap: 0 14px; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); }
	.space { margin-top: 16px; }
	.credit {
		display: flex;
		gap: 14px;
		flex-wrap: wrap;
		background: var(--gold-wash);
		border: 1px solid var(--gold-edge);
		border-inline-start: 3px solid var(--gold);
		border-radius: 12px;
		padding: 10px 14px;
		margin: 0 0 12px;
		font-size: 0.92rem;
	}
	.marks { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; }
	.marks form { display: contents; }
	.addtags { margin-top: 12px; }
	.version { margin-top: 28px; padding-top: 22px; border-top: 1px solid var(--rule); }
	.vhead h2 { font-size: 1.08rem; }
	.grow { flex: 1; }
	.tight { gap: 6px; margin-top: 4px; }
	.part { display: flex; align-items: center; gap: 10px; margin: 18px 0 9px; flex-wrap: wrap; }
	.part h3 { font-size: 0.9rem; color: var(--ink-soft); font-weight: 500; }
	.pick { cursor: pointer; }
	.pages { list-style: none; display: flex; flex-wrap: wrap; gap: 12px; margin: 0; padding: 0; }
	.pages li { position: relative; }
	.none { font-size: 0.85rem; padding: 6px 0; }
	.page {
		width: 152px;
		aspect-ratio: 3 / 4;
		padding: 0;
		border: 1px solid var(--rule);
		border-radius: 6px;
		background: var(--card);
		box-shadow: var(--shadow-1);
		overflow: hidden;
		cursor: zoom-in;
		display: block;
		transition: box-shadow 0.25s ease, transform 0.25s ease, border-color 0.25s ease;
	}
	.page:hover { transform: translateY(-5px); box-shadow: var(--shadow-2); border-color: var(--gold-edge); }
	.page img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }

	.corner {
		position: absolute;
		top: 7px;
		inset-inline-end: 7px;
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 9px;
	}
	.grab {
		background: color-mix(in srgb, var(--card) 90%, transparent);
		border: 1px solid var(--rule);
		opacity: 0;
		transition: opacity 0.18s ease;
	}
	.pages li:hover .grab, .grab:focus-visible { opacity: 1; }
	.grab svg { width: 15px; height: 15px; fill: var(--ink); }
	.kill {
		width: 30px;
		height: 30px;
		border-radius: 9px;
		border: 1px solid color-mix(in srgb, var(--rose) 45%, transparent);
		background: var(--card);
		color: var(--rose);
		font-size: 1.1rem;
		line-height: 1;
		cursor: pointer;
		box-shadow: var(--shadow-1);
		transition: background-color 0.18s ease, transform 0.14s ease;
	}
	.kill:hover { background: var(--rose-wash); }
	.kill:active { transform: scale(0.92); }

	.doc {
		display: grid;
		gap: 2px;
		align-content: center;
		justify-items: center;
		width: 152px;
		aspect-ratio: 3 / 4;
		padding: 10px;
		border: 1px dashed var(--rule);
		border-radius: 6px;
		background: var(--card);
		text-align: center;
	}
	.type { font-weight: 600; color: var(--lapis); }
	.tiny { font-size: 0.78rem; }
	.more { margin-top: 28px; }

	.toast {
		position: fixed;
		inset-block-end: calc(22px + env(safe-area-inset-bottom));
		inset-inline-start: 50%;
		translate: -50% 0;
		z-index: 70;
		padding: 11px 20px;
		border-radius: 999px;
		background: var(--ink);
		color: var(--bg);
		font-size: 0.9rem;
		box-shadow: var(--shadow-2);
		animation: pop 0.25s cubic-bezier(0.2, 0.7, 0.3, 1) both;
	}
	@keyframes pop { from { opacity: 0; transform: translateY(10px); } }

	.reader { position: fixed; inset: 0; z-index: 80; background: #080b16; display: flex; flex-direction: column; animation: fade 0.22s ease both; }
	@keyframes fade { from { opacity: 0; } }
	.reader img { flex: 1; min-height: 0; width: 100%; object-fit: contain; background: #fff; }
	.bar {
		display: flex;
		gap: 10px;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		padding: 10px;
		padding-bottom: max(10px, env(safe-area-inset-bottom));
		color: #eef1fb;
		font-size: 0.9rem;
	}
	@media (max-width: 480px) {
		.grab { opacity: 1; }
	}
</style>
