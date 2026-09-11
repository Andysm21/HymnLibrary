<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { sb, fileUrl, deleteVersion } from '$lib/supabase';
	import { auth } from '$lib/auth.svelte';
	import { KEYS } from '$lib/util';
	import TagPicker from '$lib/TagPicker.svelte';

	type Page = { id: number; path: string; position: number; kind: 'chords' | 'melody' };
	type Version = { id: number; key: string | null; uploader: string | null; notes: string | null; created_at: string; pages: Page[] };
	type Hymn = {
		id: number; name: string; lyrics_by: string | null; composed_by: string | null; versions: Version[];
		hymn_tags: { approved: boolean; tags: { id: number; name: string; approved: boolean } }[];
	};

	let hymn = $state<Hymn | null>(null);
	let err = $state('');
	let viewer = $state<{ pages: Page[]; i: number } | null>(null);
	let wake: WakeLockSentinel | null = null;

	const id = $derived(Number(page.params.id));
	$effect(() => {
		load(id);
	});

	async function load(id: number) {
		const { data, error } = await sb
			.from('hymns')
			.select('id,name,lyrics_by,composed_by,versions(id,key,uploader,notes,created_at,pages(id,path,position,kind)),hymn_tags(approved,tags(id,name,approved))')
			.eq('id', id)
			.single();
		if (error) return (err = error.message);
		data.versions.sort((a: Version, b: Version) => a.created_at.localeCompare(b.created_at));
		data.versions.forEach((v: Version) => v.pages.sort((a, b) => a.position - b.position));
		hymn = data as unknown as Hymn;
	}

	const isPdf = (p: Page) => p.path.endsWith('.pdf');

	async function open(pages: Page[], i: number) {
		viewer = { pages: pages.filter((p) => !isPdf(p)), i };
		try { wake = await navigator.wakeLock?.request('screen'); } catch {}
	}
	function close() {
		viewer = null;
		wake?.release();
	}
	function step(d: number) {
		if (viewer) viewer.i = Math.max(0, Math.min(viewer.pages.length - 1, viewer.i + d));
	}
	let touchX = 0;

	// Admin actions
	async function rename() {
		const name = prompt('الاسم الجديد', hymn!.name);
		if (name?.trim()) { await sb.from('hymns').update({ name: name.trim() }).eq('id', id); load(id); }
	}
	// Anyone can add tags to an existing hymn. Once approval is switched on,
	// a database trigger marks non-admin additions as pending.
	let adding = $state(false);
	let newTags = $state<{ id: number; name: string; approved?: boolean }[]>([]);
	let saving = $state(false);
	let addMsg = $state('');

	async function saveTags() {
		if (!newTags.length) return (adding = false);
		saving = true;
		let by = '';
		try { by = localStorage.getItem('uploader') ?? ''; } catch {}
		const { error } = await sb
			.from('hymn_tags')
			.upsert(newTags.map((t) => ({ hymn_id: id, tag_id: t.id, added_by: by || null })), { ignoreDuplicates: true });
		saving = false;
		if (error) return (addMsg = error.message);
		addMsg = '';
		newTags = [];
		adding = false;
		load(id);
	}

	async function editCredits() {
		const lyrics_by = prompt('كلمات · Lyrics by (اتركه فارغاً للحذف)', hymn!.lyrics_by ?? '');
		if (lyrics_by === null) return;
		const composed_by = prompt('ألحان · Composed by (اتركه فارغاً للحذف)', hymn!.composed_by ?? '');
		if (composed_by === null) return;
		await sb.from('hymns').update({ lyrics_by: lyrics_by.trim() || null, composed_by: composed_by.trim() || null }).eq('id', id);
		load(id);
	}
	const groups = [
		{ kind: 'chords', title: '🎸 الكوردات · Chords' },
		{ kind: 'melody', title: '🎼 اللحن · Melody' }
	] as const;
	async function setKey(v: Version, key: string) {
		await sb.from('versions').update({ key: key || null }).eq('id', v.id);
		v.key = key || null;
	}
	async function delVersion(v: Version) {
		if (!confirm('حذف هذه النسخة نهائياً؟')) return;
		await deleteVersion(v.id);
		load(id);
	}
	async function delHymn() {
		if (!confirm('حذف الترنيمة وكل نسخها نهائياً؟')) return;
		for (const v of hymn!.versions) await deleteVersion(v.id);
		await sb.from('hymns').delete().eq('id', id);
		goto('/');
	}
	async function removeTag(tagId: number) {
		await sb.from('hymn_tags').delete().eq('hymn_id', id).eq('tag_id', tagId);
		load(id);
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (!viewer) return;
		if (e.key === 'Escape') close();
		// RTL: left arrow = next page
		if (e.key === 'ArrowLeft') step(1);
		if (e.key === 'ArrowRight') step(-1);
	}}
/>

<a class="btn ghost sm" href="/">→ رجوع</a>

{#if err}
	<p class="error">{err}</p>
{:else if hymn}
	<div class="row" style="margin:16px 0 4px">
		<h1 style="margin:0">{hymn.name}</h1>
		{#if auth.admin}
			<button class="btn ghost sm" onclick={rename}>✏ تعديل الاسم</button>
			<button class="btn danger sm" onclick={delHymn}>🗑 حذف الترنيمة</button>
		{/if}
	</div>
	<div class="row" style="gap:4px">
		{#each hymn.hymn_tags as ht}
			<span class="tag" class:pending={!ht.approved || !ht.tags.approved} title={ht.approved ? '' : 'بانتظار موافقة المشرف'}>
				{ht.tags.name}{#if !ht.approved}<span class="meta"> ⏳</span>{/if}
				{#if auth.admin}<button class="x" onclick={() => removeTag(ht.tags.id)}>✕</button>{/if}
			</span>
		{/each}
		{#if !adding}
			<button class="btn ghost sm" onclick={() => (adding = true)}>+ إضافة وسوم</button>
		{/if}
	</div>

	{#if adding}
		<div class="card" style="margin-top:10px;padding:14px">
			<p class="meta" style="margin:0 0 8px">اختر وسوم لإضافتها لهذه الترنيمة</p>
			<TagPicker bind:chosen={newTags} />
			{#if addMsg}<p class="error">{addMsg}</p>{/if}
			<div class="row" style="margin-top:10px">
				<button class="btn" onclick={saveTags} disabled={saving}>{saving ? '...' : '✓ حفظ'}</button>
				<button class="btn ghost" onclick={() => ((adding = false), (newTags = []))}>إلغاء</button>
			</div>
		</div>
	{/if}

	{#if hymn.lyrics_by || hymn.composed_by}
		<div class="credits">
			<span class="heart">🙏</span>
			<div>
				{#if hymn.lyrics_by}<div>✍ كلمات: <b>{hymn.lyrics_by}</b></div>{/if}
				{#if hymn.composed_by}<div>🎵 ألحان: <b>{hymn.composed_by}</b></div>{/if}
				<div class="meta">من خدام كنيستنا — شكراً لتعبكم</div>
			</div>
			{#if auth.admin}<button class="btn ghost sm" style="margin-inline-start:auto" onclick={editCredits}>✏</button>{/if}
		</div>
	{:else if auth.admin}
		<button class="btn ghost sm" style="margin-top:10px" onclick={editCredits}>+ إضافة المؤلف / الملحن</button>
	{/if}

	{#each hymn.versions as v, n (v.id)}
		<div class="card" style="margin-top:16px">
			<div class="row">
				<b>النسخة {n + 1}</b>
				{#if auth.admin}
					<select value={v.key ?? ''} onchange={(e) => setKey(v, e.currentTarget.value)} style="width:auto;padding:4px 8px">
						<option value="">❓ غير معروف</option>
						{#each KEYS as k}<option>{k}</option>{/each}
					</select>
				{:else}
					<span class="key" class:unknown={!v.key}>{v.key ?? '❓ Key غير معروف'}</span>
				{/if}
				{#if v.uploader}<span class="meta">رفعها {v.uploader}</span>{/if}
				<span style="margin-inline-start:auto"></span>
				{#if v.pages.some((p) => !isPdf(p))}
					<button class="btn gold sm" onclick={() => open(v.pages, 0)}>⛶ عرض كامل</button>
				{/if}
				{#if auth.admin}<button class="btn danger sm" onclick={() => delVersion(v)}>🗑</button>{/if}
			</div>
			{#if v.notes}<p class="meta">{v.notes}</p>{/if}
			{#each groups as g}
				{@const list = v.pages.filter((p) => (p.kind ?? 'chords') === g.kind)}
				{#if list.length}
					<p class="group">{g.title}</p>
					<div class="pages">
						{#each list as p, i (p.id)}
							{#if isPdf(p)}
								<a class="pg pdf" href={fileUrl(p.path)} target="_blank">📄 PDF</a>
							{:else}
								<button class="pg" onclick={() => open(list, list.filter((x) => !isPdf(x)).indexOf(p))}>
									<img src={fileUrl(p.path)} alt="ورقة {i + 1}" loading="lazy" />
								</button>
							{/if}
						{/each}
					</div>
				{/if}
			{/each}
		</div>
	{/each}

	<a class="btn" style="margin-top:18px" href="/upload?hymn={hymn.id}">+ إضافة نسخة جديدة</a>
{:else}
	<p class="meta">جارِ التحميل...</p>
{/if}

{#if viewer}
	<div
		class="viewer"
		role="dialog"
		tabindex="-1"
		ontouchstart={(e) => (touchX = e.touches[0].clientX)}
		ontouchend={(e) => {
			const dx = e.changedTouches[0].clientX - touchX;
			if (Math.abs(dx) > 50) step(dx > 0 ? 1 : -1);
		}}
	>
		<img src={fileUrl(viewer.pages[viewer.i].path)} alt="" />
		<div class="bar">
			<button class="btn ghost sm" onclick={() => step(-1)} disabled={viewer.i === 0}>→</button>
			<span>{viewer.i + 1} / {viewer.pages.length}</span>
			<button class="btn ghost sm" onclick={() => step(1)} disabled={viewer.i === viewer.pages.length - 1}>←</button>
			<button class="btn gold sm" onclick={close}>✕ إغلاق</button>
		</div>
	</div>
{/if}

<style>
	.pages { display: flex; gap: 12px; flex-wrap: wrap; }
	.group { font-weight: 700; margin: 16px 0 8px; color: var(--accent); }
	.credits {
		display: flex; gap: 12px; align-items: center; margin-top: 14px; padding: 14px 16px; border-radius: 14px;
		background: linear-gradient(135deg, #fffbeb, #fdf6e3); border: 1px solid #f3e3b3;
	}
	.heart { font-size: 28px; }
	.x { background: none; border: 0; padding: 0 2px; font: inherit; color: inherit; cursor: pointer; opacity: .7; }
	.pg {
		width: 150px; height: 200px; border: 1px solid var(--line); border-radius: 10px; overflow: hidden;
		padding: 0; background: #fff; cursor: zoom-in; box-shadow: var(--sh); transition: .2s;
		display: flex; align-items: center; justify-content: center; font-size: 20px;
	}
	.pg:hover { transform: scale(1.04); }
	.pg img { width: 100%; height: 100%; object-fit: cover; object-position: top; }
	.viewer { position: fixed; inset: 0; z-index: 50; background: #0f172a; display: flex; flex-direction: column; }
	.viewer img { flex: 1; min-height: 0; object-fit: contain; background: #fff; width: 100%; }
	.bar { display: flex; gap: 12px; justify-content: center; align-items: center; padding: 10px; color: #fff; }
</style>
