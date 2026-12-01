export const localAuthMode = import.meta.env.VITE_LOCAL_AUTH === 'true';

export async function localAuthRequest(path: string, body?: Record<string, unknown>) {
  const response = await fetch(`/api/local-auth/${path}`, body ? {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  } : { method: 'GET', credentials: 'same-origin' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err: any = new Error(data.error || 'Authentication request failed.');
    if (typeof data.code === 'string') err.code = data.code;
    if (typeof data.email === 'string') err.email = data.email;
    throw err;
  }
  return data;
}
