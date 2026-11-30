import { defineContentScript } from "wxt/utils/define-content-script";
import { detect } from "../src/discovery/detect";
import { isDiscoveryDetect } from "../src/discovery/protocol";
import { workerSender } from "../src/playback/bridge";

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
        if (!isDiscoveryDetect(message) || !workerSender(sender)) return false;
        if (location.protocol !== "https:") {
          respond(null);
          return false;
        }
        void detect(
          document,
          location.origin,
          fetch,
          AbortSignal.timeout(25_000),
        ).then(respond, () => respond(null));
        return true;
      },
    );
  },
});
