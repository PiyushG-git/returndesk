/**
 * There is no login. The agent can type their name once; it is kept in this
 * browser and sent as X-Actor-Name, so notes and history show who acted.
 */
const STORAGE_KEY = 'returndesk.actorName';

export function getActorName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setActorName(name: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, name.trim());
  } catch {
    // Storage can be blocked (private mode); the app still works without a name.
  }
}
