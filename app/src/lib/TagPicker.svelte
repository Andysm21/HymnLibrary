<script lang="ts">
	import { onMount } from 'svelte';
	import { sb } from '$lib/supabase';
	import { norm } from '$lib/util';

	type Tag = { id: number; name: string; approved?: boolean };
	let { chosen = $bindable([]) }: { chosen: Tag[] } = $props();

	let all = $state<Tag[]>([]);
	let q = $state('');
	let open = $state(false);
	let similar = $state<Tag[]>([]);
	let checking = $state(false);
	let adding = $state(false);
	let err = $state('');
	let timer: ReturnType<typeof setTimeout>;

	onMount(async () => {
		const { data } = await sb.from('tags').select('id,name,approved').order('name');
		all = data ?? [];
	});

	const available = $derived(all.filter((t) => !chosen.some((c) => c.id === t.id)));
	const filtered = $derived(q.trim() ? available.filter((t) => norm(t.name).includes(norm(q))) : available);
	const exact = $derived(all.some((t) => norm(t.name) === norm(q)));

	// Nothing contains the text → ask the database for similar spellings.
	$effect(() => {
		const text = q.trim();
		clearTimeout(timer);
		similar = [];
		if (!text || filtered.length) return;
		checking = true;
		timer = setTimeout(async () => {
			const { data } = await sb.rpc('similar_tags', { q: text });
			similar = (data ?? []).filter((s: Tag) => !chosen.some((c) => c.id === s.id));
			checking = false;
		}, 250);
	});

	function pick(t: Tag) {
		chosen.push(t);
		q = '';
		err = '';
	}

	async function addNew() {
		const name = q.trim();
		if (!name || exact) return;
		adding = true;
		const { data, error } = await sb.from('tags').insert({ name }).select('id,name,approved').single();
		adding = false;
		if (error) return (err = error.message);
		all.push(data);
		pick(data);
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') open = false;
		if (e.key !== 'Enter') return;
		e.preventDefault();
		if (filtered[0]) pick(filtered[0]);
	}
</script>

<div
	class="picker"
	onfocusin={() => (open = true)}
	onfocusout={(e) => {
		if (!e.currentTarget.contains(e.relatedTarget as Node)) open = false;
	}}
>
	<div class="box" class:open>
		{#each chosen as t, i (t.id)}
			<span class="tag on" class:pending={t.approved === false}>
				{t.name}
				<button type="button" class="x" title="حذف" onclick={() => chosen.splice(i, 1)}>✕</button>
			</span>
		{/each}
		<input bind:value={q} onkeydown={onKey} placeholder={chosen.length ? 'أضف وسم...' : '🔍 اختر أو ابحث عن وسم...'} autocomplete="off" />
		<span class="caret">▾</span>
	</div>

	{#if open}
		<div class="menu">
			{#each filtered as t (t.id)}
				<button type="button" class="item" onclick={() => pick(t)}>
					{t.name}{#if t.approved === false}<span class="meta"> · جديد</span>{/if}
				</button>
			{/each}

			{#if q.trim() && !filtered.length}
				{#if checking}
					<p class="meta pad">...</p>
				{:else if similar.length}
					<p class="meta pad">لا يوجد «{q.trim()}» — هل تقصد:</p>
					{#each similar as t (t.id)}
						<button type="button" class="item" onclick={() => pick(t)}>{t.name}</button>
					{/each}
					<button type="button" class="item add" onclick={addNew} disabled={adding}>+ لا، أضف «{q.trim()}» كوسم جديد</button>
				{:else}
					<div class="pad prompt">
						<p style="margin:0 0 8px">الوسم «<b>{q.trim()}</b>» غير موجود. هل تريد إضافته؟</p>
						<button type="button" class="btn sm" onclick={addNew} disabled={adding}>✓ نعم، أضف الوسم</button>
						<button type="button" class="btn ghost sm" onclick={() => (q = '')}>إلغاء</button>
					</div>
				{/if}
			{:else if !filtered.length}
				<p class="meta pad">تم اختيار كل الوسوم</p>
			{/if}
			{#if err}<p class="error pad">{err}</p>{/if}
		</div>
	{/if}
</div>

<style>
	.picker { position: relative; }
	.box {
		display: flex; flex-wrap: wrap; align-items: center; gap: 2px; min-height: 48px; padding: 4px 8px;
		border: 1px solid var(--line); border-radius: 12px; background: #fff; cursor: text;
	}
	.box.open { border-color: var(--accent2); box-shadow: 0 0 0 4px #d4a73c33; }
	.box input { flex: 1; min-width: 140px; border: 0; box-shadow: none; padding: 8px 4px; }
	.caret { color: var(--mute); padding: 0 4px; }
	.x { background: none; border: 0; padding: 0 2px; cursor: pointer; font: inherit; color: inherit; opacity: .7; }
	.menu {
		position: absolute; inset-inline: 0; top: calc(100% + 6px); z-index: 20; max-height: 280px; overflow-y: auto;
		background: #fff; border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 14px 34px #0f172a26; padding: 6px;
	}
	.item {
		display: block; width: 100%; text-align: start; background: none; border: 0; padding: 10px 12px;
		border-radius: 8px; font: inherit; cursor: pointer;
	}
	.item:hover { background: #eef2ff; }
	.item.add { color: #9a3412; font-weight: 600; }
	.pad { padding: 8px 12px; margin: 0; }
	.prompt { background: #fffbeb; border-radius: 8px; }
</style>
