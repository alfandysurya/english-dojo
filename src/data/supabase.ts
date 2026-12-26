// The connection to Supabase: email sign-in, and the database functions that sync uses.
// The address and the key are public by design. The access rules in supabase/migrations protect the data.
import { createClient } from '@supabase/supabase-js';
import type { Remote } from './sync';

const client = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY, {
  auth: { storageKey: 'english-dojo-auth', detectSessionInUrl: false }, // its own name: Nihongo Dojo shares this web address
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
export class WrongPassword extends Error {}
/** Signs in with an account that was made in Supabase: the app has no way to create one. */
export async function signIn(email: string, password: string): Promise<User> {
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error?.code === 'invalid_credentials') throw new WrongPassword();
  if (error) throw error;
  if (await isAllowed()) return { id: data.user.id, email: data.user.email ?? email };
  throw new NotAllowed();
}
/** This device only. Without `local`, Supabase would sign out the other devices too. */
export const signOut = async (): Promise<void> => { await client.auth.signOut({ scope: 'local' }); };

export const remote: Remote = {
  pull: (after) => call('ed_pull', { after_seq: after }),
  push: (rows, last, generation) => call('ed_push_rows', { rows, last_seq: last, on_generation: generation }),
  startGeneration: () => call('ed_start_generation'),
};
