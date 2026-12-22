<script lang="ts">
	import { normalize } from '$lib/text';

	let { data } = $props();
	let query = $state('');
	let picked = $state<number[]>([]);

	const tagName = (id: number) => data.tags.find((t) => t.id === id)?.name ?? '';
	const words = $derived(query.trim().split(/\s+/).filter(Boolean));

	// One box searches names, credits, tags and musical keys together.
	function hit(h: (typeof data.hymns)[number], word: string) {
		const w = normalize(word);
		return (
			normalize(h.name).includes(w) ||
			normalize(h.credit).includes(w) ||
			h.tagIds.some((id) => normalize(tagName(id)).includes(w)) ||
			h.keys.some((k) => k.toLowerCase() === word.toLowerCase())
		);
	}

	const shown = $derived(
		data.hymns.filter(
			(h) =>
				(normalize(h.name).includes(normalize(query)) || words.every((w) => hit(h, w))) &&
				picked.every((id) => h.tagIds.includes(id))
		)
	);
	const filtering = $derived(!!query || picked.length > 0);
	const clear = () => ((query = ''), (picked = []));
	const toggle = (id: number) => (picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
</script>

{#if !data.ready}
	<div class="panel">
		<h1>المكتبة لم تُربط بعد</h1>
		<p class="muted">
			أضف بيانات Google في إعدادات الموقع (Environment Variables) ثم أعد النشر: GOOGLE_CLIENT_ID,
			GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, DRIVE_FOLDER_ID, SHEET_ID, ADMIN_USER, ADMIN_PASSWORD.
		</p>
	</div>
{:else}
	<div class="find">
		<input
			type="search"
			bind:value={query}
			placeholder="ابحث باسم الترنيمة، وسم، أو مقام"
			aria-label="ابحث"
		/>
		{#if filtering}<button class="btn quiet" onclick={clear}>مسح</button>{/if}
	</div>

	{#if data.tags.length}
		<div class="tagrow">
			{#each data.tags as t}
				<button class="chip" aria-pressed={picked.includes(t.id)} onclick={() => toggle(t.id)}>{t.name}</button>
			{/each}
		</div>
	{/if}

	<p class="muted tally">
		{shown.length}
		{shown.length === 1 ? 'ترنيمة' : 'ترنيمة'}{filtering ? ` من ${data.hymns.length}` : ''}
	</p>

	{#if !shown.length}
		<div class="panel empty">
			<h2>لا توجد نتائج</h2>
			<p class="muted">
				{filtering ? 'جرّب كلمة أقل أو امسح البحث.' : 'ابدأ برفع أول ترنيمة وصورة ورقتها.'}
			</p>
			<div class="row">
				{#if filtering}<button class="btn quiet" onclick={clear}>مسح البحث</button>{/if}
				<a class="btn" href="/upload">رفع ترنيمة</a>
			</div>
		</div>
	{:else}
		<ul class="shelf">
			{#each shown as h (h.id)}
				<li>
					<a class="sheet" href="/hymn/{h.id}">
						<span class="scan">
							{#if h.thumb}
								<img src="/file/{h.thumb}" alt="" loading="lazy" />
							{:else}
								<span class="blank" aria-hidden="true">♪</span>
							{/if}
							<span class="keys">
								{#each h.keys as k}<span class="key" class:none={!k}>{k || '؟'}</span>{/each}
							</span>
						</span>
						<span class="title">{h.name}</span>
						<span class="muted sub">
							{h.sheets > 1 ? `${h.sheets} نسخ` : 'نسخة واحدة'}{h.credit ? ` · ${h.credit}` : ''}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
{/if}

<style>
	.find { display: flex; gap: 10px; align-items: center; }
	.find input { font-size: 1.05rem; padding: 15px 18px; border-radius: 12px; }
	.tagrow {
		display: flex;
		gap: 7px;
		margin-top: 14px;
		overflow-x: auto;
		padding-bottom: 4px;
		scrollbar-width: thin;
	}
	.tally { margin: 16px 0 10px; }
	.empty { text-align: center; display: grid; gap: 12px; justify-items: center; }

	.shelf {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: clamp(14px, 2.5vw, 22px);
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
	}
	.sheet { display: grid; gap: 7px; }
	/* The scan itself is the card: paper proportions, a real page edge. */
	.scan {
		position: relative;
		display: block;
		aspect-ratio: 3 / 4;
		background: var(--card);
		border: 1px solid var(--rule);
		border-radius: 3px;
		box-shadow: var(--sheet-shadow);
		overflow: hidden;
		transition: box-shadow 0.18s ease, transform 0.18s ease;
	}
	.sheet:hover .scan { transform: translateY(-3px); box-shadow: 0 2px 2px rgb(36 31 27 / 0.07), 0 14px 26px -10px rgb(36 31 27 / 0.3); }
	.scan img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }
	.blank {
		display: grid;
		place-items: center;
		height: 100%;
		font-size: 2rem;
		color: var(--rule);
	}
	.keys { position: absolute; inset-block-end: 7px; inset-inline-start: 7px; display: flex; gap: 4px; flex-wrap: wrap; }
	.title { font-family: var(--display); font-size: 1rem; line-height: 1.35; }
	.sub { font-size: 0.8rem; }
</style>
