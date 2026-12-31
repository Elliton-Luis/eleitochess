import {
  isValidRoomCode,
  normalizeRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from '@eleitochess/shared';
import { ChessRoomDO, type Env } from './ChessRoomDO.js';

export { ChessRoomDO };

function generateRoomId(): string {
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let id = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    id += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return id;
}

function buildHeaders(request: Request, env: Env): Headers {
  const headers = new Headers();
  const origin = request.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (allowed.length === 0) {
    headers.set('Access-Control-Allow-Origin', origin ?? '*');
  } else if (origin && allowed.includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }

  headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  return headers;
}

function withSecurityAndCors(response: Response, request: Request, env: Env): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of buildHeaders(request, env).entries()) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildHeaders(request, env) });
    }

    if (request.method === 'GET' && url.pathname === '/api/health') {
      return withSecurityAndCors(
        Response.json({ ok: true, service: 'eleitochess-worker', now: Date.now() }),
        request,
        env
      );
    }

    if (request.method === 'POST' && url.pathname === '/api/rooms') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const roomId = generateRoomId();
      const stub = env.ROOMS.get(env.ROOMS.idFromName(roomId));
      const res = await stub.fetch('https://room.internal/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, roomId }),
      });
      return withSecurityAndCors(res, request, env);
    }

    const roomMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)$/);
    if (request.method === 'GET' && roomMatch) {
      const roomId = normalizeRoomCode(decodeURIComponent(roomMatch[1]));
      if (!isValidRoomCode(roomId)) {
        return withSecurityAndCors(
          Response.json({ exists: false, error: 'Código de 5 caracteres inválido.' }, { status: 400 }),
          request,
          env
        );
      }
      const stub = env.ROOMS.get(env.ROOMS.idFromName(roomId));
      const res = await stub.fetch('https://room.internal/state');
      return withSecurityAndCors(res, request, env);
    }

    if (url.pathname === '/ws') {
      const roomId = normalizeRoomCode(url.searchParams.get('roomId') || '');
      if (!isValidRoomCode(roomId)) {
        return withSecurityAndCors(
          Response.json({ error: 'Código de 5 caracteres inválido.' }, { status: 400 }),
          request,
          env
        );
      }
      const stub = env.ROOMS.get(env.ROOMS.idFromName(roomId));
      return stub.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return withSecurityAndCors(
      Response.json({ error: 'Rota não encontrada.' }, { status: 404 }),
      request,
      env
    );
  },
} satisfies ExportedHandler<Env>;
