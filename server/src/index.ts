import http from 'node:http';
import { WebSocketServer } from 'ws';
import {
  checkClockTimeout,
  toPublicRoomState,
  type GameModeId,
  type TimeControlConfig,
} from '@eleitochess/shared';
import { RoomManager } from './roomManager.js';

const PORT = Number(process.env.PORT ?? 8787);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const roomManager = new RoomManager();

function applySecurityAndCors(req: http.IncomingMessage, res: http.ServerResponse): void {
  const origin = req.headers.origin;
  if (ALLOWED_ORIGINS.length === 0) {
    res.setHeader('Access-Control-Allow-Origin', origin ?? '*');
  } else if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 16 * 1024) {
      throw new Error('Payload too large');
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

const server = http.createServer(async (req, res) => {
  applySecurityAndCors(req, res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      service: 'eleitochess-server',
      now: Date.now(),
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/rooms') {
    try {
      const body = await readJsonBody(req);
      const state = roomManager.createRoom({
        roomName: typeof body.roomName === 'string' ? body.roomName : undefined,
        password: typeof body.password === 'string' ? body.password : undefined,
        timeControl:
          body.timeControl && typeof body.timeControl === 'object'
            ? (body.timeControl as Partial<TimeControlConfig>)
            : undefined,
        modeId: typeof body.modeId === 'string' ? (body.modeId as GameModeId) : undefined,
        customFen: typeof body.customFen === 'string' ? body.customFen : undefined,
        kingOfTable: typeof body.kingOfTable === 'boolean' ? body.kingOfTable : undefined,
      });
      const now = Date.now();
      sendJson(res, 201, {
        roomId: state.roomId,
        roomName: state.roomName,
        hasPassword: Boolean(state.passwordHash),
        state: toPublicRoomState(state, now),
      });
    } catch {
      sendJson(res, 400, { error: 'Corpo JSON inválido.' });
    }
    return;
  }

  const roomMatch = pathname.match(/^\/api\/rooms\/([^/]+)$/);
  if (req.method === 'GET' && roomMatch) {
    const roomId = decodeURIComponent(roomMatch[1]);
    const entry = roomManager.getRoom(roomId);
    if (!entry) {
      sendJson(res, 404, { exists: false, error: 'Sala não encontrada.' });
      return;
    }
    const now = Date.now();
    checkClockTimeout(entry.state, now);
    // Do not expose game details of password-protected rooms to unauthenticated HTTP callers
    if (entry.state.passwordHash) {
      sendJson(res, 200, {
        exists: true,
        roomId: entry.state.roomId,
        roomName: entry.state.roomName,
        hasPassword: true,
      });
      return;
    }
    sendJson(res, 200, {
      exists: true,
      hasPassword: false,
      state: toPublicRoomState(entry.state, now),
    });
    return;
  }

  sendJson(res, 404, { error: 'Rota não encontrada.' });
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  if (url.pathname !== '/ws') {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    roomManager.handleMessage(ws, data.toString());
  });
  ws.on('close', () => {
    roomManager.handleDisconnect(ws);
  });
  ws.on('error', () => {
    roomManager.handleDisconnect(ws);
  });
});

server.listen(PORT, () => {
  console.log(`[EleitoChess Server] Rodando em http://localhost:${PORT}`);
});

function shutdown() {
  roomManager.dispose();
  wss.close();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
