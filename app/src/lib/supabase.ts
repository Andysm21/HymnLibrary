import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$env/static/public';

export const sb = createClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY);

export const fileUrl = (path: string) => sb.storage.from('sheets').getPublicUrl(path).data.publicUrl;

// Admin-only: delete a version and its files from storage.
export async function deleteVersion(id: number) {
	const { data } = await sb.from('versions').select('thumb,pages(path)').eq('id', id).single();
	const paths = [...(data?.pages ?? []).map((p: { path: string }) => p.path), data?.thumb].filter(Boolean);
	if (paths.length) await sb.storage.from('sheets').remove(paths as string[]);
	return sb.from('versions').delete().eq('id', id);
}
