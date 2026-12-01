export const localAuthMode = import.meta.env.VITE_LOCAL_AUTH === 'true';

export async function localAuthRequest(path: string, body?: Record<string, unknown>) {
  const url = `/api/local-auth/${path}`;
  const response = await fetch(url, body ? {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  } : { method: 'GET', credentials: 'same-origin' });

  const rawText = await response.text().catch(() => '');
  let data: Record<string, any> = {};
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    console.error('[localAuthRequest] HTTP error', {
      url,
      status: response.status,
      statusText: response.statusText,
      data,
      rawSnippet: rawText ? rawText.slice(0, 300) : '',
    });
    const fallbackDetail = rawText ? ` (${rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)})` : '';
    const message = data.error || `Authentication request failed [HTTP ${response.status}]${fallbackDetail}`;
    const err: any = new Error(message);
    err.status = response.status;
    if (typeof data.code === 'string') err.code = data.code;
    if (typeof data.detail === 'string') err.detail = data.detail;
    if (typeof data.email === 'string') err.email = data.email;
    throw err;
  }
  return data;
}
