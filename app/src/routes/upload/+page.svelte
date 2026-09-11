<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { sb } from '$lib/supabase';
	import { KEYS, norm, compress } from '$lib/util';

	type Match = { id: number; name: string; score: number };
	type Tag = { id?: number; name: string };

	let name = $state('');
	let key = $state('');
	let uploader = $state('');
	let notes = $state('');
	let matches = $state<Match[]>([]);
	let target = $state<number | null>(null); // existing hymn id → add as version; null → new hymn
	let tagQ = $state('');
	let tagSug = $state<Match[]>([]);
	let chosen = $state<Tag[]>([]);
	let files = $state<{ file: File; url: string }[]>([]);
	let busy = $state(false);
	let progress = $state('');
	let msg = $state('');
	let t1: ReturnType<typeof setTimeout>, t2: ReturnType<typeof setTimeout>;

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

	function onTag() {
		clearTimeout(t2);
		t2 = setTimeout(async () => {
			if (!tagQ.trim()) return (tagSug = []);
			const { data } = await sb.rpc('similar_tags', { q: tagQ });
			tagSug = (data ?? []).filter((s: Match) => !chosen.some((c) => c.name === s.name));
		}, 200);
	}
	function addTag(t: Tag) {
		t.name = t.name.trim();
		if (t.name && !chosen.some((c) => norm(c.name) === norm(t.name))) chosen.push(t);
		tagQ = '';
		tagSug = [];
	}
	function onTagKey(e: KeyboardEvent) {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		addTag(tagSug.find((s) => norm(s.name) === norm(tagQ)) ?? { name: tagQ });
	}

	function pick(e: Event & { currentTarget: HTMLInputElement }) {
		for (const f of e.currentTarget.files ?? []) files.push({ file: f, url: URL.createObjectURL(f) });
		e.currentTarget.value = '';
	}
	function move(i: number, d: number) {
		const j = i + d;
		if (j < 0 || j >= files.length) return;
		[files[i], files[j]] = [files[j], files[i]];
	}

	async function submit() {
		msg = '';
		if (!name.trim()) return (msg = 'اكتب اسم الترنيمة');
		if (!files.length) return (msg = 'أضف ورقة واحدة على الأقل');
		busy = true;
		try {
			try { localStorage.setItem('uploader', uploader); } catch {}
			// 1. Upload files first (anon users can't update rows later).
			const folder = crypto.randomUUID();
			const paths: string[] = [];
			let thumb: string | null = null;
			for (const [i, { file }] of files.entries()) {
				progress = `رفع الورقة ${i + 1} من ${files.length}...`;
				const pdf = file.type === 'application/pdf';
				const path = `${folder}/${i}.${pdf ? 'pdf' : 'jpg'}`;
				const body = pdf ? file : await compress(file, 2000, 0.82);
				const { error } = await sb.storage.from('sheets').upload(path, body, { contentType: pdf ? 'application/pdf' : 'image/jpeg' });
				if (error) throw error;
				paths.push(path);
				if (!thumb && !pdf) {
					thumb = `${folder}/thumb.jpg`;
					await sb.storage.from('sheets').upload(thumb, await compress(file, 480, 0.7), { contentType: 'image/jpeg' });
				}
			}
			progress = 'حفظ البيانات...';
			// 2. Hymn (existing or new)
			let hymnId = target;
			if (!hymnId) {
				const { data, error } = await sb.from('hymns').insert({ name: name.trim() }).select('id').single();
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
			const { error: pe } = await sb.from('pages').insert(paths.map((path, position) => ({ version_id: v.id, path, position })));
			if (pe) throw pe;
			// 4. Tags (new ones are created unapproved)
			for (const t of chosen) {
				let tagId = t.id;
				if (!tagId) {
					const ins = await sb.from('tags').insert({ name: t.name }).select('id').single();
					tagId = ins.data?.id ?? (await sb.from('tags').select('id').eq('name', t.name).single()).data?.id;
				}
				if (tagId) await sb.from('hymn_tags').upsert({ hymn_id: hymnId, tag_id: tagId }, { ignoreDuplicates: true });
			}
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
	<p class="meta" style="margin:0">Upload a hymn sheet — takes less than a minute</p>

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

	<label for="tag">الوسوم · Tags</label>
	<input id="tag" bind:value={tagQ} oninput={onTag} onkeydown={onTagKey} placeholder="اكتب وسم... مثال: العذراء" autocomplete="off" />
	{#if tagQ.trim()}
		<div class="hint">
			{#if tagSug.length}
				هل تقصد:
				{#each tagSug as s}<button class="tag" onclick={() => addTag(s)}>{s.name}</button>{/each}
				<br />
			{/if}
			<button class="tag pending" onclick={() => addTag({ name: tagQ })}>+ «{tagQ.trim()}» وسم جديد</button>
		</div>
	{/if}
	<div style="margin-top:6px">
		{#each chosen as t, i}
			<span class="tag on" class:pending={!t.id}>
				{t.name}{t.id ? '' : ' (جديد)'}
				<span class="x" role="button" tabindex="0" title="حذف" onclick={() => chosen.splice(i, 1)} onkeydown={() => {}}>✕</span>
			</span>
		{/each}
	</div>

	<p style="font-weight:600;margin:16px 0 6px">الأوراق · Pages</p>
	<div class="row">
		<label class="btn big" style="margin:0">📷 صوّر الورقة<small>Take photo</small>
			<input type="file" accept="image/*" capture="environment" onchange={pick} hidden />
		</label>
		<label class="btn big ghost" style="margin:0">🖼 من الجهاز<small>Choose files</small>
			<input type="file" accept="image/*,application/pdf" multiple onchange={pick} hidden />
		</label>
	</div>
	{#if files.length}
		<div class="files">
			{#each files as f, i (f.url)}
				<div class="f">
					{#if f.file.type === 'application/pdf'}<div class="pdf">📄</div>{:else}<img src={f.url} alt="" />{/if}
					<span class="n">{i + 1}</span>
					<div class="ctl">
						<button onclick={() => move(i, -1)} title="قبل">→</button>
						<button onclick={() => files.splice(i, 1)} title="حذف">✕</button>
						<button onclick={() => move(i, 1)} title="بعد">←</button>
					</div>
				</div>
			{/each}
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
