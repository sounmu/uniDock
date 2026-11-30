/** The extension service worker, never a tab or another extension. */
export function workerSender(sender: chrome.runtime.MessageSender): boolean {
  return (
    sender.id === chrome.runtime.id &&
    sender.tab === undefined &&
    (sender.url === undefined ||
      sender.url === chrome.runtime.getURL("background.js"))
  );
}
