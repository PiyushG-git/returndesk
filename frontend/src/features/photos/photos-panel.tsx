'use client';

import { type ChangeEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { API_URL, apiFetch, type ApiError, toApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';

export interface Photo {
  id: number;
  url: string;
  createdAt: string;
  /** Camera data and signals; shown to the reviewer only. */
  camera?: {
    hasCameraData: boolean;
    make: string | null;
    model: string | null;
    takenAt: string | null;
    software: string | null;
    signals: string[];
  };
}

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Photos of the item's condition. The reviewer sees each photo with what the
 * file says about itself (camera data, warning signals) to verify the claim.
 */
export function PhotoGallery({ photos, emptyText }: { photos: Photo[]; emptyText: string }) {
  if (photos.length === 0) return <p className="text-sm text-slate-500">{emptyText}</p>;

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {photos.map((photo) => (
        <li key={photo.id} className="space-y-1.5">
          <a href={`${API_URL}${photo.url}`} target="_blank" rel="noreferrer" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element -- served by the API, not Next */}
            <img
              src={`${API_URL}${photo.url}`}
              alt={`Photo ${photo.id} of the item's condition`}
              loading="lazy"
              className="aspect-square w-full rounded-lg object-cover ring-1 ring-slate-200"
            />
          </a>
          {photo.camera && (
            <>
              <p className="text-xs text-slate-600">
                {photo.camera.hasCameraData
                  ? `${[photo.camera.make, photo.camera.model].filter(Boolean).join(' ')}${photo.camera.takenAt ? ` · taken ${formatDateTime(photo.camera.takenAt)}` : ''}`
                  : 'No camera data'}
              </p>
              {photo.camera.signals.length > 0 && (
                <ul className="space-y-0.5 text-xs text-amber-700">
                  {photo.camera.signals.map((signal) => (
                    <li key={signal}>⚠ {signal}</li>
                  ))}
                </ul>
              )}
            </>
          )}
          <p className="text-xs text-slate-400">Added {formatDateTime(photo.createdAt)}</p>
        </li>
      ))}
    </ul>
  );
}

/** Customer side: add a photo showing the item's condition (until the request is decided). */
export function PhotoUploader({ uploadPath, onAdded }: { uploadPath: string; onAdded: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<ApiError | string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError('That photo is larger than 5 MB.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('photo', file);
      await apiFetch(uploadPath, { method: 'POST', body: form });
      onAdded();
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {error && <Alert>{typeof error === 'string' ? error : (error.fields.photo ?? error.message)}</Alert>}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={handleFile}
        aria-label="Choose a photo of the item"
      />
      <Button busy={busy} onClick={() => input.current?.click()}>
        Add a photo
      </Button>
      <p className="text-xs text-slate-500">
        Take clear photos of the item and any damage, in good light. JPEG, PNG or WebP, up to 5 MB, at most 6.
      </p>
    </div>
  );
}
