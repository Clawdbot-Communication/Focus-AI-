import crypto from 'node:crypto';

export function timingSafeEqualHex(aHex: string, bHex: string) {
  const a = Buffer.from(aHex, 'hex');
  const b = Buffer.from(bHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hmacSha256Hex(secret: string, message: string) {
  return crypto.createHmac('sha256', secret).update(message).digest('hex');
}

export function sha256Hex(message: string) {
  return crypto.createHash('sha256').update(message).digest('hex');
}

export function assertFreshTimestamp(tsSeconds: number, maxSkewSeconds = 300) {
  const now = Math.floor(Date.now() / 1000);
  const diff = Math.abs(now - tsSeconds);
  if (diff > maxSkewSeconds) {
    const err = new Error('TIMESTAMP_OUT_OF_RANGE');
    // @ts-expect-error tag
    err.statusCode = 401;
    throw err;
  }
}
