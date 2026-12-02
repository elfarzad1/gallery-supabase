export type ClientErrorSource = 'error-boundary' | 'window-error' | 'unhandled-rejection' | 'client';

export interface ClientErrorInput {
  message: string;
  name?: string;
  stack?: string;
  componentStack?: string;
  url?: string;
  source?: ClientErrorSource;
}

export interface SanitizedClientErrorPayload {
  message: string;
  name: string;
  stack?: string;
  componentStack?: string;
  url?: string;
  source: ClientErrorSource;
}

const SENSITIVE_QUERY_KEYS = ['token', 'access_token', 'code', 'otp', 'secret', 'password'];

export function sanitizeReportUrl(rawUrl?: string): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    for (const key of SENSITIVE_QUERY_KEYS) {
      if (parsed.searchParams.has(key)) {
        parsed.searchParams.set(key, 'REDACTED');
      }
    }
    const clean = `${parsed.pathname}${parsed.search}`.slice(0, 400);
    return clean || '/';
  } catch {
    return rawUrl.slice(0, 400);
  }
}

export function buildClientErrorPayload(input: ClientErrorInput): SanitizedClientErrorPayload | null {
  const msg = typeof input?.message === 'string' ? input.message.trim() : '';
  if (!msg) return null;
  const source: ClientErrorSource =
    input.source === 'error-boundary' ||
    input.source === 'window-error' ||
    input.source === 'unhandled-rejection'
      ? input.source
      : 'client';

  return {
    source,
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim().slice(0, 100) : 'Error',
    message: msg.slice(0, 500),
    ...(typeof input.stack === 'string' && input.stack.trim() ? { stack: input.stack.slice(0, 2000) } : {}),
    ...(typeof input.componentStack === 'string' && input.componentStack.trim()
      ? { componentStack: input.componentStack.slice(0, 1500) }
      : {}),
    ...(input.url ? { url: sanitizeReportUrl(input.url) } : {}),
  };
}

export class ClientErrorDeduplicator {
  private seenAt = new Map<string, number>();
  private totalReported = 0;

  constructor(private readonly windowMs = 60_000, private readonly maxPerSession = 10) {}

  shouldSend(payload: Pick<SanitizedClientErrorPayload, 'source' | 'name' | 'message'>, now = Date.now()): boolean {
    if (this.totalReported >= this.maxPerSession) return false;
    const key = `${payload.source}:${payload.name}:${payload.message.slice(0, 160)}`;
    const prev = this.seenAt.get(key);
    if (prev !== undefined && now - prev < this.windowMs) {
      return false;
    }
    this.seenAt.set(key, now);
    this.totalReported += 1;
    return true;
  }

  reset(): void {
    this.seenAt.clear();
    this.totalReported = 0;
  }
}

const sessionDeduplicator = new ClientErrorDeduplicator();
let listenersInstalled = false;

export function reportClientError(input: ClientErrorInput): void {
  if (typeof window === 'undefined') return;
  const payload = buildClientErrorPayload({
    ...input,
    url: input.url ?? window.location.href,
  });
  if (!payload) return;
  if (!sessionDeduplicator.shouldSend(payload)) return;

  try {
    void fetch('/api/client-errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify(payload),
    }).catch(() => {
      // ignore offline or aborted crash telemetry
    });
  } catch {
    // ignore
  }
}

export function installGlobalErrorListeners(): void {
  if (typeof window === 'undefined' || listenersInstalled) return;
  listenersInstalled = true;

  window.addEventListener('error', (event) => {
    const err = event.error instanceof Error ? event.error : undefined;
    const message = err?.message || event.message;
    if (!message) return;
    reportClientError({
      source: 'window-error',
      name: err?.name || 'WindowError',
      message,
      stack: err?.stack,
      url: window.location.href,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
        ? reason
        : reason && typeof reason === 'object' && 'message' in reason
        ? String((reason as { message: unknown }).message)
        : '';
    if (!message) return;
    reportClientError({
      source: 'unhandled-rejection',
      name: reason instanceof Error ? reason.name : 'UnhandledRejection',
      message,
      stack: reason instanceof Error ? reason.stack : undefined,
      url: window.location.href,
    });
  });
}
