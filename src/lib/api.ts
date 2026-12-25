// In-memory Bearer token store (never persisted to localStorage or sessionStorage).
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export async function apiRequest<T = unknown>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(url, { ...options, headers });
  if (res.status === 204) return undefined as T;

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function streamChatMessage(params: {
  conversationId: string;
  content: string;
  attachment?: { id: string; fileName: string; mimeType: string; sizeBytes: number };
  onDelta: (text: string) => void;
  onDone: (payload: { humanTakeover: boolean; error?: string }) => void;
}): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (memoryToken) headers.Authorization = `Bearer ${memoryToken}`;

  const res = await fetch(`/api/chat/conversations/${params.conversationId}/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      content: params.content,
      attachment: params.attachment,
    }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`Chat request failed (${res.status}).`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = 'message';
  let providerError: string | undefined;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        const jsonStr = line.slice(5).trim();
        try {
          const parsed = JSON.parse(jsonStr);
          if (currentEvent === 'delta' && parsed.text) {
            params.onDelta(String(parsed.text));
          } else if (currentEvent === 'provider_error') {
            providerError = String(parsed.error || 'AI provider unavailable.');
          } else if (currentEvent === 'error') {
            providerError = String(parsed.error || 'Chat stream error.');
          } else if (currentEvent === 'done') {
            params.onDone({
              humanTakeover: Boolean(parsed.humanTakeover),
              error: providerError,
            });
            return;
          }
        } catch {
          // Ignore partial SSE JSON fragments
        }
      }
    }
  }

  params.onDone({ humanTakeover: false, error: providerError });
}

export async function downloadProtectedFile(fileId: string, fileName: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (memoryToken) headers.Authorization = `Bearer ${memoryToken}`;
  const res = await fetch(`/api/files/${fileId}/download`, { headers });
  if (!res.ok) throw new Error('Failed to download file.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
