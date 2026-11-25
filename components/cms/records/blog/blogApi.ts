/** Browser helpers for the Blog admin screens (same-origin JSON API; errors carry the server's message). */
export class BlogRequestError extends Error {
  constructor(message: string, readonly status: number, readonly issues: Array<{ path?: Array<string | number>; message?: string }> = []) { super(message); }
}

export async function blogApi<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const response = await fetch(url, {
    cache: "no-store", ...rest,
    ...(json !== undefined ? { body: JSON.stringify(json), headers: { "Content-Type": "application/json", ...(rest.headers ?? {}) } } : {}),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new BlogRequestError(payload?.error?.message || `Request failed (${response.status})`, response.status, Array.isArray(payload?.error?.issues) ? payload.error.issues : []);
  return payload as T;
}

export type Option = { id: string; name: string; slug: string; status: string };
export const STATUS_LABEL: Record<string, string> = { draft: "Draft", published: "Published", archived: "Archived", in_review: "In review", changes_requested: "Changes requested", approved: "Approved", scheduled: "Scheduled" };
export const formatDateTime = (value: string | null | undefined) => value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";
