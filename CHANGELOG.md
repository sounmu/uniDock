# Changelog

## 0.8.2 - 2026-12-30

- Strip caption tags in linear time, so a malformed caption file with many
  unclosed tags no longer freezes the panel. Normal captions read the same.
- Take the lecture content id from the validated media URL instead of the
  player page's own copy, ignore an invalid duration and drop other fields.

## 0.8.1 - 2026-11-28

- Clear stale caption progress on LMS pages when a background restart finds
  the job already complete, and refresh an open panel after reconnection.
- Keep newer progress updates when an earlier status request replies late.
- Keep caption queues updating across repeated successful reconnections.
- Coordinate popup auto-close changes across panel pages and avoid saving
  an enabled setting after another page has returned its permission.

## 0.8.0 - 2026-11-27

- Move audio extraction, upload and the multi-lecture queue into an offscreen
  extension document. Once the worker accepts a run, closing the side panel
  no longer interrupts it; reopening the panel restores progress and cancel
  controls. AI caption builds add the `offscreen` permission.
- Before the multi-lecture caption queue sends a lecture's audio, check that
  the lecture tab's address equals the lecture that was opened and that the tab
  holds one KU player. A lecture that fails the check is skipped with
  `LECTURE_MISMATCH` and the queue moves on. 0.7.0 only checked that the player
  differed from the previous lecture's.
- When the tab-open rate limit rejects a lecture, wait and reopen the same
  lecture for up to one limiter window instead of failing the rest of the queue.
- Pin the work strip (the running job and "지금 보는 강의 자막 추출") and the
  course-material select bar to the top, fit the captions screen in one view,
  show progress as a ring, and hide the LMS progress pill in windows where the
  panel is open.
- Hide the "지금 보는 강의 자막 추출" row while that lecture's caption audio is
  being read or uploaded.
- Release notes also cover uniDock Server 1.3.0, which reuses an existing
  transcript for the same audio and still counts one use.
- Update bundled release notes, privacy-policy version labels, the lecture
  check wording, and the caption-reuse retention wording (each request keeps
  its own copy for six months), and release documentation.

## 0.7.0 - 2026-11-26

- Pick several lectures by course and week and make their AI captions one after
  another in one lecture tab. Home "자막 추출" and a recording's caption button
  both open this picker, and it never lets you pick more lectures than today's
  remaining uses.
- AI captions allow 7 uses a day instead of 7 a week, and the pick and confirm
  screens show how many are left today.
- When the active tab is a lecture player, the captions panel offers to make
  captions for that lecture at the top.
- Keep two AI caption audio upload chunks in flight and show upload progress
  continuously while each chunk is sent. Older caption servers fall back to one
  chunk at a time.
- Save caption TXT and JSON downloads under `uniDock/`, next to course
  materials, instead of `output/`.
- Match every loading skeleton to the size and position of its loaded rows.
- Draw checkboxes with theme colors so the wide tap area no longer flashes a
  gray square.
- Release notes also cover uniDock Server 1.2.0, which resets the caption limit
  daily and accepts two upload chunks at once, and 1.1.0, which transcribes
  English lectures in English and stops repeated-sentence loops.
- Update bundled release notes, privacy-policy version labels, and release
  documentation.

## 0.6.0 - 2026-11-24

- Show timed official (VTT) and AI captions on the KU lecture video as a native
  subtitle track, in windowed and fullscreen playback. Untimed screen scripts
  stay off the video.
- Add a settings toggle for on-video captions, on by default. Turning it off
  removes subtitles already shown, even after the panel was closed.
- Keep video-relative cue start and end times. Older cached AI captions still
  load but are not shown on the video.
- Show AI caption progress as preparing, queued, and generating before the
  percentage appears, without server status details.
- Update bundled release notes, privacy-policy version labels and data notes,
  and release documentation.

## 0.5.9 - 2026-11-23

- Play recordings that are posted as learning-module items, accepting KU's
  saved-position prompt so playback continues from the saved position and still
  advances when that position is near the end.
- Generate AI captions for learning-module lectures.
- Show no captions instead of unreadable captions when KU answers a missing
  caption file with its HTML page, as some learning-module lectures do.
- Start playback faster by checking up to three courses' lecture lists at once.
- Remove the full to-do shortcut from Home; the full list stays in Schedule.
- Keep the AI caption card above the bottom tab bar.
- Update bundled release notes, privacy-policy version labels, and release
  documentation.

## 0.5.8 - 2026-11-12

- Organize the panel into Home, Courses, Schedule, and Settings, with the nearest
  unfinished deadlines and lecture tools available from Home.
- Open playback and captions from lecture details while preserving the source
  screen, focus, scroll position, selections, and ongoing work across navigation.
- Show actual lecture pauses, including LMS pauses on tab switches, and resume
  the retained authorized video in its existing tab without resetting its
  position or selected playlist.
- Preserve direct-player recovery when a panel resume is denied by autoplay
  policy, with fresh access checks and unchanged stop/revocation boundaries.
- Remove the outer shadow from the LMS progress capsule.
- Gate progress-notification tests by supported build features, add native
  visibility/focus diagnostics, and allow 30 minutes for the complete CI job
  without extending individual test timeouts.
- Update bundled release notes, privacy-policy version labels, and release
  documentation.

## 0.5.7 - 2026-11-11

- Replace separate current/next cards with a compact autoplay playlist and
  cleaned course names.
- Group video selection by module, add title search that preserves selection
  order, and keep the selection count and playback actions visible while scrolling.
- Unify refresh icons, use neutral hover and loading colors, increase side
  padding, and show loading placeholders without an extra notice.
- Keep authorized playback running across tab changes and synchronize native
  player pause/resume with the extension.
- Retain measured completion evidence across native resume and accept valid
  playback events from inactive dedicated tabs, preserving explicit stop,
  identity, authorization, and login-recovery checks.
- Simplify the first usage-statistics notice and align local-data deletion with
  the settings action style while retaining confirmation.
- Update playback guidance, bundled release notes, privacy-policy labels, and
  release documentation.

## 0.5.6 - 2026-11-10

- Save materials directly in `uniDock/<course>/`, dropping the per-board folder
  and stripping the term code, parenthesized tags and section suffix from the
  LMS course title.
- Keep each download's completion status correct when boards share a file name.
- Reserve side panel scrollbar space so content and button widths stay stable
  when the list starts or stops scrolling.
- Fetch audio in groups of up to 256 byte ranges, with two groups in flight
  and a 1 MiB audio payload limit per group.
- Preserve audio ordering and cancel sibling requests when extraction fails.
- Update the extension version and privacy-policy version labels.

## 0.5.4 - 2026-11-06

- Track AI caption jobs in the background worker, so progress keeps updating
  while the side panel is closed and several lectures can be followed at once.
- Show a Live Activity-style progress capsule on LMS pages for AI captions and
  automatic playback, announced only on stage changes and closable per stage.
- Mark the playback and caption tabs with a dot while work is in progress and
  show a one-line progress row on other screens that opens the right tab.
- Push progress only on change and skip LMS tabs entirely while nothing is running.
- Update bundled release notes and the privacy-policy version.

## 0.5.3 - 2026-11-05

- Redesign AI caption confirmation, progress, completion, and error cards with
  larger text, clearer steps, separate TXT/JSON downloads, and full-text copying.
- Display every caption line and restore locally cached captions in a dedicated
  reading screen with compact export controls.
- Bound the local AI transcript cache to 20 lectures and 4 MiB, honor server
  expiration, and remove cached transcripts when clearing local data.
- Update the privacy policy and bundled release notes for local caption storage.

## 0.5.2 - 2026-11-04

- Ship the side panel refresh that the 0.5.1 release assets did not include:
  five bottom tabs, translucent cards, and assignment status icons; the LMS link
  moves into settings.
- Document multi-university integration boundaries and the Ewha discovery checklist.
- Update the privacy-policy version.

## 0.5.1 - 2026-11-03

- Replace installation-level analytics with bounded aggregate usage reports and
  preserve explicit opt-out choices.
- Keep daily reach accounting consistent after disabling statistics or clearing
  unsent local data.
- Pin server contract bundle 1.0.0 and reject unsupported transcript schemas.
- Synchronize both logged-out refreshes in the playback login-recovery E2E.
- Update bundled release notes and the privacy-policy version.
- Pin the development-only minimatch dependency to 11.0.1 for
  GHSA-g3hv-75wg-m249.

The extension release version is independent of server and API contract versions.
GitHub release assets do not imply Chrome Web Store submission or production
server deployment.
