import crypto from 'crypto';

// Encrypts company database passwords stored in the master database. Its key is separate
// from TWO_FACTOR_ENCRYPTION_KEY, so either one can be changed without affecting the other.
function getKey(): Buffer {
  const key = process.env.TENANT_SECRET_KEY;
  if (!key || !/^[0-9a-f]{64}$/i.test(key)) {
    throw new Error('TENANT_SECRET_KEY must be a 64-char hex string (32 bytes)');
  }
  return Buffer.from(key, 'hex');
}

export function encryptTenantSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('hex')).join(':');
}

export function decryptTenantSecret(stored: string): string {
  const [iv, authTag, encrypted] = stored.split(':').map((part) => Buffer.from(part, 'hex'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv, { authTagLength: 16 });
  decipher.setAuthTag(authTag);
  return decipher.update(encrypted).toString('utf8') + decipher.final('utf8');
}
