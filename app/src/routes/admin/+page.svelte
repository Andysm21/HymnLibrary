<script lang="ts">
	import { enhance } from '$app/forms';
	import { t } from '$lib/ui.svelte';
	import { KEYS } from '$lib/text';

	let { data, form } = $props();
	const reload = () => () => location.reload();
</script>

{#if !data.signedIn}
	<form class="panel signin" method="POST" action="?/login" use:enhance={reload}>
		<h1>{t('admin.signIn')}</h1>
		<p class="muted">{t('admin.signInHint')}</p>
		<label for="u">{t('admin.user')}</label>
		<input id="u" name="user" type="text" autocomplete="username" />
		<label for="p">{t('admin.password')}</label>
		<input id="p" name="password" type="password" autocomplete="current-password" />
		{#if form?.message}<p class="bad">{form.message}</p>{/if}
		<button class="btn block" style="margin-top:18px">{t('admin.enter')}</button>
	</form>
{:else if !data.ready}
	<div class="panel"><h1>{t('setup.title')}</h1></div>
{:else}
	<div class="head">
		<h1>{t('admin.title')}</h1>
		<span class="muted">
			{t('admin.stats', { hymns: data.counts.hymns, versions: data.counts.versions, pages: data.counts.pages, tags: data.counts.tags })}
		</span>
		<span class="grow"></span>
		<a class="btn quiet small" href="/admin/backup">{t('admin.backup')}</a>
		<form method="POST" action="?/logout" use:enhance><button class="btn quiet small">{t('admin.signOut')}</button></form>
	</div>

	<div class="board">
		<section class="panel">
			<h2>{t('admin.noScale')} <span class="count">{data.noKey.length}</span></h2>
			<p class="muted">{t('admin.noScaleHint')}</p>
			{#each data.noKey as v (v.id)}
				<form class="line" method="POST" action="?/key" use:enhance={reload}>
					<input type="hidden" name="versionId" value={v.id} />
					<a class="grow" href="/hymn/{v.hymnId}">{v.hymn}</a>
					{#if v.uploader}<span class="muted">{v.uploader}</span>{/if}
					<select name="key" aria-label={t('hymn.scale')}>
						<option value="">{t('admin.choose')}</option>
						{#each KEYS as k}<option>{k}</option>{/each}
					</select>
					<button class="btn small">{t('form.save')}</button>
				</form>
			{:else}
				<p class="muted">{t('admin.allHaveScale')}</p>
			{/each}
		</section>

		<section class="panel">
			<h2>{t('admin.pending')} <span class="count">{data.pendingLinks.length + data.pendingTags.length}</span></h2>
			{#each data.pendingLinks as l (l.hymnId + '-' + l.tagId)}
				<div class="line">
					<span class="grow"><a href="/hymn/{l.hymnId}">{l.hymn}</a> ← <span class="chip waiting">{l.tag}</span></span>
					{#if l.by}<span class="muted">{l.by}</span>{/if}
					<form method="POST" action="?/approveLink" use:enhance={reload}>
						<input type="hidden" name="hymnId" value={l.hymnId} />
						<input type="hidden" name="tagId" value={l.tagId} />
						<button class="btn small">{t('admin.accept')}</button>
					</form>
					<form method="POST" action="?/rejectLink" use:enhance={reload}>
						<input type="hidden" name="hymnId" value={l.hymnId} />
						<input type="hidden" name="tagId" value={l.tagId} />
						<button class="btn danger small">{t('admin.reject')}</button>
					</form>
				</div>
			{/each}
			{#each data.pendingTags as tag (tag.id)}
				<div class="line">
					<span class="grow">{t('admin.newTag')} <span class="chip waiting">{tag.name}</span></span>
					<form method="POST" action="?/approveTag" use:enhance={reload}>
						<input type="hidden" name="tagId" value={tag.id} />
						<button class="btn small">{t('admin.approve')}</button>
					</form>
					<form method="POST" action="?/mergeTag" use:enhance={reload}>
						<input type="hidden" name="drop" value={tag.id} />
						<select name="keep" aria-label={t('admin.mergeInto')}>
							<option value="">{t('admin.mergeInto')}</option>
							{#each data.tags as k}<option value={k.id}>{k.name}</option>{/each}
						</select>
						<button class="btn quiet small">{t('admin.merge')}</button>
					</form>
					<form method="POST" action="?/dropTag" use:enhance={reload}>
						<input type="hidden" name="tagId" value={tag.id} />
						<button class="btn danger small">{t('form.delete')}</button>
					</form>
				</div>
			{/each}
			{#if !data.pendingLinks.length && !data.pendingTags.length}
				<p class="muted">{t('admin.nothingPending')}</p>
			{/if}

			<form class="switch" method="POST" action="?/approvalMode" use:enhance={reload}>
				<input type="hidden" name="on" value={!data.requireApproval} />
				<div>
					<strong>{t('admin.goLive')}</strong>
					<p class="muted">
						{data.requireApproval
							? t('admin.goLiveOn')
							: t('admin.goLiveOff')}
					</p>
				</div>
				<button class="btn quiet small">{data.requireApproval ? t('admin.turnOff') : t('admin.turnOn')}</button>
			</form>
		</section>

		<section class="panel">
			<h2>{t('admin.tags')}</h2>
			<form class="line" method="POST" action="?/newTag" use:enhance={reload}>
				<input class="grow" name="name" type="text" placeholder={t('admin.newTagName')} />
				<button class="btn small">{t('form.add')}</button>
			</form>
			<div class="chips">
				{#each data.tags as tag (tag.id)}
					<span class="chip">
						{tag.name}
						<form method="POST" action="?/dropTag" use:enhance={reload}>
							<input type="hidden" name="tagId" value={tag.id} />
							<button class="drop" aria-label={tag.name} onclick={(e) => !confirm(t('confirm.tag', { name: tag.name })) && e.preventDefault()}>×</button>
						</form>
					</span>
				{/each}
			</div>
		</section>

		<section class="panel">
			<h2>{t('admin.twins')} <span class="count">{data.twins.length}</span></h2>
			<p class="muted">{t('admin.twinsHint')}</p>
			{#each data.twins as tag (tag.keep + '-' + tag.drop)}
				<form class="line" method="POST" action="?/mergeHymn" use:enhance={reload}>
					<input type="hidden" name="keep" value={tag.keep} />
					<input type="hidden" name="drop" value={tag.drop} />
					<span class="grow"><a href="/hymn/{tag.keep}">{tag.keepName}</a> · <a href="/hymn/{tag.drop}">{tag.dropName}</a></span>
					<button class="btn small" onclick={(e) => !confirm(t('confirm.merge', { drop: tag.dropName, keep: tag.keepName })) && e.preventDefault()}>{t('admin.merge')}</button>
				</form>
			{:else}
				<p class="muted">{t('admin.noTwins')}</p>
			{/each}
		</section>

		<section class="panel wide">
			<h2>{t('admin.recent')}</h2>
			<table>
				<thead><tr><th>{t('admin.hymn')}</th><th>{t('hymn.scale')}</th><th>{t('admin.addedBy')}</th><th>{t('admin.date')}</th><th></th></tr></thead>
				<tbody>
					{#each data.recent as v (v.id)}
						<tr>
							<td><a href="/hymn/{v.hymnId}">{v.hymn}</a></td>
							<td><span class="key" class:none={!v.key}>{v.key || '؟'}</span></td>
							<td>{v.by || '—'}</td>
							<td class="muted">{v.when}</td>
							<td>
								<form method="POST" action="?/dropVersion" use:enhance={reload}>
									<input type="hidden" name="versionId" value={v.id} />
									<button class="btn danger small" onclick={(e) => !confirm(t('confirm.version')) && e.preventDefault()}>{t('form.delete')}</button>
								</form>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</section>
	</div>
{/if}

<style>
	.signin { max-width: 380px; margin: 40px auto; }
	.head { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 18px; }
	.grow { flex: 1; }
	.board { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); align-items: start; }
	.wide { grid-column: 1 / -1; overflow-x: auto; }
	.panel h2 { display: flex; align-items: center; gap: 8px; }
	.panel > p { margin: 4px 0 10px; }
	.line {
		display: flex;
		gap: 8px;
		align-items: center;
		flex-wrap: wrap;
		padding: 9px 0;
		border-bottom: 1px solid var(--rule);
	}
	.line select { width: auto; padding: 5px 9px; font-size: 0.85rem; }
	.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
	.chips form { display: contents; }
	.switch {
		display: flex;
		gap: 12px;
		align-items: center;
		margin-top: 16px;
		padding: 12px 14px;
		background: #fdf8ea;
		border: 1px solid #e2cd8e;
		border-radius: 10px;
	}
	.switch div { flex: 1; }
	.switch p { margin: 2px 0 0; font-size: 0.85rem; }
	@media (max-width: 560px) { .board { grid-template-columns: 1fr; } }
</style>
