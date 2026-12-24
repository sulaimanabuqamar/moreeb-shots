// Browser only. One call to the app's own server. Never throws: when nothing came back, `error` says so in plain words.
export type Reply<T> = { ok: boolean; status: number; error?: string } & Partial<T>;

export async function call<T>(path: string, body?: object): Promise<Reply<T>> {
  try {
    const r = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    return { ...j, ok: r.ok, status: r.status, ...(r.ok ? {} : { error: j.error || "Something went wrong. Please try again." }) };
  } catch {
    return { ok: false, status: 0, error: "No connection. Please try again." } as Reply<T>;
  }
}
