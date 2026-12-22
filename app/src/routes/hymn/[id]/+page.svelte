<script lang="ts">
	import { enhance } from '$app/forms';
	import { KEYS } from '$lib/text';
	import TagPicker from '$lib/TagPicker.svelte';

	let { data } = $props();
	const admin = $derived(data.admin);

	let adding = $state(false);
	let fresh = $state<{ id?: number; name: string }[]>([]);
	let editing = $state(false);

	// Full-screen reading: one page at a time, screen kept awake.
	let reading = $state<{ pages: string[]; at: number } | null>(null);
	let lock: WakeLockSentinel | null = null;
	let touch = 0;

	async function read(pages: string[], at: number) {
		reading = { pages, at };
		try { lock = (await navigator.wakeLock?.request('screen')) ?? null; } catch { /* unsupported */ }
	}
	function stop() { reading = null; lock?.release(); lock = null; }
	function step(by: number) {
		if (reading) reading.at = Math.max(0, Math.min(reading.pages.length - 1, reading.at + by));
	}
	const credit = $derived([data.hymn.lyricsBy, data.hymn.composedBy].filter(Boolean).length > 0);
</script>

<svelte:window
	onkeydown={(e) => {
		if (!reading) return;
		if (e.key === 'Escape') stop();
		if (e.key === 'ArrowLeft') step(1);
		if (e.key === 'ArrowRight') step(-1);
	}}
/>

<a class="back" href="/">المكتبة</a>

{#if editing}
	<form class="panel edit" method="POST" action="?/details" use:enhance={() => ({ result }) => (editing = false, location.reload())}>
		<label for="n">اسم الترنيمة</label>
		<input id="n" name="name" type="text" value={data.hymn.name} />
		<label for="l">كلمات</label>
		<input id="l" name="lyricsBy" type="text" value={data.hymn.lyricsBy} />
		<label for="c">ألحان</label>
		<input id="c" name="composedBy" type="text" value={data.hymn.composedBy} />
		<div class="row space">
			<button class="btn">احفظ</button>
			<button class="btn quiet" type="button" onclick={() => (editing = false)}>إلغاء</button>
		</div>
	</form>
{:else}
	<div class="head">
		<h1>{data.hymn.name}</h1>
		{#if admin}
			<div class="row">
				<button class="btn quiet small" onclick={() => (editing = true)}>تعديل</button>
				<form method="POST" action="?/dropHymn" use:enhance>
					<button class="btn danger small" onclick={(e) => !confirm('حذف الترنيمة وكل نسخها نهائياً؟') && e.preventDefault()}>
						حذف
					</button>
				</form>
			</div>
		{/if}
	</div>
{/if}

{#if credit}
	<p class="credit">
		{#if data.hymn.lyricsBy}<span>كلمات: <strong>{data.hymn.lyricsBy}</strong></span>{/if}
		{#if data.hymn.composedBy}<span>ألحان: <strong>{data.hymn.composedBy}</strong></span>{/if}
		<span class="muted">من خدام كنيستنا</span>
	</p>
{/if}

<div class="marks">
	{#each data.marks as m (m.id)}
		<span class="chip" class:waiting={!m.approved} title={m.approved ? '' : 'بانتظار موافقة المشرف'}>
			{m.name}{#if !m.approved}<span class="muted"> · بانتظار</span>{/if}
			{#if admin}
				<form method="POST" action="?/untag" use:enhance>
					<input type="hidden" name="tagId" value={m.id} />
					<button class="drop" aria-label="إزالة {m.name}">×</button>
				</form>
			{/if}
		</span>
	{/each}
	{#if !adding}
		<button class="chip" onclick={() => (adding = true)}>+ وسم</button>
	{/if}
</div>

{#if adding}
	<form
		class="panel addtags"
		method="POST"
		action="?/tags"
		use:enhance={() => ({ result }) => { adding = false; fresh = []; if (result.type === 'success') location.reload(); }}
	>
		<input type="hidden" name="tags" value={JSON.stringify(fresh)} />
		<TagPicker all={data.allTags} bind:chosen={fresh} />
		<div class="row space">
			<button class="btn" disabled={!fresh.length}>أضف</button>
			<button class="btn quiet" type="button" onclick={() => (adding = false, (fresh = []))}>إلغاء</button>
		</div>
	</form>
{/if}

{#each data.versions as v, n (v.id)}
	<section class="version">
		<div class="row vhead">
			<h2>{data.versions.length > 1 ? `نسخة ${n + 1}` : 'الورق'}</h2>
			{#if admin}
				<form method="POST" action="?/key" use:enhance={() => () => location.reload()}>
					<input type="hidden" name="versionId" value={v.id} />
					<select name="key" value={v.key} onchange={(e) => e.currentTarget.form?.requestSubmit()} aria-label="المقام">
						<option value="">مقام غير معروف</option>
						{#each KEYS as k}<option>{k}</option>{/each}
					</select>
				</form>
			{:else}
				<span class="key" class:none={!v.key}>{v.key || 'مقام غير معروف'}</span>
			{/if}
			{#if v.uploader}<span class="muted">رفعها {v.uploader}</span>{/if}
			<span class="grow"></span>
			{#if admin}
				<form method="POST" action="?/dropVersion" use:enhance>
					<input type="hidden" name="versionId" value={v.id} />
					<button class="btn danger small" onclick={(e) => !confirm('حذف هذه النسخة؟') && e.preventDefault()}>حذف</button>
				</form>
			{/if}
		</div>
		{#if v.notes}<p class="muted">{v.notes}</p>{/if}

		{#each [{ list: v.chords, label: 'الكوردات' }, { list: v.melody, label: 'اللحن' }] as part}
			{#if part.list.length}
				<h3 class="part">{part.label}</h3>
				<ul class="pages">
					{#each part.list as id, i (id)}
						<li>
							<button class="page" onclick={() => read(part.list, i)}>
								<img src="/file/{id}" alt="{part.label} — ورقة {i + 1}" loading="lazy" />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		{/each}
	</section>
{/each}

<a class="btn quiet more" href="/upload?hymn={data.hymn.id}">أضف نسخة أخرى لهذه الترنيمة</a>

{#if reading}
	<div
		class="reader"
		role="group"
		aria-label="عرض الورق"
		ontouchstart={(e) => (touch = e.touches[0].clientX)}
		ontouchend={(e) => {
			const dx = e.changedTouches[0].clientX - touch;
			if (Math.abs(dx) > 50) step(dx > 0 ? 1 : -1);
		}}
	>
		<img src="/file/{reading.pages[reading.at]}" alt="" />
		<div class="bar">
			<button class="btn quiet small" onclick={() => step(-1)} disabled={reading.at === 0}>السابقة</button>
			<span>{reading.at + 1} / {reading.pages.length}</span>
			<button class="btn quiet small" onclick={() => step(1)} disabled={reading.at === reading.pages.length - 1}>التالية</button>
			<button class="btn small" onclick={stop}>إغلاق</button>
		</div>
	</div>
{/if}

<style>
	.back { color: var(--ink-soft); font-size: 0.9rem; }
	.head { display: flex; gap: 14px; align-items: flex-start; margin: 10px 0 8px; flex-wrap: wrap; }
	.head h1 { flex: 1; min-width: 50%; }
	.edit { margin-top: 10px; }
	.space { margin-top: 16px; }
	.credit {
		display: flex;
		gap: 14px;
		flex-wrap: wrap;
		background: #fdfaf2;
		border: 1px solid #ecdfc4;
		border-inline-start: 3px solid var(--gold);
		border-radius: 10px;
		padding: 10px 14px;
		margin: 0 0 12px;
		font-size: 0.92rem;
	}
	.marks { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
	.marks form { display: contents; }
	.addtags { margin-top: 12px; }
	.version { margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--rule); }
	.vhead h2 { font-size: 1.05rem; }
	.vhead select { width: auto; padding: 5px 10px; font-size: 0.88rem; }
	.grow { flex: 1; }
	.part { font-size: 0.9rem; color: var(--ink-soft); font-family: var(--ui); font-weight: 500; margin: 16px 0 8px; }
	.pages { list-style: none; display: flex; flex-wrap: wrap; gap: 12px; margin: 0; padding: 0; }
	.page {
		width: 150px;
		aspect-ratio: 3 / 4;
		padding: 0;
		border: 1px solid var(--rule);
		border-radius: 3px;
		background: var(--card);
		box-shadow: var(--sheet-shadow);
		overflow: hidden;
		cursor: zoom-in;
	}
	.page img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }
	.more { margin-top: 26px; }
	.reader { position: fixed; inset: 0; z-index: 60; background: var(--ink); display: flex; flex-direction: column; }
	.reader img { flex: 1; min-height: 0; width: 100%; object-fit: contain; background: #fff; }
	.bar {
		display: flex;
		gap: 10px;
		align-items: center;
		justify-content: center;
		padding: 10px;
		padding-bottom: max(10px, env(safe-area-inset-bottom));
		color: #f6f1e8;
		font-size: 0.9rem;
	}
</style>
