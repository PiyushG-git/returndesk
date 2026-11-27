'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createRequest, RequestForm } from '@/features/requests';

export default function NewRequestPage() {
  const router = useRouter();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/requests" className="text-sm text-indigo-700 hover:underline">
        ← All requests
      </Link>
      <h1 className="text-2xl font-bold tracking-tight">Raise a return request</h1>
      <p className="text-sm text-slate-600">The reference (RD-…) is created automatically when you save.</p>
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <RequestForm
          submitLabel="Raise request"
          onCancel={() => router.push('/requests')}
          onSubmit={async (values) => {
            const created = await createRequest(values);
            router.push(`/requests/${created.reference}`);
          }}
        />
      </div>
    </div>
  );
}
