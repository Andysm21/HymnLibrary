<script lang="ts">
	import { normalize, similarity } from '$lib/text';
	import { t } from '$lib/ui.svelte';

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
		{#each chosen as tag, i (tag.name)}
			<span class="chip on">
				{tag.name}{tag.id ? '' : ` (${t('tag.new')})`}
				<button type="button" class="drop" aria-label={tag.name} onclick={() => chosen.splice(i, 1)}>×</button>
			</span>
		{/each}
		<input
			bind:value={typed}
			placeholder={chosen.length ? t('tag.more') : t('tag.choose')}
			autocomplete="off"
			onkeydown={(e) => {
				if (e.key === 'Enter' && matches[0]) { e.preventDefault(); take(matches[0]); }
				if (e.key === 'Escape') open = false;
			}}
		/>
	</div>

	{#if open}
		<div class="list">
			{#each matches as tag (tag.name)}
				<button type="button" class="line" onclick={() => take(tag)}>
					{tag.name}{#if tag.approved === false}<span class="muted"> · {t('hymn.waiting')}</span>{/if}
				</button>
			{/each}

			{#if typed.trim() && !matches.length}
				{#if close.length}
					<p class="muted note">{t('tag.didYouMean', { q: typed.trim() })}</p>
					{#each close as tag (tag.name)}
						<button type="button" class="line" onclick={() => take(tag)}>{tag.name}</button>
					{/each}
				{/if}
				<div class="make">
					<p>{t('tag.missing', { q: typed.trim() })}</p>
					<button type="button" class="btn small" onclick={() => take({ name: typed.trim() })}>{t('tag.addNew')}</button>
				</div>
			{:else if !matches.length}
				<p class="muted note">{t('tag.allPicked')}</p>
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
	.line:hover { background: var(--paper-2); }
	.note { padding: 8px 12px; margin: 0; }
	.make { padding: 10px 12px; background: var(--warn-bg); border-radius: 8px; display: grid; gap: 8px; justify-items: start; }
	.make p { margin: 0; font-size: 0.92rem; }
</style>
