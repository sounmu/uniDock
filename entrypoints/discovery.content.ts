import { defineContentScript } from "wxt/utils/define-content-script";
import { scan } from "../src/discovery/scan";
import { parseDiscoveryDetect } from "../src/discovery/protocol";
import { workerSender } from "../src/worker-sender";

const LOADED = Symbol.for("unidock.discovery");

// Not in the manifest: the worker injects it into the one tab the user
// diagnoses, under that tab's `activeTab` grant (src/discovery/run.ts).
export default defineContentScript({
  registration: "runtime",
  main() {
    // A second injection into the same document reuses the first listener.
    if (Reflect.get(globalThis, LOADED) || window !== window.top) return;
    Reflect.set(globalThis, LOADED, true);
    chrome.runtime.onMessage.addListener(
      (message: unknown, sender, respond) => {
        const origin = parseDiscoveryDetect(message);
        if (!origin || !workerSender(sender)) return false;
        // A page that navigated after the worker's check gets no requests.
        if (location.origin !== origin) {
          respond(null);
          return false;
        }
        void scan(
          document,
          location.origin,
          fetch,
          AbortSignal.timeout(30_000),
        ).then(respond, () => respond(null));
        return true;
      },
    );
  },
});
