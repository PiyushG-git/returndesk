'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { getActorName, setActorName } from '@/lib/actor';

const CHANGE_EVENT = 'returndesk:actor-change';

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function AppHeader() {
  // Read from localStorage without a hydration mismatch: the server renders an empty name.
  const actorName = useSyncExternalStore(subscribe, getActorName, () => '');

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/requests" className="text-lg font-bold tracking-tight text-slate-900">
          Return<span className="text-indigo-600">Desk</span>
        </Link>
        <div className="flex items-center gap-2">
          <label htmlFor="actor-name" className="hidden text-xs text-slate-500 sm:block">
            Working as
          </label>
          <input
            id="actor-name"
            aria-label="Your name (recorded on notes and history)"
            placeholder="Your name"
            maxLength={80}
            value={actorName}
            onChange={(event) => {
              setActorName(event.target.value);
              window.dispatchEvent(new Event(CHANGE_EVENT));
            }}
            className="w-32 rounded-lg border-0 px-3 py-1.5 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-indigo-600 sm:w-40"
          />
          <Link
            href="/requests/new"
            className="inline-flex min-h-9 items-center rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-700"
          >
            New request
          </Link>
        </div>
      </div>
    </header>
  );
}
