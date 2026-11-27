'use client';

import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Textarea } from '@/components/ui/field';
import { type ApiError, toApiError } from '@/lib/api-client';
import { cn } from '@/lib/format';
import { giveFeedback, type Tracking } from './api';

export function Stars({ rating }: { rating: number }) {
  return (
    <span aria-label={`${rating} out of 5`} className="text-amber-500">
      {'★'.repeat(rating)}
      <span className="text-slate-300">{'★'.repeat(5 - rating)}</span>
    </span>
  );
}

/** The customer rates the outcome once, after the decision. */
export function FeedbackForm({ token, onSent }: { token: string; onSent: (feedback: NonNullable<Tracking['feedback']>) => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onSent(await giveFeedback(token, { rating, comment }));
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      {error && <Alert>{Object.values(error.fields)[0] ?? error.message}</Alert>}
      <fieldset>
        <legend className="text-sm font-medium text-slate-700">How happy are you with how we handled your return?</legend>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              aria-label={`${value} star${value > 1 ? 's' : ''}`}
              aria-pressed={rating === value}
              onClick={() => setRating(value)}
              className={cn('size-11 rounded-lg text-2xl transition', value <= rating ? 'text-amber-500' : 'text-slate-300 hover:text-amber-300')}
            >
              ★
            </button>
          ))}
        </div>
      </fieldset>
      <label htmlFor="feedback-comment" className="sr-only">
        Comment
      </label>
      <Textarea
        id="feedback-comment"
        rows={3}
        maxLength={1000}
        placeholder="Anything you'd like to tell us? (optional)"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <Button type="submit" busy={busy} disabled={rating === 0}>
        Send feedback
      </Button>
    </form>
  );
}
