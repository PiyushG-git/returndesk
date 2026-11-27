import exifr from 'exifr';

/**
 * Reads what a photo file says about itself. Nothing here decides anything:
 * the results are signals an agent (or the AI review) can weigh.
 */

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

/** Detects the real file type from its first bytes; the browser-sent MIME type can lie. */
export function sniffImageType(data: Buffer): ImageType | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

export interface CameraData {
  hasCameraData: boolean;
  make: string | null;
  model: string | null;
  takenAt: string | null;
  software: string | null;
  /** Plain-language signals for the agent, e.g. "No camera data in the file". */
  signals: string[];
}

const EDITING_SOFTWARE = /photoshop|gimp|lightroom|canva|midjourney|dall|stable diffusion|firefly|generated/i;

/** EXIF camera data. Missing data is a weak signal (screenshots and many apps strip it), never proof. */
export async function readCameraData(data: Buffer): Promise<CameraData> {
  let tags: Record<string, unknown> | undefined;
  try {
    tags = await exifr.parse(data, ['Make', 'Model', 'DateTimeOriginal', 'CreateDate', 'Software']);
  } catch {
    tags = undefined;
  }

  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 100) : null);
  const taken = tags?.DateTimeOriginal ?? tags?.CreateDate;
  const result: CameraData = {
    hasCameraData: Boolean(text(tags?.Make) || text(tags?.Model)),
    make: text(tags?.Make),
    model: text(tags?.Model),
    takenAt: taken instanceof Date && !Number.isNaN(taken.getTime()) ? taken.toISOString() : null,
    software: text(tags?.Software),
    signals: [],
  };

  if (!result.hasCameraData) result.signals.push('No camera make or model in the file (common for screenshots, edited or generated images, and some messaging apps).');
  if (result.software && EDITING_SOFTWARE.test(result.software)) {
    result.signals.push(`The file names editing or generation software: ${result.software}.`);
  }
  if (result.takenAt && new Date(result.takenAt).getTime() > Date.now() + 24 * 60 * 60 * 1000) {
    result.signals.push('The capture date is in the future.');
  }
  return result;
}
