'use client';

import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, EmptyState, Skeleton } from '@/components/ui/feedback';
import { NotesPanel } from '@/features/notes';
import { PhotosPanel } from '@/features/photos';
import { CustomerLinkCard } from '@/features/tracking';
import {
  getRequest,
  RequestActions,
  RequestForm,
  RequestHistory,
  RequestSummary,
  StatusBadge,
  updateRequest,
} from '@/features/requests';
import { useApiResource } from '@/lib/use-api-resource';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
      {children}
    </section>
  );
}

/** Composes the requests and notes features into the detail page. */
export function RequestDetailScreen({ reference }: { reference: string }) {
  const { data: request, error, reload, replace } = useApiResource(reference, (signal) =>
    getRequest(reference, signal),
  );
  const [editing, setEditing] = useState(false);

  const back = (
    <Link href="/requests" className="text-sm text-indigo-700 hover:underline">
      ← All requests
    </Link>
  );

  if (error?.status === 404) {
    return (
      <div className="space-y-4">
        {back}
        <EmptyState title={`${reference} was not found`}>
          It may have been removed from the desk, or the reference is mistyped.
        </EmptyState>
      </div>
    );
  }

  if (error && !request) {
    return (
      <div className="space-y-4">
        {back}
        <Alert title="Could not load this request" action={<Button variant="secondary" onClick={reload}>Try again</Button>}>
          {error.message}
        </Alert>
      </div>
    );
  }

  if (!request) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading request">
        {back}
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  const showForm = editing && request.allowedActions.canEdit;

  return (
    <div className="space-y-4">
      {back}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-bold tracking-tight">{request.reference}</h1>
        <StatusBadge status={request.status} className="text-sm" />
      </div>

      <Section title="Actions">
        <RequestActions request={request} onUpdated={replace} onEdit={() => setEditing(true)} />
      </Section>

      <Section title={showForm ? 'Correct details' : 'Details'}>
        {showForm ? (
          <RequestForm
            initial={request}
            submitLabel="Save changes"
            onCancel={() => setEditing(false)}
            onSubmit={async (values) => {
              replace(await updateRequest(request.reference, values));
              setEditing(false);
            }}
          />
        ) : (
          <RequestSummary request={request} />
        )}
      </Section>

      <Section title={`Photos (${request.photos.length})`}>
        <PhotosPanel
          uploadPath={`/api/return-requests/${request.reference}/photos`}
          photos={request.photos}
          canAdd={request.allowedActions.canAddPhotos}
          onAdded={reload}
        />
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={`Notes (${request.notes.length})`}>
          <NotesPanel
            reference={request.reference}
            notes={request.notes}
            onAdded={(note) => replace({ ...request, notes: [...request.notes, note] })}
          />
        </Section>
        <Section title="History">
          <RequestHistory history={request.history} />
        </Section>
      </div>

      <Section title="Customer">
        <CustomerLinkCard trackingToken={request.trackingToken} feedback={request.feedback} />
      </Section>
    </div>
  );
}
