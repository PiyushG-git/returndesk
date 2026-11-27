'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/feedback';
import { PhotoPicker, uploadCustomerPhoto } from '@/features/photos';
import { createRequest, RequestForm } from '@/features/requests';
import { toApiError } from '@/lib/api-client';

interface PartialSuccess {
  reference: string;
  failures: string[];
}

export default function NewRequestPage() {
  const router = useRouter();
  const [photos, setPhotos] = useState<File[]>([]);
  const [partial, setPartial] = useState<PartialSuccess | null>(null);

  if (partial) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Alert
          tone="info"
          title={`${partial.reference} was raised, but some photos were not saved`}
          action={
            <Link href={`/requests/${partial.reference}`} className="font-medium text-indigo-700 hover:underline">
              Open {partial.reference}
            </Link>
          }
        >
          <ul className="mt-1 list-disc pl-5">
            {partial.failures.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
          <p className="mt-1">The customer can still add photos from their tracking link on the request page.</p>
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/requests" className="text-sm text-indigo-700 hover:underline">
        ← All requests
      </Link>
      <h1 className="text-2xl font-bold tracking-tight">Raise a return request</h1>
      <p className="text-sm text-slate-600">The reference (RD-…) is created automatically when you save.</p>
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <RequestForm
          submitLabel={photos.length ? `Raise request with ${photos.length} photo${photos.length > 1 ? 's' : ''}` : 'Raise request'}
          onCancel={() => router.push('/requests')}
          onSubmit={async (values) => {
            const created = await createRequest(values);
            // The request exists now; upload the customer's photos one by one.
            const failures: string[] = [];
            for (const photo of photos) {
              try {
                await uploadCustomerPhoto(created.trackingToken, photo);
              } catch (error) {
                failures.push(`${photo.name}: ${toApiError(error).message}`);
              }
            }
            if (failures.length) setPartial({ reference: created.reference, failures });
            else router.push(`/requests/${created.reference}`);
          }}
        >
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-slate-900">Condition photos (from the customer)</legend>
            <PhotoPicker files={photos} onChange={setPhotos} />
          </fieldset>
        </RequestForm>
      </div>
    </div>
  );
}
