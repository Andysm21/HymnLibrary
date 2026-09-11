<script lang="ts">
	import { sb, deleteVersion } from '$lib/supabase';
	import { auth } from '$lib/auth.svelte';
	import { KEYS } from '$lib/util';

	type Tag = { id: number; name: string; approved: boolean };
	type Ver = { id: number; key: string | null; uploader: string | null; created_at: string; hymns: { id: number; name: string } };
	type Pair = { a_id: number; a_name: string; b_id: number; b_name: string; score: number };

	let email = $state('');
	let pw = $state('');
	let err = $state('');
	let unknown = $state<Ver[]>([]);
	let recent = $state<Ver[]>([]);
	let tags = $state<Tag[]>([]);
	let pairs = $state<Pair[]>([]);
	let stats = $state({ hymns: 0, versions: 0, pages: 0 });
	let newTag = $state('');
	let pickKey = $state<Record<number, string>>({});
	let mergeTo = $state<Record<number, string>>({});
	let pendingLinks = $state<{ hymn_id: number; tag_id: number; added_by: string | null; hymns: { name: string }; tags: { name: string } }[]>([]);
	let requireApproval = $state(false);

	const approved = $derived(tags.filter((t) => t.approved));
	const pending = $derived(tags.filter((t) => !t.approved));

	async function login(e: SubmitEvent) {
		e.preventDefault();
		const { error } = await sb.auth.signInWithPassword({ email, password: pw });
		err = error?.message ?? '';
	}

	$effect(() => {
		if (auth.admin) load();
	});

	async function load() {
		const count = (t: string) => sb.from(t).select('*', { count: 'exact', head: true }).then((r) => r.count ?? 0);
		const sel = 'id,key,uploader,created_at,hymns(id,name)';
		const [u, r, t, p, links, setting, hymns, versions, pages] = await Promise.all([
			sb.from('versions').select(sel).is('key', null).order('created_at'),
			sb.from('versions').select(sel).order('created_at', { ascending: false }).limit(15),
			sb.from('tags').select('id,name,approved').order('name'),
			sb.rpc('similar_hymn_pairs'),
			sb.from('hymn_tags').select('hymn_id,tag_id,added_by,hymns(name),tags(name)').eq('approved', false),
			sb.from('settings').select('value').eq('key', 'require_tag_approval').single(),
			count('hymns'), count('versions'), count('pages')
		]);
		pendingLinks = (links.data as unknown as typeof pendingLinks) ?? [];
		requireApproval = !!setting.data?.value;
		unknown = (u.data as unknown as Ver[]) ?? [];
		recent = (r.data as unknown as Ver[]) ?? [];
		tags = t.data ?? [];
		pairs = p.data ?? [];
		stats = { hymns, versions, pages };
	}

	async function run(p: PromiseLike<{ error: { message: string } | null }>) {
		const { error } = await p;
		if (error) alert(error.message);
		load();
	}
	const saveKey = (id: number) => pickKey[id] && run(sb.from('versions').update({ key: pickKey[id] }).eq('id', id));
	const approve = (id: number) => run(sb.from('tags').update({ approved: true }).eq('id', id));
	const delTag = (t: Tag) => confirm(`حذف الوسم «${t.name}»؟`) && run(sb.from('tags').delete().eq('id', t.id));
	const mergeTag = (id: number) => mergeTo[id] && run(sb.rpc('merge_tags', { keep: +mergeTo[id], drop_id: id }));
	const mergeHymns = (p: Pair) =>
		confirm(`دمج «${p.b_name}» داخل «${p.a_name}»؟`) && run(sb.rpc('merge_hymns', { keep: p.a_id, drop_id: p.b_id }));
	const delVer = (v: Ver) => confirm(`حذف نسخة «${v.hymns.name}»؟`) && run(deleteVersion(v.id));
	const approveLink = (hymn_id: number, tag_id: number) =>
		run(sb.from('hymn_tags').update({ approved: true }).eq('hymn_id', hymn_id).eq('tag_id', tag_id));
	const rejectLink = (hymn_id: number, tag_id: number) =>
		run(sb.from('hymn_tags').delete().eq('hymn_id', hymn_id).eq('tag_id', tag_id));
	const toggleApproval = () =>
		run(sb.from('settings').update({ value: !requireApproval }).eq('key', 'require_tag_approval'));

	function addTag() {
		if (!newTag.trim()) return;
		run(sb.from('tags').insert({ name: newTag.trim(), approved: true }));
		newTag = '';
	}

	async function backup() {
		const [h, v, p, t, ht] = await Promise.all(
			['hymns', 'versions', 'pages', 'tags', 'hymn_tags'].map((x) => sb.from(x).select('*'))
		);
		const blob = new Blob([JSON.stringify({ hymns: h.data, versions: v.data, pages: p.data, tags: t.data, hymn_tags: ht.data }, null, 1)], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `hymns-backup-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
	}
</script>

{#if !auth.ready}
	<p class="meta">...</p>
{:else if !auth.user}
	<form class="card" style="max-width:400px;margin:40px auto" onsubmit={login}>
		<h1 style="margin:0;font-size:22px">دخول المشرف · Admin login</h1>
		<label for="e">Email</label>
		<input id="e" type="email" bind:value={email} autocomplete="username" />
		<label for="p">Password</label>
		<input id="p" type="password" bind:value={pw} autocomplete="current-password" />
		{#if err}<p class="error">{err}</p>{/if}
		<button class="btn" style="margin-top:16px;width:100%">دخول</button>
	</form>
{:else if !auth.admin}
	<div class="card" style="max-width:520px;margin:40px auto">
		<p>هذا الحساب ليس مشرفاً. · This account is not an admin.</p>
		<p class="meta">User ID: <code>{auth.user.id}</code></p>
		<button class="btn ghost" onclick={() => sb.auth.signOut()}>خروج</button>
	</div>
{:else}
	<div class="row" style="margin-bottom:16px">
		<h1 style="margin:0;font-size:24px">لوحة المشرف</h1>
		<span class="meta">{stats.hymns} ترنيمة · {stats.versions} نسخة · {stats.pages} ورقة · {approved.length} وسم</span>
		<span style="margin-inline-start:auto"></span>
		<button class="btn ghost sm" onclick={backup}>⬇ نسخة احتياطية</button>
		<button class="btn ghost sm" onclick={() => sb.auth.signOut()}>خروج</button>
	</div>

	<div class="grid admin">
		<div class="card">
			<h2>❓ مقام غير معروف · Unknown key <span class="badge">{unknown.length}</span></h2>
			{#each unknown as v (v.id)}
				<div class="row line">
					<a href="/hymn/{v.hymns.id}" style="flex:1"><b>{v.hymns.name}</b></a>
					<select bind:value={pickKey[v.id]} style="width:auto;padding:4px 8px">
						<option value="">اختر…</option>
						{#each KEYS as k}<option>{k}</option>{/each}
					</select>
					<button class="btn sm" onclick={() => saveKey(v.id)}>حفظ</button>
				</div>
			{:else}<p class="meta">✓ لا يوجد</p>{/each}
		</div>

		<div class="card">
			<h2>⏳ وسوم مضافة لترانيم · Tag requests <span class="badge">{pendingLinks.length}</span></h2>
			{#each pendingLinks as l (l.hymn_id + '-' + l.tag_id)}
				<div class="row line">
					<span style="flex:1"><a href="/hymn/{l.hymn_id}"><b>{l.hymns.name}</b></a> ← <span class="tag">{l.tags.name}</span></span>
					{#if l.added_by}<span class="meta">{l.added_by}</span>{/if}
					<button class="btn sm" onclick={() => approveLink(l.hymn_id, l.tag_id)}>قبول</button>
					<button class="btn danger sm" onclick={() => rejectLink(l.hymn_id, l.tag_id)}>رفض</button>
				</div>
			{:else}<p class="meta">✓ لا يوجد</p>{/each}
			<div class="row line" style="border: 0; margin-top: 10px">
				<label style="margin:0;display:flex;gap:8px;align-items:center;font-weight:600">
					<input type="checkbox" checked={requireApproval} onchange={toggleApproval} style="width:auto" />
					🔒 وضع الإطلاق: موافقة المشرف مطلوبة لأي وسم جديد
				</label>
			</div>
			<p class="meta" style="margin:4px 0 0">
				{requireApproval
					? 'مفعّل — أي وسم يضيفه المستخدمون ينتظر موافقتك.'
					: 'غير مفعّل — الوسوم تُضاف فوراً. فعّله عند الإطلاق.'}
			</p>
		</div>

		<div class="card">
			<h2>🏷 وسوم جديدة من المستخدمين <span class="badge">{pending.length}</span></h2>
			{#each pending as t (t.id)}
				<div class="row line">
					<span class="tag pending">{t.name}</span>
					<button class="btn sm" onclick={() => approve(t.id)}>اعتماد</button>
					<select bind:value={mergeTo[t.id]} style="width:auto;padding:4px 8px">
						<option value="">دمج في…</option>
						{#each approved as a}<option value={a.id}>{a.name}</option>{/each}
					</select>
					<button class="btn ghost sm" onclick={() => mergeTag(t.id)}>دمج</button>
					<button class="btn danger sm" onclick={() => delTag(t)}>🗑</button>
				</div>
			{:else}<p class="meta">✓ لا يوجد</p>{/each}
		</div>

		<div class="card">
			<h2>🏷 كل الوسوم</h2>
			<div class="row"><input bind:value={newTag} placeholder="وسم جديد" style="flex:1" /><button class="btn" onclick={addTag}>إضافة</button></div>
			<div style="margin-top:10px">
				{#each approved as t (t.id)}
					<span class="tag">{t.name}<span class="x" role="button" tabindex="0" onclick={() => delTag(t)} onkeydown={() => {}}>✕</span></span>
				{/each}
			</div>
		</div>

		<div class="card">
			<h2>🔀 أسماء متشابهة · Possible duplicates</h2>
			{#each pairs as p (p.a_id + '-' + p.b_id)}
				<div class="row line">
					<span style="flex:1"><a href="/hymn/{p.a_id}">{p.a_name}</a> ≈ <a href="/hymn/{p.b_id}">{p.b_name}</a></span>
					<button class="btn sm" onclick={() => mergeHymns(p)}>دمج</button>
				</div>
			{:else}<p class="meta">✓ لا يوجد</p>{/each}
		</div>

		<div class="card wide">
			<h2>🕒 آخر الرفع · Recent uploads</h2>
			<table>
				<thead><tr><th>الترنيمة</th><th>Key</th><th>رفعها</th><th>التاريخ</th><th></th></tr></thead>
				<tbody>
					{#each recent as v (v.id)}
						<tr>
							<td><a href="/hymn/{v.hymns.id}"><b>{v.hymns.name}</b></a></td>
							<td><span class="key" class:unknown={!v.key}>{v.key ?? '❓'}</span></td>
							<td>{v.uploader ?? '—'}</td>
							<td class="meta">{new Date(v.created_at).toLocaleDateString('ar-EG')}</td>
							<td><button class="btn danger sm" onclick={() => delVer(v)}>🗑</button></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
{/if}

<style>
	.admin { grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); }
	.wide { grid-column: 1 / -1; overflow-x: auto; }
	.line { padding: 8px 0; border-bottom: 1px solid var(--line); }
	@media (max-width: 600px) { .admin { grid-template-columns: 1fr; } }
</style>
