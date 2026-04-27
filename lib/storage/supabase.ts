import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase Storage client (we use Supabase ONLY for object storage; the app DB
 * is Railway Postgres). All calls are server-side with the service-role key —
 * authorization is enforced upstream by `lib/auth/guards.ts`.
 *
 * Bucket convention:
 *   - `masahah-spaces`   public-read, signed-write — listing photos
 *   - `masahah-private`  private — receipts, KYC docs, signed URLs only
 */

let _client: SupabaseClient | null = null;

function getStorageClient() {
  if (_client) return _client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Storage env not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
  _client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return _client;
}

export function defaultBucket(): string {
  return process.env.SUPABASE_STORAGE_BUCKET ?? "masahah-spaces";
}

export async function uploadObject(
  bucket: string,
  path: string,
  data: Buffer | Blob | ArrayBuffer,
  contentType: string,
) {
  const c = getStorageClient();
  const { data: out, error } = await c.storage.from(bucket).upload(path, data, {
    contentType,
    upsert: false,
  });
  if (error) throw error;
  return out;
}

export async function publicUrl(bucket: string, path: string) {
  const c = getStorageClient();
  return c.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export async function signedUrl(bucket: string, path: string, expiresInSeconds = 3600) {
  const c = getStorageClient();
  const { data, error } = await c.storage.from(bucket).createSignedUrl(path, expiresInSeconds);
  if (error) throw error;
  return data.signedUrl;
}
