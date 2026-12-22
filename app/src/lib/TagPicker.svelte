<script lang="ts">
	import { normalize, similarity } from '$lib/text';

	type Tag = { id?: number; name: string; approved?: boolean };
	let { all = [], chosen = $bindable([]) }: { all: Tag[]; chosen: Tag[] } = $props();

	let typed = $state('');
	let open = $state(false);

	const free = $derived(all.filter((t) => !chosen.some((c) => normalize(c.name) === normalize(t.name))));
	const matches = $derived(typed.trim() ? free.filter((t) => normalize(t.name).includes(normalize(typed))) : free);
	// Nothing contains the text: offer the closest spellings before making a new tag.
	const close = $derived(
		typed.trim() && !matches.length
			? free
					.map((t) => ({ t, score: similarity(t.name, typed) }))
					.filter((x) => x.score > 0.45)
					.sort((a, b) => b.score - a.score)
					.slice(0, 4)
					.map((x) => x.t)
			: []
	);

	function take(t: Tag) {
		chosen.push(t);
		typed = '';
	}
</script>

<div
	class="picker"
	onfocusin={() => (open = true)}
	onfocusout={(e) => {
		if (!e.currentTarget.contains(e.relatedTarget as Node)) open = false;
	}}
>
	<div class="field" class:open>
		{#each chosen as t, i (t.name)}
			<span class="chip on">
				{t.name}{t.id ? '' : ' (جديد)'}
				<button type="button" class="drop" aria-label="إزالة {t.name}" onclick={() => chosen.splice(i, 1)}>×</button>
			</span>
		{/each}
		<input
			bind:value={typed}
			placeholder={chosen.length ? 'أضف وسم' : 'اختر وسم أو ابحث'}
			autocomplete="off"
			onkeydown={(e) => {
				if (e.key === 'Enter' && matches[0]) { e.preventDefault(); take(matches[0]); }
				if (e.key === 'Escape') open = false;
			}}
		/>
	</div>

	{#if open}
		<div class="list">
			{#each matches as t (t.name)}
				<button type="button" class="line" onclick={() => take(t)}>
					{t.name}{#if t.approved === false}<span class="muted"> · بانتظار الموافقة</span>{/if}
				</button>
			{/each}

			{#if typed.trim() && !matches.length}
				{#if close.length}
					<p class="muted note">لا يوجد «{typed.trim()}». هل تقصد:</p>
					{#each close as t (t.name)}
						<button type="button" class="line" onclick={() => take(t)}>{t.name}</button>
					{/each}
				{/if}
				<div class="make">
					<p>الوسم «<strong>{typed.trim()}</strong>» غير موجود.</p>
					<button type="button" class="btn small" onclick={() => take({ name: typed.trim() })}>أضف وسم جديد</button>
				</div>
			{:else if !matches.length}
				<p class="muted note">تم اختيار كل الوسوم.</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	.picker { position: relative; }
	.field {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
		align-items: center;
		min-height: 48px;
		padding: 6px 10px;
		background: var(--card);
		border: 1px solid var(--rule);
		border-radius: 10px;
	}
	.field.open { border-color: var(--ochre); box-shadow: 0 0 0 3px rgb(176 57 43 / 0.14); }
	.field input { flex: 1; min-width: 130px; border: 0; padding: 6px 2px; background: none; }
	.field input:focus { box-shadow: none; }
	.list {
		position: absolute;
		inset-inline: 0;
		top: calc(100% + 6px);
		z-index: 20;
		max-height: 270px;
		overflow-y: auto;
		background: var(--card);
		border: 1px solid var(--rule);
		border-radius: 12px;
		box-shadow: 0 12px 30px -12px rgb(36 31 27 / 0.35);
		padding: 5px;
	}
	.line {
		display: block;
		width: 100%;
		text-align: start;
		padding: 10px 12px;
		border: 0;
		border-radius: 8px;
		background: none;
		cursor: pointer;
	}
	.line:hover { background: #f4f0e9; }
	.note { padding: 8px 12px; margin: 0; }
	.make { padding: 10px 12px; background: #fdf8ea; border-radius: 8px; display: grid; gap: 8px; justify-items: start; }
	.make p { margin: 0; font-size: 0.92rem; }
</style>
