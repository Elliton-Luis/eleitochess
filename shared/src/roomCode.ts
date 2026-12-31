export const ROOM_CODE_LENGTH = 5;
/** Unambiguous alphabet without 0/O/1/I/L to avoid misreading codes */
export const ROOM_CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function isValidRoomCode(code: string): boolean {
  return /^[a-z0-9]{5}$/.test(code);
}

/**
 * Extracts and normalizes a 5-character room code from raw user input or a full invite URL.
 */
export function normalizeRoomCode(raw: string): string {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/\/m\/([a-zA-Z0-9]+)/);
  const candidate = (urlMatch ? urlMatch[1] : trimmed)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
  return candidate;
}

export function formatRoomCodeDisplay(code: string): string {
  return normalizeRoomCode(code).toUpperCase();
}

/**
 * Constant-time string equality check for comparing SHA-256 hex digests safely.
 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
