<script lang="ts">
	import { goto } from '$app/navigation';
	import { deserialize } from '$app/forms';
	import { page } from '$app/state';
	import { KEYS, similarity } from '$lib/text';
	import { shrink } from '$lib/image';
	import TagPicker from '$lib/TagPicker.svelte';

	type Kind = 'chords' | 'melody';
	type Item = { file: File; preview: string };

	let { data } = $props();

	let name = $state('');
	let hymnId = $state<number | null>(null);
	let decided = $state(false); // the uploader has answered the "same hymn?" question
	let key = $state('');
	let uploader = $state('');
	let notes = $state('');
	let lyricsBy = $state('');
	let composedBy = $state('');
	let chosen = $state<{ id?: number; name: string }[]>([]);
	let sheets = $state<Record<Kind, Item[]>>({ chords: [], melody: [] });
	let busy = $state(false);
	let progress = $state('');
	let message = $state('');

	const groups: { kind: Kind; title: string; hint: string }[] = [
		{ kind: 'chords', title: 'الكوردات', hint: 'ورق الكلمات مع الكوردات (صور أو PDF)' },
		{ kind: 'melody', title: 'اللحن', hint: 'النوتة الموسيقية (صور أو PDF)' }
	];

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

	$effect(() => {
		const id = Number(page.url.searchParams.get('hymn'));
		const known = data.hymns.find((h) => h.id === id);
		if (known) { name = known.name; hymnId = known.id; decided = true; }
	});

	try { uploader ||= localStorage.getItem('uploader') ?? ''; } catch { /* private window */ }

	function add(kind: Kind, e: Event & { currentTarget: HTMLInputElement }) {
		for (const file of e.currentTarget.files ?? []) sheets[kind].push({ file, preview: URL.createObjectURL(file) });
		e.currentTarget.value = '';
	}
	function shift(list: Item[], i: number, by: number) {
		const j = i + by;
		if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
	}

	async function send(blob: Blob, type: string, label: string) {
		const res = await fetch(`/upload/file?name=${encodeURIComponent(label)}`, {
			method: 'POST',
			headers: { 'content-type': type },
			body: blob
		});
		if (!res.ok) throw new Error((await res.text()).slice(0, 120));
		return (await res.json()).id as string;
	}

	async function publish() {
		message = '';
		const all = groups.flatMap((g) => sheets[g.kind].map((s) => ({ ...s, kind: g.kind })));
		if (!name.trim()) return (message = 'اكتب اسم الترنيمة');
		if (!all.length) return (message = 'أضف ورقة كوردات أو لحن');
		if (alike.length && !decided) return (message = 'اختر: نسخة من ترنيمة موجودة أم ترنيمة جديدة؟');

		busy = true;
		try {
			try { localStorage.setItem('uploader', uploader); } catch { /* private window */ }

			const uploaded: { id: string; kind: Kind }[] = [];
			let thumb = '';
			for (const [i, item] of all.entries()) {
				progress = `يرفع الورقة ${i + 1} من ${all.length}`;
				const pdf = item.file.type === 'application/pdf';
				const body = pdf ? item.file : await shrink(item.file, 2000, 0.82);
				uploaded.push({ id: await send(body, pdf ? 'application/pdf' : 'image/jpeg', name), kind: item.kind });
				if (!thumb && !pdf) {
					progress = 'يجهّز صورة الغلاف';
					thumb = await send(await shrink(item.file, 500, 0.7), 'image/jpeg', `${name}-cover`);
				}
			}

			progress = 'يحفظ الترنيمة';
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

			const res = await fetch('?/default', { method: 'POST', body: form });
			const result = deserialize(await res.text());
			if (result.type === 'redirect') return goto(result.location, { invalidateAll: true });
			message = (result.type === 'failure' && (result.data?.message as string)) || 'تعذّر الحفظ. حاول ثانية.';
		} catch (e) {
			message = `تعذّر الرفع: ${(e as Error).message}`;
		}
		busy = false;
		progress = '';
	}
</script>

<div class="form">
	<h1>رفع ترنيمة</h1>
	<p class="muted lead">صوّر الورقة بموبايلك، واكتب الاسم. الباقي اختياري.</p>

	{#if !data.ready}
		<div class="warn">المكتبة لم تُربط بـ Google بعد، فلا يمكن الرفع الآن.</div>
	{/if}

	<label for="name">اسم الترنيمة</label>
	<input id="name" type="text" bind:value={name} autocomplete="off" oninput={() => { hymnId = null; decided = false; }} />

	{#if alike.length}
		<div class="warn">
			<p class="q">في ترانيم بنفس الاسم تقريباً. دي نسخة من واحدة منهم؟</p>
			{#each alike as h}
				<label class="pick">
					<input type="radio" bind:group={hymnId} value={h.id} onchange={() => (decided = true)} />
					أيوه، ضيفها لـ «{h.name}»
				</label>
			{/each}
			<label class="pick">
				<input type="radio" bind:group={hymnId} value={null} onchange={() => (decided = true)} />
				لأ، دي ترنيمة مختلفة
			</label>
		</div>
	{/if}

	<label for="key">المقام</label>
	<select id="key" bind:value={key}>
		<option value="">مش عارف المقام</option>
		{#each KEYS as k}<option>{k}</option>{/each}
	</select>

	<label for="tags">الوسوم</label>
	<TagPicker all={data.tags} bind:chosen />

	{#each groups as g}
		<section class="group">
			<h2>{g.title}</h2>
			<p class="muted hint">{g.hint}</p>
			<div class="row">
				<label class="btn big">
					صوّر الورقة
					<input type="file" accept="image/*" capture="environment" onchange={(e) => add(g.kind, e)} hidden />
				</label>
				<label class="btn quiet big">
					من الجهاز
					<input type="file" accept="image/*,application/pdf" multiple onchange={(e) => add(g.kind, e)} hidden />
				</label>
			</div>

			{#if sheets[g.kind].length}
				<ul class="thumbs">
					{#each sheets[g.kind] as s, i (s.preview)}
						<li>
							{#if s.file.type === 'application/pdf'}
								<span class="pdf">PDF</span>
							{:else}
								<img src={s.preview} alt="" />
							{/if}
							<span class="no">{i + 1}</span>
							<span class="tools">
								<button type="button" onclick={() => shift(sheets[g.kind], i, -1)} aria-label="قبل">‹</button>
								<button type="button" onclick={() => sheets[g.kind].splice(i, 1)} aria-label="حذف">×</button>
								<button type="button" onclick={() => shift(sheets[g.kind], i, 1)} aria-label="بعد">›</button>
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}

	{#if newHymn}
		<section class="group credit">
			<h2>من كنيستنا؟</h2>
			<p class="muted hint">لو الكلمات أو الألحان من خدام الكنيسة، اكتب أسماءهم ليظهروا على الترنيمة.</p>
			<label for="lyr">كلمات</label>
			<input id="lyr" type="text" bind:value={lyricsBy} />
			<label for="comp">ألحان</label>
			<input id="comp" type="text" bind:value={composedBy} />
		</section>
	{/if}

	<label for="who">اسمك</label>
	<input id="who" type="text" bind:value={uploader} placeholder="اختياري" />

	<label for="notes">ملاحظات</label>
	<input id="notes" type="text" bind:value={notes} placeholder="اختياري — مثلاً: كابو على 2" />

	{#if message}<p class="bad">{message}</p>{/if}
	<button class="btn block" onclick={publish} disabled={busy || !data.ready}>{busy ? progress : 'انشر الترنيمة'}</button>
</div>

<style>
	.form { max-width: 620px; margin: 0 auto; }
	.lead { margin: 4px 0 0; }
	.q { margin: 0 0 6px; font-weight: 500; }
	.pick { display: flex; gap: 8px; align-items: center; margin: 0; font-weight: 400; color: var(--ink); font-size: 0.92rem; }
	.pick input { width: auto; }
	.group { margin-top: 24px; padding: 16px; border: 1px solid var(--rule); border-radius: 14px; background: var(--card); }
	.group h2 { font-size: 1.05rem; }
	.credit { background: #fdfaf2; border-color: #ecdfc4; }
	.hint { margin: 2px 0 12px; }
	.big { flex: 1; padding: 16px; }
	.thumbs { list-style: none; display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0 0; padding: 0; }
	.thumbs li {
		position: relative;
		width: 96px;
		aspect-ratio: 3 / 4;
		border: 1px solid var(--rule);
		border-radius: 3px;
		overflow: hidden;
		background: var(--card);
	}
	.thumbs img { width: 100%; height: 100%; object-fit: cover; }
	.pdf { display: grid; place-items: center; height: 100%; font-size: 0.85rem; color: var(--ink-soft); }
	.no { position: absolute; top: 4px; inset-inline-start: 4px; background: var(--ink); color: #fff; border-radius: 5px; padding: 0 6px; font-size: 0.75rem; }
	.tools { position: absolute; inset-block-end: 0; inset-inline: 0; display: flex; background: rgb(36 31 27 / 0.82); }
	.tools button { flex: 1; border: 0; background: none; color: #fff; padding: 5px 0; cursor: pointer; font-size: 1rem; line-height: 1; }
</style>
