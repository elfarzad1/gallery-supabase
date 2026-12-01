// Authentication uses the same-origin HttpOnly session cookie.
export async function getAuthHeaders(extraHeaders: Record<string, string> = {}): Promise<Record<string, string>> {
  return { ...extraHeaders };
}
