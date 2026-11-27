'use client';

import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';

export const MAX_PHOTOS = 6;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Uploads one customer photo for a request, using the request's tracking token. */
export function uploadCustomerPhoto(trackingToken: string, file: File) {
  const form = new FormData();
  form.append('photo', file);
  return apiFetch(`/api/track/${trackingToken}/photos`, { method: 'POST', body: form });
}

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
}

/**
 * Picks the customer's photos before the request exists. Files are checked
 * here (type, 5 MB, at most 6) so a bad photo never leaves a half-saved
 * request; the server checks everything again on upload.
 */
export function PhotoPicker({ files, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  function handlePick(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    const rejected: string[] = [];
    const accepted = picked.filter((file) => {
      if (!TYPES.includes(file.type)) rejected.push(`${file.name}: not a JPEG, PNG or WebP image`);
      else if (file.size > MAX_BYTES) rejected.push(`${file.name}: larger than 5 MB`);
      else return true;
      return false;
    });
    const room = MAX_PHOTOS - files.length;
    if (accepted.length > room) rejected.push(`Only ${MAX_PHOTOS} photos are allowed; ${accepted.length - room} not added.`);
    setProblem(rejected.length ? rejected.join(' · ') : null);
    onChange([...files, ...accepted.slice(0, Math.max(room, 0))]);
  }

  return (
    <div className="space-y-3">
      {files.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a picked file */}
              <img src={previews[index]} alt={`Selected photo ${index + 1}`} className="aspect-square w-full rounded-lg object-cover ring-1 ring-slate-200" />
              <button
                type="button"
                onClick={() => onChange(files.filter((_, i) => i !== index))}
                aria-label={`Remove photo ${index + 1}`}
                className="absolute right-1 top-1 flex size-7 items-center justify-center rounded-full bg-white/90 text-sm text-slate-700 shadow ring-1 ring-slate-300 hover:bg-white"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {problem && <p className="text-sm text-rose-600">{problem}</p>}
      <input
        ref={input}
        type="file"
        multiple
        accept={TYPES.join(',')}
        className="sr-only"
        onChange={handlePick}
        aria-label="Choose photos of the item"
      />
      <Button variant="secondary" onClick={() => input.current?.click()} disabled={files.length >= MAX_PHOTOS}>
        {files.length ? 'Add more photos' : 'Add photos'}
      </Button>
      <p className="text-xs text-slate-500">
        Photos the customer sent of the item and any damage. JPEG, PNG or WebP, up to 5 MB each, at most {MAX_PHOTOS}.
      </p>
    </div>
  );
}
