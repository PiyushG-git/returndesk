'use client';

import { Button } from '@/components/ui/button';
import { Alert, EmptyState, Skeleton } from '@/components/ui/feedback';
import { PhotoGallery, PhotoUploader } from '@/features/photos';
import { FeedbackForm, getTracking, Stars, TrackingCard, TrackingView } from '@/features/tracking';
import { useApiResource } from '@/lib/use-api-resource';

/** Composes the tracking and photos features into the customer's page. */
export function TrackingScreen({ token }: { token: string }) {
  const { data: tracking, error, reload, replace } = useApiResource(token, (signal) => getTracking(token, signal));

  if (error?.status === 404) {
    return (
      <EmptyState title="We couldn't find this return">
        The link may be incomplete, or the request was withdrawn. Please contact the store if you need help.
      </EmptyState>
    );
  }
  if (error && !tracking) {
    return (
      <Alert title="Could not load your return" action={<Button variant="secondary" onClick={reload}>Try again</Button>}>
        {error.message}
      </Alert>
    );
  }
  if (!tracking) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <TrackingView tracking={tracking}>
      {(tracking.canAddPhotos || tracking.photos.length > 0) && (
        <TrackingCard title="Show us the condition of the item">
          {tracking.canAddPhotos && (
            <p className="text-sm text-slate-600">
              Photos help our team check your return faster, especially for damaged or wrong items.
            </p>
          )}
          <PhotoGallery photos={tracking.photos} emptyText="You have not added any photos yet." />
          {tracking.canAddPhotos && <PhotoUploader uploadPath={`/api/track/${token}/photos`} onAdded={reload} />}
        </TrackingCard>
      )}

      {tracking.feedback ? (
        <TrackingCard title="Your feedback">
          <Stars rating={tracking.feedback.rating} />
          {tracking.feedback.comment && <p className="text-sm text-slate-800">“{tracking.feedback.comment}”</p>}
          <p className="text-sm text-slate-600">Thank you for telling us.</p>
        </TrackingCard>
      ) : (
        tracking.canGiveFeedback && (
          <TrackingCard title="Rate your experience">
            <FeedbackForm
              token={token}
              onSent={(feedback) => replace({ ...tracking, feedback, canGiveFeedback: false })}
            />
          </TrackingCard>
        )
      )}
    </TrackingView>
  );
}
