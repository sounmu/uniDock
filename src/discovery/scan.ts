import { collectCanvas } from "./collect";
import { detect } from "./detect";
import type { Scan } from "./protocol";

/** Detection, then structure collection when the product is Canvas. */
export async function scan(
  doc: Document,
  origin: string,
  fetcher: typeof fetch,
  signal: AbortSignal,
): Promise<Scan> {
  const detection = await detect(doc, origin, fetcher, signal);
  const endpoints =
    detection.product === "canvas"
      ? await collectCanvas(origin, fetcher, signal)
      : [];
  return { detection, endpoints };
}
