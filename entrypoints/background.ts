import { openLmsTab, verifyLectureTab } from "../src/open-tab";
import { downloadLmsFile } from "../src/download-tab";
import { defineBackground } from "wxt/utils/define-background";
import { safeLog } from "../src/security/logger";
import { ChromePlaybackStore } from "../src/playback/storage";
import {
  PlaybackRuntime,
  PlaybackRuntimeError,
  type PlayerAddress,
} from "../src/playback/runtime";
import {
  isCaptionTrackForward,
  isDiscovery,
  isPlaybackCommand,
  isPlayerBinding,
  object,
  panelSender,
  playbackErrors,
  playerPage,
  PLAYBACK_PLAYER_REVOKE,
  itemKey,
  stableId,
  type PlayerSignal,
  type PlaybackSnapshot,
  type PlaybackSource,
} from "../src/playback/bridge";
import { validHandle } from "../src/protocol";
import { detectActiveTab } from "../src/discovery/run";
import { isDiscoveryDetectRequest } from "../src/discovery/protocol";
import { allowedPage, LMS_MATCHES } from "../src/security/policy";
import { navigationUrl } from "../src/security/navigation";
import { AnalyticsRuntime } from "../src/analytics/runtime";
import {
  FALLBACK_BADGE,
  markUpdate,
  reinjectLmsContentScripts,
  takeUpdateBadge,
} from "../src/update-notice";
import { ANALYTICS_ALARM, isAnalyticsCommand } from "../src/analytics/contract";
import { videoCaptionsKey } from "../src/video-captions";
import { VideoCaptionTargets } from "../src/video-caption-targets";
import {
  applyPopupAutoCloseChange,
  isPopupAutoCloseGet,
  popupAutoCloseKey,
  popupPageSender,
  readPopupAutoClose,
  returnPopupGrant,
  syncPopupAutoClose,
} from "../src/popup-settings";
import { CaptionMediaRules } from "../src/captions/referer-rule";
import { CaptionWorkHost } from "../src/captions/work-host";
import {
  CAPTION_WORK_PORT,
  isCaptionWorkCommand,
  isOffscreenRequest,
  offscreenSender,
} from "../src/captions/work-protocol";
import { ProgressHub } from "../src/progress-hub";
import { PanelPresence, panelPortWindow } from "../src/panel-presence";
import {
  CAPTION_JOB_ALARM,
  CAPTION_JOB_PORT,
  CaptionJobMonitor,
} from "../src/captions/job-monitor";
import {
  CAPTION_TRANSCRIPT_CACHE_KEY,
  withCaptionCacheLock,
} from "../src/captions/transcript-cache";
import {
  CAPTION_SESSION_EPOCH_KEY,
  CAPTION_SESSION_KEY,
  revokeAndClear,
} from "../src/caption-server-settings";
import {
  CAPTION_ACTIVE_JOB_KEY,
  CAPTION_INSTALL_SALT_KEY,
} from "../src/captions/job-record";

async function boundedMessage(
  tabId: number,
  message: unknown,
  options: chrome.tabs.MessageSendOptions,
): Promise<unknown> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      chrome.tabs.sendMessage(tabId, message, options),
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(
          () => reject(new PlaybackRuntimeError("TIMEOUT")),
          25000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
export function createChromePlaybackRuntime(): PlaybackRuntime {
  const store = new ChromePlaybackStore();
  const ownershipKey = "unidock.playback.owned-tab";
  let ownershipLane: Promise<unknown> = Promise.resolve();
  const ownedInMemory = new Map<number, OwnedTab>();
  interface OwnedTab {
    readonly courseId: string;
    readonly itemId: string;
  }
  function ownedTab(value: unknown): value is OwnedTab {
    return (
      object(value) &&
      Object.keys(value).length === 2 &&
      stableId(value.courseId) &&
      stableId(value.itemId)
    );
  }
  function ownedPage(url: string | undefined, owner: OwnedTab): boolean {
    return Boolean(
      url &&
      (url === "about:blank" ||
        (playerPage(url) &&
          (!allowedPage(url) ||
            new URL(url).pathname ===
              `/courses/${owner.courseId}/modules/items/${owner.itemId}`))),
    );
  }
  function mutateOwnership<T>(operation: () => Promise<T>): Promise<T> {
    const next = ownershipLane.then(operation, operation);
    ownershipLane = next;
    return next;
  }
  async function registerOwnership(
    tabId: number,
    owner: OwnedTab,
  ): Promise<void> {
    await mutateOwnership(async () => {
      const stored = await chrome.storage.session.get(ownershipKey);
      const current: unknown = stored[ownershipKey];
      const tabs: Record<string, OwnedTab> = {};
      if (object(current) && current.version === 1 && object(current.tabs)) {
        for (const [id, value] of Object.entries(current.tabs))
          if (/^(0|[1-9]\d*)$/.test(id) && ownedTab(value)) tabs[id] = value;
      } else if (
        object(current) &&
        typeof current.tabId === "number" &&
        Number.isInteger(current.tabId) &&
        current.tabId >= 0 &&
        stableId(current.courseId) &&
        stableId(current.itemId)
      ) {
        // Preserve a v1 singleton until its retained tab is explicitly closed.
        tabs[String(current.tabId)] = {
          courseId: current.courseId,
          itemId: current.itemId,
        };
      }
      tabs[String(tabId)] = owner;
      await chrome.storage.session.set({
        [ownershipKey]: { version: 1, tabs },
      });
    });
  }
  function takeOwnership(tabId: number): Promise<OwnedTab | null> {
    return mutateOwnership(async () => {
      const stored = await chrome.storage.session.get(ownershipKey);
      const current: unknown = stored[ownershipKey];
      if (object(current) && current.version === 1 && object(current.tabs)) {
        const owner = current.tabs[String(tabId)];
        if (!ownedTab(owner)) return null;
        const tabs = Object.fromEntries(
          Object.entries(current.tabs).filter(
            ([id, value]) => id !== String(tabId) && ownedTab(value),
          ),
        );
        if (Object.keys(tabs).length)
          await chrome.storage.session.set({
            [ownershipKey]: { version: 1, tabs },
          });
        else await chrome.storage.session.remove(ownershipKey);
        return owner;
      }
      // Backward compatibility for the pre-map singleton record.
      if (
        !object(current) ||
        current.tabId !== tabId ||
        !stableId(current.courseId) ||
        !stableId(current.itemId)
      )
        return null;
      await chrome.storage.session.remove(ownershipKey);
      return { courseId: current.courseId, itemId: current.itemId };
    });
  }
  async function query(
    handles?: readonly string[],
    source?: PlaybackSource,
    onSelected?: (tabId: number) => void,
  ): Promise<{
    result: Record<string, unknown>;
    origin: string;
    tabId: number;
  }> {
    let pinned: chrome.tabs.Tab | undefined;
    if (source?.sourceTabId === runtime.dedicatedTabId)
      throw new PlaybackRuntimeError("RELOAD_TAB");
    // Selection handles stay pinned to their issuing document. Once selected,
    // fresh authorization reads use the player's own top-level LMS document.
    const targetTabId = source?.sourceTabId ?? runtime.dedicatedTabId;
    if (targetTabId !== null) {
      try {
        const known = await chrome.tabs.get(targetTabId);
        if (
          known.id === targetTabId &&
          known.url &&
          LMS_MATCHES.some((match) =>
            known.url?.startsWith(match.slice(0, -1)),
          ) &&
          allowedPage(known.url)
        )
          pinned = known;
      } catch {
        throw new PlaybackRuntimeError("RELOAD_TAB");
      }
      if (!pinned) throw new PlaybackRuntimeError("RELOAD_TAB");
    }
    const tabs = pinned
      ? []
      : (
          await chrome.tabs.query({
            url: LMS_MATCHES,
            ...(handles ? { active: true, lastFocusedWindow: true } : {}),
          })
        ).filter(
          (tab) =>
            tab.id !== runtime.dedicatedTabId &&
            tab.id !== undefined &&
            tab.url &&
            allowedPage(tab.url),
        );
    const tab = pinned ?? tabs.find((candidate) => candidate.active) ?? tabs[0];
    if (tab?.id === undefined || !tab.url)
      throw new PlaybackRuntimeError("OPEN_LMS");
    onSelected?.(tab.id);
    const salt = await store.accountSalt();
    const result = await boundedMessage(
      tab.id,
      handles
        ? {
            version: 1,
            type: "PLAYBACK_RESOLVE_BATCH",
            handles,
            salt,
            documentToken: source?.documentToken,
          }
        : {
            version: 1,
            type: "PLAYBACK_DISCOVER",
            salt,
            ...(source ? { documentToken: source.documentToken } : {}),
          },
      { frameId: 0 },
    );
    const current = await chrome.tabs.get(tab.id);
    if (current.url !== tab.url) throw new PlaybackRuntimeError("RELOAD_TAB");
    if (object(result) && result.status === "error") {
      const code = playbackErrors.find((code) => code === result.code);
      throw new PlaybackRuntimeError(code ?? "INVALID_RESPONSE");
    }
    if (!object(result) || result.status !== "success")
      throw new PlaybackRuntimeError("INVALID_RESPONSE");
    return { result, origin: new URL(tab.url).origin, tabId: tab.id };
  }
  const runtime: PlaybackRuntime = new PlaybackRuntime({
    store,
    now: Date.now,
    uuid: () => crypto.randomUUID(),
    async discover(source) {
      const { result, origin } = await query(undefined, source);
      if (
        Object.keys(result).length !== 3 ||
        !isDiscovery(result.discovery) ||
        result.discovery.origin !== origin ||
        !validHandle(result.documentToken) ||
        (source !== undefined && result.documentToken !== source.documentToken)
      )
        throw new PlaybackRuntimeError("INVALID_RESPONSE");
      return result.discovery;
    },
    async bind(onSelected) {
      const { result, origin, tabId } = await query(
        undefined,
        undefined,
        onSelected,
      );
      if (
        Object.keys(result).length !== 3 ||
        !isDiscovery(result.discovery) ||
        result.discovery.origin !== origin ||
        !validHandle(result.documentToken)
      )
        throw new PlaybackRuntimeError("INVALID_RESPONSE");
      return {
        discovery: result.discovery,
        source: { sourceTabId: tabId, documentToken: result.documentToken },
      };
    },
    async resolveBatch(handles, source) {
      const { result, origin } = await query(handles, source);
      const items = result.items;
      if (
        Object.keys(result).length !== 3 ||
        !isDiscovery(result.discovery) ||
        result.discovery.origin !== origin ||
        !Array.isArray(items) ||
        items.length !== handles.length ||
        items.some(
          (value) =>
            !object(value) ||
            Object.keys(value).length !== 2 ||
            !itemKey(value.id) ||
            !stableId(value.courseId) ||
            !value.id.startsWith(`${value.courseId}:`),
        ) ||
        new Set(items.map((value) => value.id)).size !== items.length
      )
        throw new PlaybackRuntimeError("INVALID_RESPONSE");
      return {
        discovery: result.discovery,
        items: items.map((value) => ({
          id: value.id,
          courseId: value.courseId,
        })),
      };
    },
    async open(url) {
      if (navigationUrl(url, url) !== url)
        throw new PlaybackRuntimeError("POLICY");
      const tab = await chrome.tabs.create({
        url: "about:blank",
        active: true,
      });
      if (tab.id === undefined)
        throw new PlaybackRuntimeError("TAB_OPEN_FAILED");
      const path = new URL(url).pathname.split("/");
      const owner = { courseId: path[2]!, itemId: path[5]! };
      // Keep a worker-local cleanup capability before storage yields. Local-data
      // deletion may erase session storage while this registration is pending.
      ownedInMemory.set(tab.id, owner);
      try {
        await registerOwnership(tab.id, owner);
      } catch {
        ownedInMemory.delete(tab.id);
        throw new PlaybackRuntimeError("STORAGE");
      }
      return tab.id;
    },
    async navigate(tabId, url) {
      if (navigationUrl(url, url) !== url)
        throw new PlaybackRuntimeError("POLICY");
      const owner = ownedInMemory.get(tabId);
      if (!owner) throw new PlaybackRuntimeError("PLAYER_LOST");
      // Only a freshly opened about:blank tab is ever navigated; it has no
      // readable URL under our host permissions, so ownership is the guard.
      await chrome.tabs.update(tabId, { url, active: true });
      if (ownedInMemory.get(tabId) !== owner)
        throw new PlaybackRuntimeError("PLAYER_LOST");
      const [, , courseId, , , itemId] = new URL(url).pathname.split("/");
      if (!courseId || !itemId) throw new PlaybackRuntimeError("POLICY");
      const next = { courseId, itemId };
      ownedInMemory.set(tabId, next);
      await registerOwnership(tabId, next);
    },
    async releaseTab(tabId) {
      // Session storage survives worker eviction but not browser restart. Never trust a reused tab ID.
      const stored = await takeOwnership(tabId);
      const owner = ownedInMemory.get(tabId) ?? stored;
      if (!owner) return;
      ownedInMemory.delete(tabId);
      let tab: chrome.tabs.Tab;
      try {
        tab = await chrome.tabs.get(tabId);
      } catch {
        return; /* A removed tab is already stopped. */
      }
      if (!ownedPage(tab.url, owner)) return;
      // Revoke in every player frame, including after worker recovery when no
      // in-memory binding remains. A navigated/removed receiver is already gone.
      await boundedMessage(tabId, PLAYBACK_PLAYER_REVOKE, {}).catch(
        () => undefined,
      );
    },
    async control(address, authorization, action) {
      if (action === "resume")
        await chrome.tabs.update(address.tabId, { active: true });
      const result = await boundedMessage(
        address.tabId,
        {
          version: 1,
          type: "PLAYBACK_PLAYER_CONTROL",
          ...authorization.binding,
          action,
          ...(action === "resume"
            ? { leaseUntil: authorization.leaseUntil }
            : {}),
        },
        { frameId: address.frameId, documentId: address.documentId },
      );
      if (!object(result) || result.ok !== true)
        throw new PlaybackRuntimeError("PLAYER_LOST");
    },
    async alarm(name, when) {
      await chrome.alarms.clear(name);
      if (when !== null) await chrome.alarms.create(name, { when });
    },
    async clearAlarmPrefix(prefix) {
      try {
        const alarms = await chrome.alarms.getAll();
        await Promise.all(
          alarms
            .filter(
              ({ name }) => name === prefix || name.startsWith(`${prefix}:`),
            )
            .map(({ name }) => chrome.alarms.clear(name)),
        );
      } catch {
        // In-memory identity checks still make an abandoned alarm harmless.
      }
    },
  });
  return runtime;
}
async function playerAddress(
  sender: chrome.runtime.MessageSender,
  runtime: PlaybackRuntime,
): Promise<PlayerAddress | null> {
  if (
    sender.id !== chrome.runtime.id ||
    sender.tab?.id !== runtime.dedicatedTabId ||
    sender.tab?.id === undefined ||
    sender.frameId === undefined ||
    !sender.documentId ||
    !sender.url ||
    !playerPage(sender.url) ||
    (sender.documentLifecycle && sender.documentLifecycle !== "active") ||
    (sender.origin && sender.origin !== new URL(sender.url).origin)
  )
    return null;
  const tab = await chrome.tabs.get(sender.tab.id);
  const topUrl = [
    tab.url,
    tab.pendingUrl,
    sender.tab.url,
    sender.tab.pendingUrl,
  ].find((url): url is string => typeof url === "string" && playerPage(url));
  if (!topUrl) return null;
  const item = runtime.dedicatedItem;
  if (!item) return null;
  if (
    allowedPage(topUrl) &&
    new URL(topUrl).pathname !==
      `/courses/${item.courseId}/modules/items/${item.id.split(":")[1]}`
  )
    return null;
  if (sender.frameId === 0 && topUrl !== sender.url) return null;
  return {
    tabId: sender.tab.id,
    frameId: sender.frameId,
    documentId: sender.documentId,
  };
}

const DEFAULT_ACTION_TITLE = "uniDock 열기";
const FALLBACK_ACTION_TITLE = "uniDock — 사이드 패널 대신 팝업으로 엽니다";

async function usePopupFallback() {
  await Promise.all([
    chrome.action.setPopup({ popup: "sidepanel.html" }),
    chrome.action.setBadgeText({ text: FALLBACK_BADGE }),
    chrome.action.setBadgeBackgroundColor({ color: "#872038" }),
    chrome.action.setTitle({ title: FALLBACK_ACTION_TITLE }),
  ]);
}

async function configurePanelAction() {
  if (typeof chrome.sidePanel?.setPanelBehavior !== "function") {
    await usePopupFallback();
    return;
  }
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch {
    await usePopupFallback();
    return;
  }
  await Promise.all([
    chrome.action.setPopup({ popup: "" }),
    clearFallbackBadge(),
    chrome.action.setTitle({ title: DEFAULT_ACTION_TITLE }),
  ]);
}

// Runs on every worker boot: undo only an earlier popup fallback, never an
// update badge the user has not seen yet.
async function clearFallbackBadge() {
  if ((await chrome.action.getBadgeText({})) === FALLBACK_BADGE)
    await chrome.action.setBadgeText({ text: "" });
}

export default defineBackground(() => {
  const captionRules =
    __UNIDOCK_AI_CAPTIONS__ && chrome.declarativeNetRequest ? new CaptionMediaRules() : null;
  // Session rules outlive the worker that added them.
  if (__UNIDOCK_AI_CAPTIONS__ && captionRules) void captionRules.sweep();
  const progress = __UNIDOCK_AI_CAPTIONS__ || __UNIDOCK_PLAYBACK__ ? new ProgressHub() : null;
  if (progress && chrome.tabs?.onUpdated)
    chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
      if (change.status === "complete") progress.tabReady(tabId, tab.url, tab.windowId);
    });
  // An open panel page takes over from the LMS pill in its own window.
  if (progress && chrome.runtime.onConnect) {
    const panels = new PanelPresence((windows) => progress.setPanels(windows));
    chrome.runtime.onConnect.addListener((port) => {
      const windowId = panelPortWindow(port.name);
      if (windowId === null) return;
      if (!port.sender || !panelSender(port.sender)) return port.disconnect();
      panels.connect(port, windowId);
    });
    chrome.tabs?.onAttached?.addListener((tabId, { newWindowId }) => {
      panels.tabMoved(tabId, newWindowId);
      progress.tabMoved(tabId, newWindowId);
    });
  }
  const captionJobs =
    __UNIDOCK_AI_CAPTIONS__ && chrome.runtime.onConnect
      ? new CaptionJobMonitor(undefined, (jobs) => progress?.setCaptions(jobs))
      : null;
  if (__UNIDOCK_AI_CAPTIONS__ && captionJobs) {
    chrome.runtime.onConnect.addListener((port) => {
      if (port.name !== CAPTION_JOB_PORT) return;
      if (!port.sender || !panelSender(port.sender)) return port.disconnect();
      captionJobs.connect(port);
    });
    // Builds without playback have no alarms grant; the alarm is only a
    // restart backstop, so following still works without it.
    chrome.alarms?.onAlarm?.addListener((alarm) => {
      if (alarm.name === CAPTION_JOB_ALARM) void captionJobs.resume();
    });
    chrome.storage?.onChanged?.addListener((changes, area) =>
      captionJobs.storageChanged(changes, area),
    );
    // The alarm exists only while a job is followed, so an idle worker boot
    // reads no caption storage. An update clears alarms and a browser restart
    // may drop them (builds without playback have none), so saved jobs are
    // also resumed on those events.
    void chrome.alarms
      ?.get?.(CAPTION_JOB_ALARM)
      ?.then((alarm) => (alarm ? captionJobs.resume() : undefined))
      .catch(() => {});
    chrome.runtime.onStartup?.addListener(() => void captionJobs.resume());
    chrome.runtime.onInstalled?.addListener(() => void captionJobs.resume());
  }
  // Reading and uploading lecture audio runs in the offscreen document this
  // host creates on demand, so it goes on after the panel closes.
  const captionWork =
    __UNIDOCK_AI_CAPTIONS__ && captionJobs && captionRules && chrome.offscreen
      ? new CaptionWorkHost({
          monitor: captionJobs,
          rules: captionRules,
          onWork: (runs) => progress?.setWork(runs),
        })
      : null;
  if (__UNIDOCK_AI_CAPTIONS__ && captionWork) {
    chrome.runtime.onConnect.addListener((port) => {
      if (port.name !== CAPTION_WORK_PORT) return;
      if (!port.sender || !offscreenSender(port.sender)) return port.disconnect();
      captionWork.connect(port);
    });
    // Local data was deleted or the sign-in changed: a run must not go on
    // under, or touch the jobs of, another account.
    chrome.storage?.onChanged?.addListener((changes, area) => {
      const cache = changes[CAPTION_TRANSCRIPT_CACHE_KEY];
      const epoch = changes[CAPTION_SESSION_EPOCH_KEY];
      if (
        (area === "local" && cache?.oldValue !== undefined && cache.newValue === undefined) ||
        (area === "session" && epoch && epoch.oldValue !== epoch.newValue)
      )
        captionWork.sessionEnded();
    });
  }
  chrome.runtime.onInstalled?.addListener((details) => {
    void markUpdate(details);
    void reinjectLmsContentScripts(details);
  });
  // Content scripts never read extension storage; lock it on every worker boot
  // instead of waiting for the first consent or playback write.
  try {
    void chrome.storage?.local
      ?.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" })
      ?.catch(() => {});
  } catch {
    // Unsupported runtime: the consent path still sets the level before writing.
  }
  // Development builds never report: the collector origin is a release build constant.
  const analytics = new AnalyticsRuntime(
    import.meta.env.PROD ? __UNIDOCK_STATS_SERVER__ : "",
    chrome.runtime.getManifest?.().version ?? "0",
    chrome.alarms?.create
      ? {
          alarm: {
            set: (when) => chrome.alarms.create(ANALYTICS_ALARM, { when }),
            clear: async () => {
              await chrome.alarms.clear(ANALYTICS_ALARM);
            },
          },
        }
      : {},
  );
  chrome.runtime.onInstalled?.addListener((details) => {
    void analytics.installed(details.reason).catch(() => {});
  });
  chrome.alarms?.onAlarm?.addListener((alarm) => {
    if (alarm.name === ANALYTICS_ALARM) void analytics.wake();
  });
  // Resume unsent reports after a worker restart, browser restart or going offline.
  void analytics.wake();
  // Chrome 114 supports these APIs; baseline tests/older unsupported runtimes may not.
  // Release builds compile playback out; the constant folds this to null.
  const playback =
    __UNIDOCK_PLAYBACK__ && chrome.storage?.local && chrome.alarms?.onAlarm
      ? createChromePlaybackRuntime()
      : null;
  // The panel requests and returns the optional portal grant around the
  // opt-in; this trusted side only keeps the portal script registered while
  // both hold and tells open portal pages to reread (including after
  // local-data deletion). Tasks run in order and read the current state.
  let popupSync: Promise<void> = Promise.resolve();
  const popupTask = (task: () => Promise<unknown>) => {
    popupSync = popupSync.then(task).then(
      () => {},
      () => {},
    );
  };
  if (typeof chrome.scripting?.getRegisteredContentScripts === "function")
    popupTask(() => syncPopupAutoClose(true));
  // The worker records which documents show subtitles, so turning the
  // setting off reaches them after the panel closed or the worker restarted.
  const videoCaptions =
    __UNIDOCK_PLAYBACK__ && chrome.storage?.session
      ? new VideoCaptionTargets()
      : null;
  if (__UNIDOCK_PLAYBACK__ && videoCaptions)
    chrome.tabs?.onRemoved?.addListener((tabId) => {
      void videoCaptions.tabRemoved(tabId).catch(() => {});
    });
  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area !== "local") return;
    if (popupAutoCloseKey in changes) popupTask(applyPopupAutoCloseChange);
    if (
      __UNIDOCK_PLAYBACK__ &&
      videoCaptions &&
      changes[videoCaptionsKey]?.newValue === false
    )
      void videoCaptions.clearAll().catch(() => {});
  });
  chrome.permissions?.onRemoved?.addListener(() =>
    popupTask(() => syncPopupAutoClose(true)),
  );
  // Reuses the snapshot a command already returned; reads status otherwise,
  // since a failed command may still have moved the runtime (blocked-login, failed).
  const notifyPlayback = (outcome?: unknown) => {
    const known = outcome as { status?: unknown; snapshot?: PlaybackSnapshot } | undefined;
    if (progress && playback) {
      if (known?.status === "success" && known.snapshot) progress.setPlayback(known.snapshot);
      else
        void playback
          .command({ version: 1, type: "PLAYBACK_STATUS" })
          .then((result) => {
            if (result.status === "success") progress.setPlayback(result.snapshot);
          })
          .catch(() => {});
    }
    try {
      void chrome.runtime
        .sendMessage({ version: 1, type: "PLAYBACK_UPDATED" })
        .catch(() => {});
    } catch {
      // A disappearing runtime receiver must not affect the state transition.
    }
  };
  chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
    if (
      progress &&
      object(message) &&
      message.version === 1 &&
      message.type === "PROGRESS_GET" &&
      Object.keys(message).length === 2
    ) {
      respond(panelSender(sender) ? progress.state() : null);
      return false;
    }
    if (isAnalyticsCommand(message)) {
      if (!panelSender(sender)) {
        respond({ ok: false });
        return false;
      }
      void analytics
        .command(message)
        .then(respond, () => respond({ ok: false }));
      return true;
    }
    if (
      object(message) &&
      message.version === 1 &&
      message.type === "UPDATE_NOTICE_TAKE" &&
      Object.keys(message).length === 2
    ) {
      if (!panelSender(sender)) {
        respond({ updated: false });
        return false;
      }
      void takeUpdateBadge().then((updated) => respond({ updated }));
      return true;
    }
    if (__UNIDOCK_DISCOVERY__ && isDiscoveryDetectRequest(message)) {
      if (!panelSender(sender)) {
        respond({ status: "error", code: "NO_ACCESS" });
        return false;
      }
      void detectActiveTab().then(respond, () =>
        respond({ status: "error", code: "NO_ACCESS" }),
      );
      return true;
    }
    if (isPopupAutoCloseGet(message)) {
      if (!popupPageSender(sender)) {
        respond({ ok: false });
        return false;
      }
      void readPopupAutoClose().then(respond, () => respond({ ok: false }));
      return true;
    }
    if (
      object(message) &&
      message.version === 1 &&
      message.type === "LOCAL_DATA_DELETE_ALL" &&
      Object.keys(message).length === 2
    ) {
      if (!panelSender(sender)) {
        respond({ status: "error", code: "POLICY" });
        return false;
      }
      void analytics
        .erase(async () => {
          // The opt-in goes first, then its optional grant, before the panel
          // (which holds its popup change lock until this reply) may turn it on.
          // Playback erases only its own keys; reset the popup opt-in too.
          const erase = async () => {
            if (!playback) return chrome.storage.local.clear();
            await chrome.storage.local.remove([popupAutoCloseKey, videoCaptionsKey]);
            if (__UNIDOCK_AI_CAPTIONS__)
              await chrome.storage.local.remove([
                CAPTION_SESSION_KEY,
                CAPTION_INSTALL_SALT_KEY,
                CAPTION_ACTIVE_JOB_KEY,
                "unidock.caption-transcripts.v1",
              ]);
          };
          // The caption session is revoked and erased under its lock, so a
          // sign-in or refresh answered later cannot store tokens again.
          if (__UNIDOCK_AI_CAPTIONS__)
            await withCaptionCacheLock(() => revokeAndClear(erase));
          else await erase();
          if (!playback) {
            await returnPopupGrant();
            return { status: "success" };
          }
          await returnPopupGrant();
          return playback.command({
            version: 1,
            type: "LOCAL_DATA_DELETE_ALL",
          });
        })
        .then(
          (result) => {
            respond(result);
            notifyPlayback(result);
          },
          () => respond({ status: "error", code: "STORAGE" }),
        );
      return true;
    }
    if (__UNIDOCK_PLAYBACK__ && isCaptionTrackForward(message)) {
      if (!panelSender(sender) || !videoCaptions) {
        respond({ ok: false });
        return false;
      }
      void videoCaptions
        .deliver(
          { tabId: message.tabId, documentId: message.documentId },
          message.cues,
        )
        .then(
          (ok) => respond({ ok }),
          () => respond({ ok: false }),
        );
      return true;
    }
    if (__UNIDOCK_PLAYBACK__ && isPlaybackCommand(message)) {
      if (!panelSender(sender)) {
        respond({ status: "error", code: "POLICY" });
        return false;
      }
      if (!playback) {
        respond({ status: "error", code: "UNAVAILABLE" });
        return false;
      }
      void playback.command(message).then((result) => {
        // Reply first: panel convergence is best-effort and must never extend or
        // change the outcome of the command that caused it. STATUS is the read
        // used to consume this invalidation, so broadcasting it would loop.
        respond(result);
        if (message.type !== "PLAYBACK_STATUS") notifyPlayback(result);
        else if (progress && result.status === "success") progress.setPlayback(result.snapshot);
      });
      return true;
    }
    if (
      __UNIDOCK_PLAYBACK__ &&
      playback &&
      object(message) &&
      message.version === 1 &&
      [
        "PLAYBACK_PLAYER_HELLO",
        "PLAYBACK_PLAYER_EVENT",
        "PLAYBACK_PLAYER_LEASE",
      ].includes(String(message.type))
    ) {
      void (async () => {
        const address = await playerAddress(sender, playback);
        if (!address) return { ok: false };
        if (
          message.type === "PLAYBACK_PLAYER_HELLO" &&
          Object.keys(message).length === 2
        )
          return { ok: true, authorization: await playback.authorize(address) };
        if (!isPlayerBinding(message)) return { ok: false };
        if (
          message.type === "PLAYBACK_PLAYER_LEASE" &&
          Object.keys(message).length === 5
        )
          return {
            ok: true,
            authorization: await playback.lease(address, message),
          };
        const states: readonly PlayerSignal[] = [
          "starting",
          "playing",
          "paused",
          "ended",
          "blocked-login",
          "blocked-autoplay",
          "failed",
        ];
        const state = states.find((state) => state === message.state);
        if (
          message.type === "PLAYBACK_PLAYER_EVENT" &&
          Object.keys(message).length ===
            (message.nativeResumeAvailable === undefined ? 6 : 7) &&
          (message.nativeResumeAvailable === undefined ||
            (state === "paused" && message.nativeResumeAvailable === false)) &&
          state
        ) {
          const ok = await playback.signal(
            address, message, state, message.nativeResumeAvailable !== false,
          );
          if (ok) notifyPlayback();
          return { ok };
        }
        return { ok: false };
      })().then(respond, () => respond({ ok: false }));
      return true;
    }
    if (__UNIDOCK_AI_CAPTIONS__ && isCaptionWorkCommand(message)) {
      if (!panelSender(sender)) {
        respond({ status: "error", code: "POLICY" });
        return false;
      }
      if (!captionWork) {
        respond({ status: "error", code: "UNAVAILABLE" });
        return false;
      }
      void captionWork
        .command(message)
        .then(respond, () => respond({ status: "error", code: "UNKNOWN" }));
      return true;
    }
    if (__UNIDOCK_AI_CAPTIONS__ && isOffscreenRequest(message)) {
      if (!captionWork || !offscreenSender(sender)) {
        respond({ status: "error", code: "POLICY" });
        return false;
      }
      void captionWork
        .request(message)
        .then(respond, () => respond({ status: "error", code: "UNKNOWN" }));
      return true;
    }
    if (object(message) && message.type === "DOWNLOAD_LMS_FILE") {
      void downloadLmsFile(message, sender).then(respond);
      return true;
    }
    if (
      __UNIDOCK_AI_CAPTIONS__ &&
      object(message) &&
      message.type === "VERIFY_LECTURE_TAB"
    ) {
      void verifyLectureTab(message, sender).then(respond);
      return true;
    }
    if (
      !message ||
      typeof message !== "object" ||
      (message as Record<string, unknown>).type !== "OPEN_LMS_TARGET"
    )
      return false;
    void openLmsTab(message, sender).then(respond);
    return true;
  });
  if (__UNIDOCK_PLAYBACK__ && playback) {
    // Recreate alarms on every worker boot as well as browser startup: Chrome does not guarantee persistence.
    const recover = () => {
      void playback.startup().then(notifyPlayback);
    };
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === ANALYTICS_ALARM || alarm.name === CAPTION_JOB_ALARM) return;
      void playback.alarm(alarm.name).then(notifyPlayback);
    });
    chrome.runtime.onStartup?.addListener(recover);
    chrome.runtime.onInstalled?.addListener(recover);
    chrome.tabs.onRemoved.addListener((tabId) => {
      void Promise.all([playback.sourceLost(tabId), playback.lost(tabId)]).then(
        (changed) => {
          if (changed.some(Boolean)) notifyPlayback();
        },
      );
    });
    chrome.tabs.onUpdated.addListener((tabId, change) => {
      if (change.status === "loading")
        void playback.sourceLost(tabId).then((changed) => {
          if (changed) notifyPlayback();
        });
      if (
        tabId === playback.dedicatedTabId &&
        change.url &&
        change.url !== "about:blank" &&
        !playerPage(change.url)
      )
        void playback.lost(tabId).then((changed) => {
          if (changed) notifyPlayback();
        });
    });
    recover();
  }
  void configurePanelAction().catch(() => safeLog("PANEL_SETUP_FAILED"));
});
