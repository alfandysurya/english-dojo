// The connection to Supabase: Google sign-in, and the database functions that sync uses.
// The address and the key are public by design. The access rules in supabase/migrations protect the data.
import { createClient } from '@supabase/supabase-js';
import type { Remote } from './sync';

/** What Google and Supabase put in the address when signing in went wrong. Read before the client tidies the address. */
const search = new URLSearchParams(location.search), hash = new URLSearchParams(location.hash.slice(1));
const failure = search.get('error_description') ?? hash.get('error_description') ?? search.get('error') ?? hash.get('error');
export const returned = {
  signedIn: search.has('code'),
  /** The database refuses to create an account for an email that is not on the list. */
  refused: /saving new user/i.test(failure ?? ''),
  failed: !!failure && !/access_denied|denied/i.test(`${search.get('error')}${hash.get('error')}`),
};
if (failure) history.replaceState(null, '', location.pathname);

const client = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY, {
  auth: { flowType: 'pkce', storageKey: 'english-dojo-auth' }, // its own name: Nihongo Dojo shares this web address
  global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(20_000) }) },
});

export class NotAllowed extends Error {}
export class SignedOut extends Error {}

async function call<T>(name: string, args?: object): Promise<T> {
  const { data, error, status } = await client.rpc(name, args);
  if (!error) return data as T;
  if (error.message === 'This app is private') throw new NotAllowed();
  if (status === 401 || status === 403) throw new SignedOut();
  throw new Error(error.message);
}

export interface User { id: string; email: string }
/** The signed-in user, or null. May need the network when the sign-in has to be renewed. */
export async function currentUser(): Promise<User | null> {
  const { data } = await client.auth.getSession();
  const u = data.session?.user;
  return u ? { id: u.id, email: u.email ?? '' } : null;
}
export const isAllowed = () => call<boolean>('ed_is_allowed');
export async function signIn(): Promise<void> {
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + import.meta.env.BASE_URL, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
}
/** This device only. Without `local`, Supabase would sign out the other devices too. */
export const signOut = async (): Promise<void> => { await client.auth.signOut({ scope: 'local' }); };

export const remote: Remote = {
  pull: (after) => call('ed_pull', { after_seq: after }),
  push: (rows, last, generation) => call('ed_push_rows', { rows, last_seq: last, on_generation: generation }),
  startGeneration: () => call('ed_start_generation'),
};
