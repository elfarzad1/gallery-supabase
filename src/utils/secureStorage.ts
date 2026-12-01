/**
 * Phase D.2: Client-Side AES-GCM Encrypted Browser Storage & Sign-Out Purge
 *
 * - Uses Web Crypto API (AES-GCM 256-bit) so no sensitive demo/guest data sits
 *   in localStorage as readable plaintext JSON.
 * - Live authenticated PII (orders, contact messages, reviews with emails) is
 *   kept strictly in memory or in the server session and NEVER written to localStorage.
 */

export type StorageScope = 'session' | 'persistent';

interface EncryptedClientEnvelope {
  __enc: 'aes-gcm-v1';
  scope: StorageScope;
  iv: string;
  ct: string;
}

const SESSION_KEY_STORAGE = '__npv_sk_v1';
const DEVICE_SALT_STORAGE = '__npv_ds_v1';

const SENSITIVE_EXACT_KEYS = [
  'npv_orders',
  'npv_contact_messages',
  'npv_product_reviews',
  'npv_broadcast_messages',
  'npv_demo_user',
  'npv_demo_interactions',
  'npv_chat_session_id',
  'npv_gemini_seo_audit',
  'npv_gemini_seo_audit_time',
  'npv_gemini_seo_audit_timestr',
];

const SENSITIVE_PREFIXES = [
  'npv_chat_thread_',
  'npv_broadcasts_seen_at_',
  'npv_demo_user_favorites_',
];

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function hasWebCrypto(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.crypto !== 'undefined' &&
    typeof window.crypto.subtle !== 'undefined'
  );
}

function getOrCreateSessionSecret(): string {
  try {
    let secret = window.sessionStorage.getItem(SESSION_KEY_STORAGE);
    if (!secret && hasWebCrypto()) {
      const rnd = new Uint8Array(32);
      window.crypto.getRandomValues(rnd);
      secret = bytesToBase64(rnd);
      window.sessionStorage.setItem(SESSION_KEY_STORAGE, secret);
    }
    return secret || 'npv-ephemeral-session-fallback';
  } catch {
    return 'npv-ephemeral-session-fallback';
  }
}

function getOrCreatePersistentSalt(): string {
  try {
    let salt = window.localStorage.getItem(DEVICE_SALT_STORAGE);
    if (!salt && hasWebCrypto()) {
      const rnd = new Uint8Array(24);
      window.crypto.getRandomValues(rnd);
      salt = bytesToBase64(rnd);
      window.localStorage.setItem(DEVICE_SALT_STORAGE, salt);
    }
    return salt || 'npv-device-salt-fallback';
  } catch {
    return 'npv-device-salt-fallback';
  }
}

const keyCache: Partial<Record<StorageScope, CryptoKey>> = {};

async function getAesKey(scope: StorageScope): Promise<CryptoKey | null> {
  if (!hasWebCrypto()) return null;
  if (keyCache[scope]) return keyCache[scope]!;

  try {
    const encoder = new TextEncoder();
    if (scope === 'session') {
      const rawBytes = base64ToBytes(getOrCreateSessionSecret());
      const keyMaterial =
        rawBytes.length === 32
          ? rawBytes
          : new Uint8Array(await window.crypto.subtle.digest('SHA-256', rawBytes as unknown as BufferSource));
      const key = await window.crypto.subtle.importKey(
        'raw',
        keyMaterial as unknown as BufferSource,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
      keyCache.session = key;
      return key;
    }

    const originSeed = `${window.location.origin}|npv-decor-client-v1|${getOrCreatePersistentSalt()}`;
    const baseKey = await window.crypto.subtle.importKey(
      'raw',
      encoder.encode(originSeed),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    const derived = await window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: encoder.encode('npv-persistent-aes-gcm-salt'),
        iterations: 15000,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    keyCache.persistent = derived;
    return derived;
  } catch {
    return null;
  }
}

export async function secureSetItem<T>(
  key: string,
  value: T,
  scope: StorageScope = 'persistent'
): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(value);
    const aesKey = await getAesKey(scope);
    if (!aesKey) {
      // Fallback only in environments without Web Crypto (e.g. non-secure test contexts)
      window.localStorage.setItem(key, serialized);
      return;
    }

    const iv = new Uint8Array(12);
    window.crypto.getRandomValues(iv);
    const encoded = new TextEncoder().encode(serialized);
    const cipherBuffer = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encoded
    );

    const envelope: EncryptedClientEnvelope = {
      __enc: 'aes-gcm-v1',
      scope,
      iv: bytesToBase64(iv),
      ct: bytesToBase64(new Uint8Array(cipherBuffer)),
    };
    window.localStorage.setItem(key, JSON.stringify(envelope));
  } catch {
    // ignore storage quota errors
  }
}

export async function secureGetItem<T>(
  key: string,
  fallback: T,
  expectedScope: StorageScope = 'persistent'
): Promise<T> {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;

    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      parsed.__enc === 'aes-gcm-v1' &&
      typeof parsed.iv === 'string' &&
      typeof parsed.ct === 'string'
    ) {
      const scope: StorageScope = parsed.scope === 'session' ? 'session' : 'persistent';
      const aesKey = await getAesKey(scope);
      if (!aesKey) return fallback;
      const iv = base64ToBytes(parsed.iv);
      const ct = base64ToBytes(parsed.ct);
      const decryptedBuffer = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as unknown as BufferSource },
        aesKey,
        ct as unknown as BufferSource
      );
      const plaintext = new TextDecoder().decode(decryptedBuffer);
      return JSON.parse(plaintext) as T;
    }

    // Legacy plaintext value found: upgrade it immediately to encrypted form
    await secureSetItem(key, parsed as T, expectedScope);
    return parsed as T;
  } catch {
    return fallback;
  }
}

export function secureRemoveItem(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

export function purgeSensitiveClientStorage(options?: { preserveDemoUsersList?: boolean }): void {
  if (typeof window === 'undefined') return;
  try {
    for (const exactKey of SENSITIVE_EXACT_KEYS) {
      window.localStorage.removeItem(exactKey);
    }
    if (!options?.preserveDemoUsersList) {
      window.localStorage.removeItem('npv_demo_users_list');
    }

    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      if (SENSITIVE_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));

    window.sessionStorage.removeItem(SESSION_KEY_STORAGE);
    delete keyCache.session;
  } catch {
    // ignore cleanup failures
  }
}
