import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RequestList } from '@/features/requests';

export const metadata: Metadata = { title: 'Return requests' };

export default function RequestsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Return requests</h1>
      {/* RequestList reads the URL's search params, so it renders inside a Suspense boundary. */}
      <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
        <RequestList />
      </Suspense>
    </div>
  );
}
