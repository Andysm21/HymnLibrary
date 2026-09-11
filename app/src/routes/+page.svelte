<script lang="ts">
	import { onMount } from 'svelte';
	import { sb, fileUrl } from '$lib/supabase';
	import { KEYS, norm } from '$lib/util';

	type Hymn = {
		id: number; name: string; lyrics_by: string | null; composed_by: string | null;
		versions: { key: string | null; thumb: string | null }[]; hymn_tags: { tag_id: number; approved: boolean }[];
	};
	let hymns = $state<Hymn[]>([]);
	let tags = $state<{ id: number; name: string }[]>([]);
	let loading = $state(true);
	let err = $state('');
	let q = $state('');
	let key = $state('');
	let sel = $state<number[]>([]);

	onMount(async () => {
		const [h, t] = await Promise.all([
			sb.from('hymns').select('id,name,lyrics_by,composed_by,versions(key,thumb),hymn_tags(tag_id,approved)').order('name'),
			sb.from('tags').select('id,name').eq('approved', true).order('name')
		]);
		if (h.error) err = h.error.message;
		// Tags waiting for admin approval don't affect search or filters yet.
		hymns = ((h.data as Hymn[]) ?? []).map((x) => ({ ...x, hymn_tags: x.hymn_tags.filter((t) => t.approved !== false) }));
		tags = t.data ?? [];
		loading = false;
	});

	// Every word typed must match the name, a tag, or a key (e.g. "العذراء G").
	function matches(h: Hymn, word: string) {
		const w = norm(word);
		return (
			norm(h.name).includes(w) ||
			norm((h.lyrics_by ?? '') + (h.composed_by ?? '')).includes(w) ||
			h.hymn_tags.some((t) => norm(tagName(t.tag_id) ?? '').includes(w)) ||
			h.versions.some((v) => v.key?.toLowerCase() === word.toLowerCase())
		);
	}
	const words = $derived(q.trim().split(/\s+/).filter(Boolean));
	const shown = $derived(
		hymns.filter(
			(h) =>
				(norm(h.name).includes(norm(q)) || words.every((w) => matches(h, w))) &&
				(!key || h.versions.some((v) => (key === '?' ? !v.key : v.key === key))) &&
				sel.every((id) => h.hymn_tags.some((t) => t.tag_id === id))
		)
	);
	const tagName = (id: number) => tags.find((t) => t.id === id)?.name;
	const active = $derived(!!q || !!key || sel.length > 0);
	const reset = () => ((q = ''), (key = ''), (sel = []));
	const toggle =(id: number) => (sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
</script>

<section class="hero">
	<h1>ابحث عن ترنيمة</h1>
	<p>Search by name, key, or tag · {hymns.length} ترنيمة</p>
	<div class="row">
		<input bind:value={q} placeholder="🔍 اسم، وسم، أو مقام... / Name, tag, or key..." style="flex:3;min-width:200px" />
		<select bind:value={key} style="flex:1;min-width:130px">
			<option value="">كل المقامات · Key</option>
			<option value="?">❓ غير معروف</option>
			{#each KEYS as k}<option>{k}</option>{/each}
		</select>
		{#if active}
			<button class="btn gold" onclick={reset}>✕ مسح البحث · Reset</button>
		{/if}
	</div>
</section>

<div style="margin-bottom:16px">
	{#each tags as t}
		<button class="tag" class:on={sel.includes(t.id)} onclick={() => toggle(t.id)}>{t.name}</button>
	{/each}
</div>

{#if loading}
	<p class="meta">جارِ التحميل...</p>
{:else if err}
	<p class="error">{err}</p>
{:else if !shown.length}
	<div class="card" style="text-align:center">
		<p>لا توجد نتائج · No results</p>
		<div class="row" style="justify-content:center">
			{#if active}<button class="btn ghost" onclick={reset}>✕ مسح البحث</button>{/if}
			<a class="btn" href="/upload">+ رفع ترنيمة جديدة</a>
		</div>
	</div>
{:else}
	<div class="grid">
		{#each shown as h (h.id)}
			{@const thumb = h.versions.find((v) => v.thumb)?.thumb}
			<a class="card hymn" href="/hymn/{h.id}">
				<div class="thumb">
					{#if thumb}<img src={fileUrl(thumb)} alt="" loading="lazy" />{:else}🎼{/if}
				</div>
				<div class="body">
					<h3>{h.name}</h3>
					<div class="row">
						{#each h.versions as v}<span class="key" class:unknown={!v.key}>{v.key ?? '❓'}</span>{/each}
						<span class="meta">{h.versions.length} نسخة</span>
					</div>
					<div style="margin-top:6px">
						{#each h.hymn_tags as t}{#if tagName(t.tag_id)}<span class="tag">{tagName(t.tag_id)}</span>{/if}{/each}
					</div>
				</div>
			</a>
		{/each}
	</div>
{/if}

<style>
	.hymn { padding: 0; overflow: hidden; transition: .2s; display: block; }
	.hymn:hover { transform: translateY(-4px); box-shadow: 0 14px 34px #0f172a1f; border-color: #d4a73c88; }
	.thumb {
		height: 140px; display: flex; align-items: center; justify-content: center; font-size: 44px;
		background: linear-gradient(135deg, #eef2ff, #fdf6e3); overflow: hidden;
	}
	.thumb img { width: 100%; height: 100%; object-fit: cover; object-position: top; }
	.body { padding: 12px 16px 16px; }
	h3 { margin: 0 0 8px; font-size: 17px; }
</style>
