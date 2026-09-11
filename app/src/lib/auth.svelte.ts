import { sb } from './supabase';
import type { User } from '@supabase/supabase-js';

export const auth = $state({ user: null as User | null, admin: false, ready: false });

export async function refreshAuth() {
	const { data } = await sb.auth.getSession();
	auth.user = data.session?.user ?? null;
	auth.admin = auth.user ? !!(await sb.rpc('is_admin')).data : false;
	auth.ready = true;
}

sb.auth.onAuthStateChange(() => setTimeout(refreshAuth));
