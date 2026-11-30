const REQUEST_MS = 5_000;

/**
 * One same-origin GET for discovery, with the per-request time limit applied
 * to reading the body too. The caller has already validated `url`.
 */
export async function discoveryGet<T>(
  url: URL,
  fetcher: typeof fetch,
  signal: AbortSignal,
  read: (response: Response) => Promise<T>,
  accept = "application/json",
): Promise<T> {
  // AbortSignal.any needs Chrome 116; the extension supports 114.
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, REQUEST_MS);
  signal.addEventListener("abort", abort, { once: true });
  try {
    if (signal.aborted) throw new Error("ABORTED");
    const response = await fetcher(url, {
      method: "GET",
      credentials: "same-origin",
      redirect: "manual",
      headers: { Accept: accept },
      signal: controller.signal,
    });
    return await read(response);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
