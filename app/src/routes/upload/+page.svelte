<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { sb } from '$lib/supabase';
	import { KEYS, compress } from '$lib/util';
	import TagPicker from '$lib/TagPicker.svelte';

	type Match = { id: number; name: string; score: number };
	type Kind = 'chords' | 'melody';
	type Item = { file: File; url: string };

	let name = $state('');
	let key = $state('');
	let uploader = $state('');
	let notes = $state('');
	let lyricsBy = $state('');
	let composedBy = $state('');
	let matches = $state<Match[]>([]);
	let target = $state<number | null>(null); // existing hymn id → add as version; null → new hymn
	let chosen = $state<{ id: number; name: string; approved?: boolean }[]>([]);
	let files = $state<Record<Kind, Item[]>>({ chords: [], melody: [] });
	let busy = $state(false);
	let progress = $state('');
	let msg = $state('');
	let t1: ReturnType<typeof setTimeout>;

	const sections: { kind: Kind; title: string; sub: string }[] = [
		{ kind: 'chords', title: '🎸 الكوردات · Chords', sub: 'ورق الكلمات مع الكوردات' },
		{ kind: 'melody', title: '🎼 اللحن · Melody', sub: 'النوتة الموسيقية' }
	];

	onMount(async () => {
		try { uploader = localStorage.getItem('uploader') ?? ''; } catch {}
		const id = page.url.searchParams.get('hymn');
		if (id) {
			const { data } = await sb.from('hymns').select('id,name').eq('id', id).single();
			if (data) { name = data.name; matches = [{ ...data, score: 1 }]; target = data.id; }
		}
	});

	function onName() {
		clearTimeout(t1);
		t1 = setTimeout(async () => {
			if (name.trim().length < 2) return (matches = [], (target = null));
			const { data } = await sb.rpc('similar_hymns', { q: name });
			matches = data ?? [];
			target = matches[0]?.score >= 0.6 ? matches[0].id : null;
		}, 300);
	}

	function pick(kind: Kind, e: Event & { currentTarget: HTMLInputElement }) {
		for (const f of e.currentTarget.files ?? []) files[kind].push({ file: f, url: URL.createObjectURL(f) });
		e.currentTarget.value = '';
	}
	function move(list: Item[], i: number, d: number) {
		const j = i + d;
		if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
	}

	async function submit() {
		msg = '';
		const all = [...files.chords.map((f) => ({ ...f, kind: 'chords' as Kind })), ...files.melody.map((f) => ({ ...f, kind: 'melody' as Kind }))];
		if (!name.trim()) return (msg = 'اكتب اسم الترنيمة');
		if (!all.length) return (msg = 'أضف ورقة كوردات أو لحن واحدة على الأقل');
		busy = true;
		try {
			try { localStorage.setItem('uploader', uploader); } catch {}
			// 1. Upload files first (anon users can't update rows later).
			const folder = crypto.randomUUID();
			const rows: { path: string; kind: Kind; position: number }[] = [];
			let thumb: string | null = null;
			for (const [i, { file, kind }] of all.entries()) {
				progress = `رفع الملف ${i + 1} من ${all.length}...`;
				const pdf = file.type === 'application/pdf';
				const path = `${folder}/${kind}-${i}.${pdf ? 'pdf' : 'jpg'}`;
				const body = pdf ? file : await compress(file, 2000, 0.82);
				const { error } = await sb.storage.from('sheets').upload(path, body, { contentType: pdf ? 'application/pdf' : 'image/jpeg' });
				if (error) throw error;
				rows.push({ path, kind, position: i });
				if (!thumb && !pdf) {
					thumb = `${folder}/thumb.jpg`;
					await sb.storage.from('sheets').upload(thumb, await compress(file, 480, 0.7), { contentType: 'image/jpeg' });
				}
			}
			progress = 'حفظ البيانات...';
			// 2. Hymn (existing or new)
			let hymnId = target;
			if (!hymnId) {
				const { data, error } = await sb
					.from('hymns')
					.insert({ name: name.trim(), lyrics_by: lyricsBy.trim() || null, composed_by: composedBy.trim() || null })
					.select('id')
					.single();
				if (error) throw error;
				hymnId = data.id;
			}
			// 3. Version + pages
			const { data: v, error: ve } = await sb
				.from('versions')
				.insert({ hymn_id: hymnId, key: key || null, uploader: uploader.trim() || null, notes: notes.trim() || null, thumb })
				.select('id')
				.single();
			if (ve) throw ve;
			const { error: pe } = await sb.from('pages').insert(rows.map((r) => ({ ...r, version_id: v.id })));
			if (pe) throw pe;
			// 4. Tags (already exist — new ones were added by the picker)
			if (chosen.length)
				await sb.from('hymn_tags').upsert(chosen.map((t) => ({ hymn_id: hymnId, tag_id: t.id })), { ignoreDuplicates: true });
			goto(`/hymn/${hymnId}`);
		} catch (e) {
			msg = 'حدث خطأ: ' + (e as Error).message;
		}
		busy = false;
		progress = '';
	}
</script>

<div class="card" style="max-width:660px;margin:auto">
	<h1 style="margin:0 0 4px;font-size:24px">رفع ترنيمة</h1>
	<p class="meta" style="margin:0">Upload a hymn — takes less than a minute</p>

	<label for="name">اسم الترنيمة · Name</label>
	<input id="name" bind:value={name} oninput={onName} placeholder="مثال: يا مريم البكر" autocomplete="off" />
	{#if matches.length}
		<div class="hint">
			⚠ توجد ترانيم مشابهة — هل هي نفس الترنيمة؟
			{#each matches as m}
				<label class="opt"><input type="radio" bind:group={target} value={m.id} /> نعم، أضف كنسخة جديدة لـ <b>{m.name}</b></label>
			{/each}
			<label class="opt"><input type="radio" bind:group={target} value={null} /> لا، ترنيمة جديدة مختلفة</label>
		</div>
	{/if}

	<label for="key">المقام · Key</label>
	<select id="key" bind:value={key}>
		<option value="">❓ غير معروف / Unknown</option>
		{#each KEYS as k}<option>{k}</option>{/each}
	</select>

	<p class="lbl">الوسوم · Tags</p>
	<TagPicker bind:chosen />

	{#each sections as s}
		<div class="section">
			<p class="lbl" style="margin-top:0">{s.title} <span class="meta">— {s.sub} (صور أو PDF)</span></p>
			<div class="row">
				<label class="btn big" style="margin:0">📷 صوّر<small>Take photo</small>
					<input type="file" accept="image/*" capture="environment" onchange={(e) => pick(s.kind, e)} hidden />
				</label>
				<label class="btn big ghost" style="margin:0">🖼 من الجهاز<small>Images / PDF</small>
					<input type="file" accept="image/*,application/pdf" multiple onchange={(e) => pick(s.kind, e)} hidden />
				</label>
			</div>
			{#if files[s.kind].length}
				<div class="files">
					{#each files[s.kind] as f, i (f.url)}
						<div class="f">
							{#if f.file.type === 'application/pdf'}<div class="pdf">📄</div>{:else}<img src={f.url} alt="" />{/if}
							<span class="n">{i + 1}</span>
							<div class="ctl">
								<button onclick={() => move(files[s.kind], i, -1)} title="قبل">→</button>
								<button onclick={() => files[s.kind].splice(i, 1)} title="حذف">✕</button>
								<button onclick={() => move(files[s.kind], i, 1)} title="بعد">←</button>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/each}

	{#if !target}
		<div class="section credits">
			<p class="lbl" style="margin-top:0">✍ من كنيستنا؟ · By our church? <span class="meta">(اختياري)</span></p>
			<p class="meta" style="margin:0 0 6px">لو الترنيمة من تأليف أو تلحين أحد من الكنيسة — تقديراً لتعبهم 🙏</p>
			<label for="lyr" style="margin-top:6px">كلمات · Lyrics by</label>
			<input id="lyr" bind:value={lyricsBy} placeholder="مثال: مينا جرجس، ماريا عادل" />
			<label for="comp">ألحان · Composed by</label>
			<input id="comp" bind:value={composedBy} placeholder="مثال: بيشوي فايز" />
		</div>
	{/if}

	<label for="who">اسمك · Your name <span class="meta">(اختياري)</span></label>
	<input id="who" bind:value={uploader} placeholder="مثال: مينا" />
	<label for="notes">ملاحظات · Notes <span class="meta">(اختياري)</span></label>
	<input id="notes" bind:value={notes} placeholder="مثال: كابو على 2" />

	{#if msg}<p class="error">{msg}</p>{/if}
	<button class="btn" style="margin-top:20px;width:100%;padding:16px;font-size:18px" onclick={submit} disabled={busy}>
		{busy ? progress : '⬆ نشر · Publish'}
	</button>
</div>

<style>
	.lbl { font-weight: 600; margin: 16px 0 6px; }
	.section { margin-top: 18px; padding: 14px; border: 1px solid var(--line); border-radius: 14px; background: #fafbff; }
	.credits { background: #fffdf5; border-color: #f3e3b3; }
	.opt { font-weight: 400; display: flex; gap: 8px; align-items: center; margin: 6px 0 0; }
	.opt input { width: auto; }
	.big small { font-size: 12px; opacity: .8; font-weight: 400; }
	.files { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 12px; }
	.f { position: relative; width: 100px; height: 134px; border-radius: 10px; overflow: hidden; border: 1px solid var(--line); background: #fff; }
	.f img { width: 100%; height: 100%; object-fit: cover; }
	.pdf { display: flex; align-items: center; justify-content: center; height: 100%; font-size: 36px; }
	.n { position: absolute; top: 4px; inset-inline-start: 4px; background: var(--accent); color: #fff; border-radius: 6px; padding: 0 7px; font-size: 12px; }
	.ctl { position: absolute; bottom: 0; inset-inline: 0; display: flex; background: #0f172acc; }
	.ctl button { flex: 1; background: none; border: 0; color: #fff; padding: 6px 0; cursor: pointer; font-size: 14px; }
</style>
