declare global {
  /**
   * Replaced at build time by `wxt.config.ts`. It is true only when
   * `UNIDOCK_PLAYBACK=1`, so release builds drop sequential playback code.
   */
  const __UNIDOCK_PLAYBACK__: boolean;
  /**
   * Replaced at build time by `wxt.config.ts`. True only when
   * `UNIDOCK_AI_CAPTIONS=1`, so release builds drop AI caption code.
   */
  const __UNIDOCK_AI_CAPTIONS__: boolean;
  /**
   * Replaced at build time by `wxt.config.ts`. True only when
   * `UNIDOCK_DISCOVERY=1`; release builds refuse the flag.
   */
  const __UNIDOCK_DISCOVERY__: boolean;
  /**
   * The caption server origin baked in at build time from
   * `UNIDOCK_CAPTION_SERVER`. Empty string in release builds.
   */
  const __UNIDOCK_CAPTION_SERVER__: string;
  /**
   * The aggregate statistics collector origin baked in at build time from
   * `UNIDOCK_STATS_SERVER`. Empty string when statistics are not configured.
   */
  const __UNIDOCK_STATS_SERVER__: string;
}
export {};
