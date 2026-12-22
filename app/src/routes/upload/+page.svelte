<script lang="ts">
	import { goto } from '$app/navigation';
	import { deserialize } from '$app/forms';
	import { page } from '$app/state';
	import { KEYS, similarity } from '$lib/text';
	import { shrink } from '$lib/image';
	import { t } from '$lib/ui.svelte';
	import TagPicker from '$lib/TagPicker.svelte';

	type Kind = 'chords' | 'melody' | 'slides';
	type Item = { file: File; preview: string };

	let { data } = $props();

	let name = $state('');
	let hymnId = $state<number | null>(null);
	let decided = $state(false); // the person has answered the "same hymn?" question
	let key = $state('');
	let uploader = $state('');
	let notes = $state('');
	let lyricsBy = $state('');
	let composedBy = $state('');
	let chosen = $state<{ id?: number; name: string }[]>([]);
	let files = $state<Record<Kind, Item[]>>({ chords: [], melody: [], slides: [] });
	let busy = $state(false);
	let progress = $state('');
	let message = $state('');

	const groups = $derived([
		{ kind: 'chords' as Kind, title: t('hymn.chords'), hint: t('upload.chordsHint'), camera: true, accept: 'image/*,application/pdf' },
		{ kind: 'melody' as Kind, title: t('hymn.melody'), hint: t('upload.melodyHint'), camera: true, accept: 'image/*,application/pdf' },
		{
			kind: 'slides' as Kind,
			title: t('hymn.slides'),
			hint: t('upload.slidesHint'),
			camera: false,
			accept: '.pptx,.ppt,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint,application/pdf'
		}
	]);

	// Offer to file this under a hymn that is already in the library.
	const alike = $derived(
		name.trim().length < 2
			? []
			: data.hymns
					.map((h) => ({ h, score: similarity(h.name, name) }))
					.filter((x) => x.score > 0.55)
					.sort((a, b) => b.score - a.score)
					.slice(0, 3)
					.map((x) => x.h)
	);
	const newHymn = $derived(!hymnId);
	const chosenCount = $derived(groups.reduce((n, g) => n + files[g.kind].length, 0));

	$effect(() => {
		const id = Number(page.url.searchParams.get('hymn'));
		const known = data.hymns.find((h) => h.id === id);
		if (known) { name = known.name; hymnId = known.id; decided = true; }
	});

	try { uploader ||= localStorage.getItem('uploader') ?? ''; } catch { /* private window */ }

	function add(kind: Kind, e: Event & { currentTarget: HTMLInputElement }) {
		for (const file of e.currentTarget.files ?? []) files[kind].push({ file, preview: URL.createObjectURL(file) });
		e.currentTarget.value = '';
	}
	function shift(list: Item[], i: number, by: number) {
		const j = i + by;
		if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
	}
	const isImage = (f: File) => f.type.startsWith('image/');
	const label = (f: File) => (f.type.includes('pdf') ? 'PDF' : f.type.includes('presentation') || f.name.match(/\.pptx?$/i) ? 'PPT' : 'FILE');

	async function send(body: Blob, type: string, title: string) {
		const res = await fetch(`/upload/file?name=${encodeURIComponent(title)}`, {
			method: 'POST',
			headers: { 'content-type': type },
			body
		});
		if (!res.ok) throw new Error((await res.text()).slice(0, 120));
		return (await res.json()).id as string;
	}

	async function publish() {
		message = '';
		const all = groups.flatMap((g) => files[g.kind].map((item) => ({ ...item, kind: g.kind })));
		if (!name.trim()) return (message = t('upload.needName'));
		if (!all.length) return (message = t('upload.needFile'));
		if (alike.length && !decided) return (message = t('upload.needChoice'));

		busy = true;
		try {
			try { localStorage.setItem('uploader', uploader); } catch { /* private window */ }

			const uploaded: { id: string; kind: Kind; mime: string }[] = [];
			let thumb = '';
			for (const [i, item] of all.entries()) {
				progress = t('upload.sending', { i: i + 1, n: all.length });
				const image = isImage(item.file);
				const body = image ? await shrink(item.file, 2000, 0.82) : item.file;
				const type = image ? 'image/jpeg' : item.file.type || 'application/octet-stream';
				uploaded.push({ id: await send(body, type, name), kind: item.kind, mime: type });
				if (!thumb && image) {
					progress = t('upload.cover');
					thumb = await send(await shrink(item.file, 500, 0.7), 'image/jpeg', `${name}-cover`);
				}
			}

			progress = t('upload.saving');
			const form = new FormData();
			Object.entries({
				name: name.trim(),
				hymnId: hymnId ?? '',
				key,
				uploader: uploader.trim(),
				notes: notes.trim(),
				lyricsBy: newHymn ? lyricsBy.trim() : '',
				composedBy: newHymn ? composedBy.trim() : '',
				thumb,
				files: JSON.stringify(uploaded),
				tags: JSON.stringify(chosen)
			}).forEach(([k, v]) => form.append(k, String(v)));

			const res = await fetch('', { method: 'POST', body: form, headers: { 'x-sveltekit-action': 'true' } });
			const result = deserialize(await res.text());
			if (result.type === 'redirect') return goto(result.location, { invalidateAll: true });
			const why = result.type === 'failure' ? String(result.data?.message ?? '') : '';
			message = why === 'name' ? t('upload.needName') : why === 'files' ? t('upload.needFile') : t('upload.failed', { error: why });
		} catch (e) {
			message = t('upload.failed', { error: (e as Error).message });
		}
		busy = false;
		progress = '';
	}
</script>

<div class="form">
	<h1>{t('upload.title')}</h1>
	<p class="muted lead">{t('upload.lead')}</p>

	{#if !data.ready}<div class="warn">{t('setup.cannotUpload')}</div>{/if}

	<label for="name">{t('form.name')}</label>
	<input id="name" type="text" bind:value={name} autocomplete="off" oninput={() => { hymnId = null; decided = false; }} />

	{#if alike.length}
		<div class="warn">
			<p class="q">{t('upload.similar')}</p>
			{#each alike as h (h.id)}
				<label class="pick">
					<input type="radio" bind:group={hymnId} value={h.id} onchange={() => (decided = true)} />
					{t('upload.yes', { name: h.name })}
				</label>
			{/each}
			<label class="pick">
				<input type="radio" bind:group={hymnId} value={null} onchange={() => (decided = true)} />
				{t('upload.no')}
			</label>
		</div>
	{/if}

	<label for="key">{t('form.scale')}</label>
	<select id="key" bind:value={key}>
		<option value="">{t('form.unknownScale')}</option>
		{#each KEYS as k}<option>{k}</option>{/each}
	</select>

	<label for="tags">{t('form.tags')}</label>
	<TagPicker all={data.tags} bind:chosen />

	{#each groups as g (g.kind)}
		<section class="group" class:filled={files[g.kind].length > 0}>
			<div class="ghead">
				<h2>{g.title}</h2>
				{#if files[g.kind].length}<span class="count">{files[g.kind].length}</span>{/if}
			</div>
			<p class="muted hint">{g.hint}</p>
			<div class="row">
				{#if g.camera}
					<label class="btn big">
						{t('upload.photo')}
						<input type="file" accept="image/*" capture="environment" onchange={(e) => add(g.kind, e)} hidden />
					</label>
				{/if}
				<label class="btn quiet big">
					{g.camera ? t('upload.device') : t('upload.file')}
					<input type="file" accept={g.accept} multiple onchange={(e) => add(g.kind, e)} hidden />
				</label>
			</div>

			{#if files[g.kind].length}
				<ul class="thumbs">
					{#each files[g.kind] as item, i (item.preview)}
						<li>
							{#if isImage(item.file)}
								<img src={item.preview} alt="" />
							{:else}
								<span class="doc"><strong>{label(item.file)}</strong><span class="fname">{item.file.name}</span></span>
							{/if}
							<span class="no">{i + 1}</span>
							<span class="tools">
								<button type="button" onclick={() => shift(files[g.kind], i, -1)} aria-label={t('hymn.prev')}>‹</button>
								<button type="button" onclick={() => files[g.kind].splice(i, 1)} aria-label={t('form.delete')}>×</button>
								<button type="button" onclick={() => shift(files[g.kind], i, 1)} aria-label={t('hymn.next')}>›</button>
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}

	{#if newHymn}
		<section class="group credit">
			<h2>{t('upload.creditsTitle')}</h2>
			<p class="muted hint">{t('upload.creditsHint')}</p>
			<label for="lyr">{t('hymn.lyricsBy')}</label>
			<input id="lyr" type="text" bind:value={lyricsBy} />
			<label for="comp">{t('hymn.composedBy')}</label>
			<input id="comp" type="text" bind:value={composedBy} />
		</section>
	{/if}

	<label for="who">{t('form.yourName')} <span class="muted">({t('form.optional')})</span></label>
	<input id="who" type="text" bind:value={uploader} />

	<label for="notes">{t('form.notes')} <span class="muted">({t('form.optional')})</span></label>
	<input id="notes" type="text" bind:value={notes} placeholder={t('form.notesHint')} />

	{#if message}<p class="bad">{message}</p>{/if}
	<button class="btn block go" onclick={publish} disabled={busy || !data.ready}>
		{busy ? progress : t('upload.publish')}
		{#if !busy && chosenCount}<span class="badge">{chosenCount}</span>{/if}
	</button>
</div>

<style>
	.form { max-width: 620px; margin: 0 auto; }
	.lead { margin: 4px 0 0; }
	.q { margin: 0 0 6px; font-weight: 500; }
	.pick { display: flex; gap: 8px; align-items: center; margin: 0; font-weight: 400; color: var(--ink); font-size: 0.92rem; }
	.pick input { width: auto; }
	.group {
		margin-top: 18px;
		padding: 16px;
		border: 1px solid var(--rule);
		border-radius: 15px;
		background: var(--card);
		transition: border-color 0.2s ease;
	}
	.group.filled { border-color: var(--gold-edge); }
	.ghead { display: flex; align-items: center; gap: 8px; }
	.credit { background: var(--warn-bg); border-color: var(--gold-edge); }
	.hint { margin: 2px 0 12px; }
	.big { flex: 1; padding: 15px; }
	.go { margin-top: 22px; }
	.badge { background: color-mix(in srgb, currentColor 22%, transparent); border-radius: 999px; padding: 1px 9px; font-size: 0.85rem; }
	.thumbs { list-style: none; display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0 0; padding: 0; }
	.thumbs li {
		position: relative;
		width: 100px;
		aspect-ratio: 3 / 4;
		border: 1px solid var(--rule);
		border-radius: 4px;
		overflow: hidden;
		background: var(--paper-2);
	}
	.thumbs img { width: 100%; height: 100%; object-fit: cover; }
	.doc { display: grid; place-content: center; gap: 4px; height: 100%; padding: 8px; text-align: center; }
	.doc strong { font-size: 0.9rem; color: var(--ochre); }
	.fname { font-size: 0.65rem; color: var(--ink-soft); overflow: hidden; text-overflow: ellipsis; }
	.no { position: absolute; top: 4px; inset-inline-start: 4px; background: var(--ink); color: var(--paper); border-radius: 5px; padding: 0 6px; font-size: 0.75rem; }
	.tools { position: absolute; inset-block-end: 0; inset-inline: 0; display: flex; background: rgb(20 18 15 / 0.82); }
	.tools button { flex: 1; border: 0; background: none; color: #fff; padding: 5px 0; cursor: pointer; font-size: 1rem; line-height: 1; }
	.tools button:hover { background: rgb(255 255 255 / 0.12); }
</style>
