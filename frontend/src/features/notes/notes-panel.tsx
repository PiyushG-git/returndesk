'use client';

import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Textarea } from '@/components/ui/field';
import { apiFetch, type ApiError, toApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';

export interface Note {
  id: number;
  body: string;
  author: string | null;
  createdAt: string;
}

const MAX_LENGTH = 2000;

function addNote(reference: string, body: string) {
  return apiFetch<{ data: Note }>(`/api/return-requests/${reference}/notes`, { method: 'POST', body: { body } });
}

interface Props {
  reference: string;
  notes: Note[];
  onAdded: (note: Note) => void;
}

/** Every note ever written, oldest first. Notes are permanent: there is no edit or delete. */
export function NotesPanel({ reference, notes, onAdded }: Props) {
  const [body, setBody] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data } = await addNote(reference, body);
      onAdded(data);
      setBody('');
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {notes.length === 0 ? (
        <p className="text-sm text-slate-500">No notes yet.</p>
      ) : (
        <ol className="space-y-3">
          {notes.map((note) => (
            <li key={note.id} className="rounded-lg bg-slate-50 px-4 py-3">
              <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{note.body}</p>
              <p className="mt-1 text-xs text-slate-500">
                {note.author ?? 'Unnamed agent'} · {formatDateTime(note.createdAt)}
              </p>
            </li>
          ))}
        </ol>
      )}

      <form onSubmit={handleSubmit} className="space-y-2" noValidate>
        {error && <Alert>{error.fields.body ?? error.message}</Alert>}
        <label htmlFor="new-note" className="sr-only">
          Add a note
        </label>
        <Textarea
          id="new-note"
          rows={3}
          maxLength={MAX_LENGTH}
          placeholder="Add a note. Notes cannot be edited or deleted later."
          value={body}
          error={error?.fields.body}
          onChange={(e) => setBody(e.target.value)}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            {body.length}/{MAX_LENGTH}
          </span>
          <Button type="submit" busy={busy} disabled={!body.trim()}>
            Add note
          </Button>
        </div>
      </form>
    </div>
  );
}
