import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';

/**
 * Where photo files live. The database stores only metadata and the storage
 * key. Production uses a private Supabase Storage bucket; development and
 * tests use a local folder, so they need no cloud credentials.
 */
export interface PhotoStorage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  read(key: string): Promise<Buffer>;
  /** A short-lived URL the browser can load directly, or null to stream through the API. */
  signedUrl(key: string, expiresInSeconds: number): Promise<string | null>;
}

class LocalPhotoStorage implements PhotoStorage {
  constructor(private readonly root: string) {}

  private resolve(key: string) {
    return path.join(this.root, ...key.split('/'));
  }

  async put(key: string, data: Buffer) {
    const file = this.resolve(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data, { flag: 'wx' }); // never overwrite: photos are append-only
  }

  read(key: string) {
    return readFile(this.resolve(key));
  }

  async signedUrl() {
    return null;
  }
}

/** Talks to Supabase Storage's REST API with the service-role key (server side only). */
class SupabasePhotoStorage implements PhotoStorage {
  constructor(
    private readonly baseUrl: string,
    private readonly serviceKey: string,
    private readonly bucket: string,
  ) {}

  private headers(extra: Record<string, string> = {}) {
    // Legacy service_role keys are JWTs and go in both headers; new sb_secret_ keys go in apikey only.
    const auth: Record<string, string> = this.serviceKey.startsWith('sb_')
      ? { apikey: this.serviceKey }
      : { apikey: this.serviceKey, Authorization: `Bearer ${this.serviceKey}` };
    return { ...auth, ...extra };
  }

  private objectUrl(kind: 'object' | 'object/authenticated' | 'object/sign', key: string) {
    return `${this.baseUrl}/storage/v1/${kind}/${this.bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
  }

  async put(key: string, data: Buffer, contentType: string) {
    const response = await fetch(this.objectUrl('object', key), {
      method: 'POST',
      headers: this.headers({ 'Content-Type': contentType, 'x-upsert': 'false' }),
      body: new Uint8Array(data),
    });
    if (!response.ok) throw new Error(`Photo upload failed (${response.status}): ${await response.text()}`);
  }

  async read(key: string) {
    const response = await fetch(this.objectUrl('object/authenticated', key), { headers: this.headers() });
    if (!response.ok) throw new Error(`Photo download failed (${response.status})`);
    return Buffer.from(await response.arrayBuffer());
  }

  async signedUrl(key: string, expiresInSeconds: number) {
    const response = await fetch(this.objectUrl('object/sign', key), {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ expiresIn: expiresInSeconds }),
    });
    if (!response.ok) throw new Error(`Could not sign photo URL (${response.status})`);
    const { signedURL } = (await response.json()) as { signedURL: string };
    return `${this.baseUrl}/storage/v1${signedURL}`;
  }
}

export const photoStorage: PhotoStorage =
  env.STORAGE_DRIVER === 'supabase'
    ? new SupabasePhotoStorage(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, env.SUPABASE_BUCKET)
    : new LocalPhotoStorage(path.resolve(env.LOCAL_STORAGE_DIR));
