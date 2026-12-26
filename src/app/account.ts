// Who is signed in and how sync is doing. Null when the app runs without accounts, as in the trial page.
import { createContext, useContext, useSyncExternalStore } from 'react';

/** waiting: the server can't be reached. signin: the sign-in has expired; studying goes on without sync. */
export interface SyncState { status: 'syncing' | 'synced' | 'waiting' | 'signin'; at: number | null }
export interface Account {
  email: string;
  sync: { subscribe: (f: () => void) => () => void; get: () => SyncState };
  signIn: () => void;
  signOut: () => void;
}
export const AccountContext = createContext<Account | null>(null);
export const useAccount = () => useContext(AccountContext);

const none = { subscribe: () => () => {}, get: () => null };
export function useSync(): SyncState | null {
  const { subscribe, get } = useContext(AccountContext)?.sync ?? none;
  return useSyncExternalStore<SyncState | null>(subscribe, get);
}
