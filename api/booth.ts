import {
  BlobAccessError,
  BlobNotFoundError,
  get,
  head,
  put,
  type BlobAccessType,
} from '@vercel/blob';

interface HeartPosition {
  y: number;
  s: number;
}

interface HostBlob {
  id: string;
  host: string[];
  captions?: string[];
  createdAt: number;
}

interface GuestBlob {
  guest: string[];
  heart: HeartPosition | null;
  updatedAt: number;
}

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env ?? {};

let cachedAccess: BlobAccessType =
  env.BLOB_ACCESS === 'private' ? 'private' : 'public';

function hasBlobStore(): boolean {
  return Boolean(
    env.BLOB_READ_WRITE_TOKEN || (env.VERCEL_OIDC_TOKEN && env.BLOB_STORE_ID),
  );
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function isValidId(id: string | null): id is string {
  return typeof id === 'string' && /^[a-z0-9_-]{4,40}$/i.test(id);
}

function generateId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function isValidFrames(frames: unknown): frames is string[] {
  return (
    Array.isArray(frames) &&
    frames.length === 4 &&
    frames.every(
      (f) => typeof f === 'string' && f.startsWith('data:image/') && f.length < 1_500_000,
    )
  );
}

function cleanHeart(h: unknown): HeartPosition | null {
  if (!h || typeof h !== 'object') return null;
  const obj = h as Record<string, unknown>;
  const y = Number(obj.y);
  const s = Number(obj.s);
  return Number.isFinite(y) && y > 0 && y < 1 && Number.isFinite(s) && s > 0 && s < 1
    ? { y, s }
    : null;
}

async function withBlobAccess<T>(
  fn: (access: BlobAccessType) => Promise<T>,
): Promise<T> {
  try {
    return await fn(cachedAccess);
  } catch (err) {
    if (err instanceof BlobAccessError) {
      const alt: BlobAccessType = cachedAccess === 'public' ? 'private' : 'public';
      const result = await fn(alt);
      cachedAccess = alt;
      return result;
    }
    throw err;
  }
}

async function readBlobJson<T>(pathname: string): Promise<T | null> {
  try {
    const res = await withBlobAccess((access) =>
      get(pathname, { access, useCache: false }),
    );
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    return (await new Response(res.stream).json()) as T;
  } catch (err) {
    if (err instanceof BlobNotFoundError) return null;
    throw err;
  }
}

async function blobExists(pathname: string): Promise<boolean> {
  try {
    await head(pathname);
    return true;
  } catch (err) {
    if (err instanceof BlobNotFoundError) return false;
    throw err;
  }
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);

  if (url.searchParams.get('ping') === '1') {
    return jsonResponse({
      ok: true,
      blob: hasBlobStore(),
      cloud: true,
    });
  }

  if (!hasBlobStore()) {
    return jsonResponse({ error: 'Blob store is not configured.' }, 503);
  }

  const id = url.searchParams.get('id');
  if (!isValidId(id)) {
    return jsonResponse({ error: 'Invalid booth id' }, 400);
  }

  const hostPath = `booths/${id}/host.json`;
  const guestPath = `booths/${id}/guest.json`;

  try {
    if (url.searchParams.get('status') === '1') {
      const [hasHost, hasGuest] = await Promise.all([
        blobExists(hostPath),
        blobExists(guestPath),
      ]);
      if (!hasHost) {
        return jsonResponse({ error: 'not found' }, 404);
      }
      return jsonResponse({ host: true, guest: hasGuest });
    }

    const [hostData, guestData] = await Promise.all([
      readBlobJson<HostBlob>(hostPath),
      readBlobJson<GuestBlob>(guestPath),
    ]);

    if (!hostData || !Array.isArray(hostData.host)) {
      return jsonResponse({ error: 'not found' }, 404);
    }

    return jsonResponse({
      id,
      host: hostData.host,
      guest: guestData?.guest ?? null,
      heart: guestData?.heart ?? null,
      captions: hostData.captions,
      createdAt: hostData.createdAt,
      updatedAt: guestData?.updatedAt ?? hostData.createdAt,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load booth';
    return jsonResponse({ error: message }, 500);
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!hasBlobStore()) {
    return jsonResponse({ error: 'Blob store is not configured.' }, 503);
  }

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 4_200_000) {
      return jsonResponse({ error: 'Payload too large' }, 413);
    }
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  try {
    if (body.role === 'host') {
      if (!isValidFrames(body.frames)) {
        return jsonResponse({ error: 'Expected 4 valid image frames' }, 400);
      }

      const id = generateId();
      const captions = Array.isArray(body.captions)
        ? body.captions
            .slice(0, 4)
            .map((c) => (typeof c === 'string' ? c.slice(0, 140) : ''))
        : undefined;

      const payload: HostBlob = {
        id,
        host: body.frames,
        captions,
        createdAt: Date.now(),
      };

      await withBlobAccess((access) =>
        put(`booths/${id}/host.json`, JSON.stringify(payload), {
          access,
          addRandomSuffix: false,
          allowOverwrite: false,
          contentType: 'application/json',
          cacheControlMaxAge: 60,
        }),
      );

      return jsonResponse({ id });
    }

    if (body.role === 'guest') {
      const id = typeof body.id === 'string' ? body.id : null;
      if (!isValidId(id) || !isValidFrames(body.frames)) {
        return jsonResponse({ error: 'Invalid booth payload' }, 400);
      }

      const hostPath = `booths/${id}/host.json`;
      const guestPath = `booths/${id}/guest.json`;

      const [hasHost, hasGuest] = await Promise.all([
        blobExists(hostPath),
        blobExists(guestPath),
      ]);

      if (!hasHost) {
        return jsonResponse({ error: 'not found' }, 404);
      }
      if (hasGuest) {
        return jsonResponse({ error: 'Someone already finished this booth.' }, 409);
      }

      const payload: GuestBlob = {
        guest: body.frames,
        heart: cleanHeart(body.heart),
        updatedAt: Date.now(),
      };

      try {
        await withBlobAccess((access) =>
          put(guestPath, JSON.stringify(payload), {
            access,
            addRandomSuffix: false,
            allowOverwrite: false,
            contentType: 'application/json',
            cacheControlMaxAge: 60,
          }),
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (msg.includes('already exists') || msg.includes('precondition')) {
          return jsonResponse({ error: 'Someone already finished this booth.' }, 409);
        }
        throw err;
      }

      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: 'Unknown role' }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return jsonResponse({ error: message }, 500);
  }
}
