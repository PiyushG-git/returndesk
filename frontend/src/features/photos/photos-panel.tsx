'use client';

import { type ChangeEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { API_URL, apiFetch, type ApiError, toApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';

export interface Photo {
  id: number;
  url: string;
  source: 'AGENT' | 'CUSTOMER';
  uploadedBy: string | null;
  /** Camera data and signals; shown to agents only. */
  camera?: {
    hasCameraData: boolean;
    make: string | null;
    model: string | null;
    takenAt: string | null;
    software: string | null;
    signals: string[];
  };
  createdAt: string;
}

const MAX_BYTES = 5 * 1024 * 1024;

interface Props {
  /** POST endpoint for uploads, e.g. /api/return-requests/RD-000001/photos. */
  uploadPath: string;
  photos: Photo[];
  canAdd: boolean;
  onAdded: (photo: Photo) => void;
  /** Customer view: hide camera data, signals and uploader. */
  hideDetails?: boolean;
}

/** Evidence photos with what each file says about itself (camera data and warning signals). */
export function PhotosPanel({ uploadPath, photos, canAdd, onAdded, hideDetails = false }: Props) {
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
      const { data } = await apiFetch<{ data: Photo }>(uploadPath, { method: 'POST', body: form });
      onAdded(data);
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <Alert>{typeof error === 'string' ? error : (error.fields.photo ?? error.message)}</Alert>
      )}

      {photos.length === 0 ? (
        <p className="text-sm text-slate-500">No photos yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo) => (
            <li key={photo.id} className="space-y-1.5">
              <a href={`${API_URL}${photo.url}`} target="_blank" rel="noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element -- served by the API, not Next */}
                <img
                  src={`${API_URL}${photo.url}`}
                  alt={`Photo ${photo.id} from ${photo.source === 'CUSTOMER' ? 'the customer' : (photo.uploadedBy ?? 'an agent')}`}
                  loading="lazy"
                  className="aspect-square w-full rounded-lg object-cover ring-1 ring-slate-200"
                />
              </a>
              {photo.camera && !hideDetails && (
              <>
              <p className="text-xs text-slate-600">
                {photo.camera.hasCameraData
                  ? `${[photo.camera.make, photo.camera.model].filter(Boolean).join(' ')}${photo.camera.takenAt ? ` · taken ${formatDateTime(photo.camera.takenAt)}` : ''}`
                  : 'No camera data'}
              </p>
              {photo.camera.signals.length > 0 && (
                <p className="text-xs text-amber-700" title={photo.camera.signals.join('\n')}>
                  ⚠ {photo.camera.signals.length} signal{photo.camera.signals.length > 1 ? 's' : ''} to check
                </p>
              )}
              <p className="text-xs text-slate-400">
                {photo.source === 'CUSTOMER' ? 'Customer' : (photo.uploadedBy ?? 'Agent')}
              </p>
              </>
              )}
            </li>
          ))}
        </ul>
      )}

      {canAdd ? (
        <>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={handleFile}
            aria-label="Choose a photo"
          />
          <Button variant="secondary" busy={busy} onClick={() => input.current?.click()}>
            Add photo
          </Button>
          <p className="text-xs text-slate-500">JPEG, PNG or WebP, up to 5 MB, at most 6 per request.</p>
        </>
      ) : (
        <p className="text-xs text-slate-500">Photos can only be added before the request is decided.</p>
      )}
    </div>
  );
}
