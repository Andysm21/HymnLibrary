<script lang="ts">
	import { enhance } from '$app/forms';
	import { KEYS } from '$lib/text';

	let { data, form } = $props();
	const reload = () => () => location.reload();
</script>

{#if !data.signedIn}
	<form class="panel signin" method="POST" action="?/login" use:enhance={reload}>
		<h1>دخول المشرف</h1>
		<p class="muted">الإدارة للمشرفين فقط. الرفع والبحث مفتوحان للجميع بدون دخول.</p>
		<label for="u">اسم المستخدم</label>
		<input id="u" name="user" type="text" autocomplete="username" />
		<label for="p">كلمة السر</label>
		<input id="p" name="password" type="password" autocomplete="current-password" />
		{#if form?.message}<p class="bad">{form.message}</p>{/if}
		<button class="btn block" style="margin-top:18px">دخول</button>
	</form>
{:else if !data.ready}
	<div class="panel"><h1>المكتبة لم تُربط بـ Google بعد</h1></div>
{:else}
	<div class="head">
		<h1>الإدارة</h1>
		<span class="muted">
			{data.counts.hymns} ترنيمة · {data.counts.versions} نسخة · {data.counts.pages} ورقة · {data.counts.tags} وسم
		</span>
		<span class="grow"></span>
		<a class="btn quiet small" href="/admin/backup">نسخة احتياطية</a>
		<form method="POST" action="?/logout" use:enhance><button class="btn quiet small">خروج</button></form>
	</div>

	<div class="board">
		<section class="panel">
			<h2>مقامات ناقصة <span class="count">{data.noKey.length}</span></h2>
			<p class="muted">ترانيم رُفعت بدون مقام. اختر المقام الصحيح.</p>
			{#each data.noKey as v (v.id)}
				<form class="line" method="POST" action="?/key" use:enhance={reload}>
					<input type="hidden" name="versionId" value={v.id} />
					<a class="grow" href="/hymn/{v.hymnId}">{v.hymn}</a>
					{#if v.uploader}<span class="muted">{v.uploader}</span>{/if}
					<select name="key" aria-label="المقام">
						<option value="">اختر</option>
						{#each KEYS as k}<option>{k}</option>{/each}
					</select>
					<button class="btn small">احفظ</button>
				</form>
			{:else}
				<p class="muted">كل النسخ لها مقام.</p>
			{/each}
		</section>

		<section class="panel">
			<h2>وسوم بانتظار الموافقة <span class="count">{data.pendingLinks.length + data.pendingTags.length}</span></h2>
			{#each data.pendingLinks as l (l.hymnId + '-' + l.tagId)}
				<div class="line">
					<span class="grow"><a href="/hymn/{l.hymnId}">{l.hymn}</a> ← <span class="chip waiting">{l.tag}</span></span>
					{#if l.by}<span class="muted">{l.by}</span>{/if}
					<form method="POST" action="?/approveLink" use:enhance={reload}>
						<input type="hidden" name="hymnId" value={l.hymnId} />
						<input type="hidden" name="tagId" value={l.tagId} />
						<button class="btn small">قبول</button>
					</form>
					<form method="POST" action="?/rejectLink" use:enhance={reload}>
						<input type="hidden" name="hymnId" value={l.hymnId} />
						<input type="hidden" name="tagId" value={l.tagId} />
						<button class="btn danger small">رفض</button>
					</form>
				</div>
			{/each}
			{#each data.pendingTags as t (t.id)}
				<div class="line">
					<span class="grow">وسم جديد: <span class="chip waiting">{t.name}</span></span>
					<form method="POST" action="?/approveTag" use:enhance={reload}>
						<input type="hidden" name="tagId" value={t.id} />
						<button class="btn small">اعتماد</button>
					</form>
					<form method="POST" action="?/mergeTag" use:enhance={reload}>
						<input type="hidden" name="drop" value={t.id} />
						<select name="keep" aria-label="ادمج في">
							<option value="">ادمج في</option>
							{#each data.tags as k}<option value={k.id}>{k.name}</option>{/each}
						</select>
						<button class="btn quiet small">ادمج</button>
					</form>
					<form method="POST" action="?/dropTag" use:enhance={reload}>
						<input type="hidden" name="tagId" value={t.id} />
						<button class="btn danger small">حذف</button>
					</form>
				</div>
			{/each}
			{#if !data.pendingLinks.length && !data.pendingTags.length}
				<p class="muted">لا يوجد شيء بانتظار الموافقة.</p>
			{/if}

			<form class="switch" method="POST" action="?/approvalMode" use:enhance={reload}>
				<input type="hidden" name="on" value={!data.requireApproval} />
				<div>
					<strong>وضع الإطلاق</strong>
					<p class="muted">
						{data.requireApproval
							? 'مفعّل: أي وسم يضيفه أحد ينتظر موافقتك، وقائمة الوسوم مقفولة.'
							: 'غير مفعّل: الوسوم تُضاف فوراً. فعّله وقت إطلاق الموقع.'}
					</p>
				</div>
				<button class="btn quiet small">{data.requireApproval ? 'أوقفه' : 'فعّله'}</button>
			</form>
		</section>

		<section class="panel">
			<h2>الوسوم</h2>
			<form class="line" method="POST" action="?/newTag" use:enhance={reload}>
				<input class="grow" name="name" type="text" placeholder="وسم جديد" />
				<button class="btn small">أضف</button>
			</form>
			<div class="chips">
				{#each data.tags as t (t.id)}
					<span class="chip">
						{t.name}
						<form method="POST" action="?/dropTag" use:enhance={reload}>
							<input type="hidden" name="tagId" value={t.id} />
							<button class="drop" aria-label="حذف {t.name}" onclick={(e) => !confirm(`حذف الوسم «${t.name}» من كل الترانيم؟`) && e.preventDefault()}>×</button>
						</form>
					</span>
				{/each}
			</div>
		</section>

		<section class="panel">
			<h2>أسماء متشابهة <span class="count">{data.twins.length}</span></h2>
			<p class="muted">قد تكون نفس الترنيمة مرفوعة مرتين.</p>
			{#each data.twins as t (t.keep + '-' + t.drop)}
				<form class="line" method="POST" action="?/mergeHymn" use:enhance={reload}>
					<input type="hidden" name="keep" value={t.keep} />
					<input type="hidden" name="drop" value={t.drop} />
					<span class="grow"><a href="/hymn/{t.keep}">{t.keepName}</a> · <a href="/hymn/{t.drop}">{t.dropName}</a></span>
					<button class="btn small" onclick={(e) => !confirm(`دمج «${t.dropName}» داخل «${t.keepName}»؟`) && e.preventDefault()}>ادمج</button>
				</form>
			{:else}
				<p class="muted">لا يوجد تشابه.</p>
			{/each}
		</section>

		<section class="panel wide">
			<h2>آخر ما رُفع</h2>
			<table>
				<thead><tr><th>الترنيمة</th><th>المقام</th><th>رفعها</th><th>التاريخ</th><th></th></tr></thead>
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
									<button class="btn danger small" onclick={(e) => !confirm(`حذف نسخة «${v.hymn}»؟`) && e.preventDefault()}>حذف</button>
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
