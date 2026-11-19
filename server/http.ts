/** fetch with a timeout and retries (exponential backoff) for flaky origins. */
export async function fetchWithRetry(
  url: string,
  {
    timeoutMs = 15_000,
    retries = 2,
    backoffMs = 600,
    method = 'GET',
    headers = {},
    body,
  }: { timeoutMs?: number; retries?: number; backoffMs?: number; method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<Response> {
  let lastError: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        body,
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'user-agent': 'LandiCatalogBot/1.0 (+image cache)', ...headers },
      })
      // 4xx won't get better by retrying; 5xx and network errors might.
      if (res.ok || (res.status >= 400 && res.status < 500)) return res
      lastError = new Error(`HTTP ${res.status}`)
    } catch (err) {
      lastError = err
    }
    if (attempt < retries) await new Promise((r) => setTimeout(r, backoffMs * 2 ** attempt))
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

/** Run `fn` over `items` with at most `limit` in flight. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i], i)
      }
    }),
  )
  return out
}
