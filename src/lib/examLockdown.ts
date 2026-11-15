/**
 * Exam Lockdown Engine
 *
 * Enforces the strongest lockdown controls available in standard mobile browsers,
 * PWAs, and Android WebView APKs while exposing native Android LockTask hooks
 * (`window.AndroidExamBridge`) when running inside a native wrapper.
 *
 * OS security boundaries:
 * - Standard web browsers and PWAs cannot override the hardware Power button or
 *   fully block the Android system notification shade; only a native Android host
 *   using DevicePolicyManager / Activity.startLockTask() (or Android Screen Pinning)
 *   can lock OS-level hardware keys and system drawers.
 */

export interface AndroidExamBridge {
  startLockTask?: () => void;
  stopLockTask?: () => void;
  isLockTaskActive?: () => boolean;
}

declare global {
  interface Window {
    AndroidExamBridge?: AndroidExamBridge;
  }
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

interface DocumentWithWebkitFullscreen {
  fullscreenElement: Element | null;
  webkitFullscreenElement?: Element | null;
  exitFullscreen?: () => Promise<void>;
  webkitExitFullscreen?: () => Promise<void>;
}

interface ElementWithWebkitFullscreen extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export type LockdownReason =
  | 'fullscreen_exit'
  | 'tab_switch'
  | 'window_blur'
  | 'back_button'
  | 'blocked_shortcut';

export interface LockdownState {
  isFullscreenSupported: boolean;
  isFullscreenActive: boolean;
  isWakeLockActive: boolean;
  isNativeLockTaskActive: boolean;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as unknown as DocumentWithWebkitFullscreen;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement as ElementWithWebkitFullscreen;
  return Boolean(root.requestFullscreen || root.webkitRequestFullscreen);
}

export async function requestExamFullscreen(target?: HTMLElement | null): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const el = (target || document.documentElement) as ElementWithWebkitFullscreen;
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen({ navigationUI: 'hide' });
      return true;
    }
    if (el.webkitRequestFullscreen) {
      await Promise.resolve(el.webkitRequestFullscreen());
      return true;
    }
  } catch {
    // Fullscreen can require a fresh user gesture or be declined by older mobile WebViews.
  }
  return false;
}

export async function exitExamFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as unknown as DocumentWithWebkitFullscreen;
  try {
    if (doc.fullscreenElement && doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore errors when fullscreen has already exited.
  }
}

export async function acquireScreenWakeLock(): Promise<WakeLockSentinelLike | null> {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as NavigatorWithWakeLock;
  if (!nav.wakeLock?.request) return null;
  try {
    return await nav.wakeLock.request('screen');
  } catch {
    return null;
  }
}

export function engageNativeLockTask(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.AndroidExamBridge?.startLockTask) {
      window.AndroidExamBridge.startLockTask();
      return true;
    }
  } catch {
    // Ignore if bridge method throws in browser sandbox.
  }
  return false;
}

export function releaseNativeLockTask(): void {
  if (typeof window === 'undefined') return;
  try {
    window.AndroidExamBridge?.stopLockTask?.();
  } catch {
    // Ignore cleanup errors.
  }
}

export interface LockdownAttachOptions {
  targetElement?: HTMLElement | null;
  onInterruption: (reason: LockdownReason) => void;
  onFullscreenChange?: (active: boolean) => void;
  onWakeLockChange?: (active: boolean) => void;
  /** Set true if caller manages popstate hardware-back interception directly. */
  skipHistoryTrap?: boolean;
  /** Startup grace window (ms) before fullscreen/blur transitions count as interruptions. */
  startupGraceMs?: number;
}

/**
 * Attaches active exam lockdown guards (CSS class, wake lock, fullscreen monitoring,
 * context menu/clipboard/shortcut blocks, visibility & blur monitoring, and optional
 * hardware back-button interception). Returns a cleanup function that releases all locks.
 */
export function attachExamLockdownGuards(options: LockdownAttachOptions): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined;
  }

  let disposed = false;
  let wakeSentinel: WakeLockSentinelLike | null = null;
  const startedAt = Date.now();
  const startupGraceUntil = startedAt + (options.startupGraceMs ?? 900);
  let ignoreBlurUntil = startupGraceUntil;

  document.documentElement.classList.add('exam-lockdown-active');
  document.body.classList.add('exam-lockdown-active');

  const syncWakeLock = async () => {
    if (disposed || document.hidden) return;
    if (wakeSentinel && !wakeSentinel.released) return;
    wakeSentinel = await acquireScreenWakeLock();
    options.onWakeLockChange?.(Boolean(wakeSentinel && !wakeSentinel.released));
  };

  void syncWakeLock();
  engageNativeLockTask();

  if (!options.skipHistoryTrap) {
    try {
      window.history.pushState({ examLock: true }, '', window.location.href);
    } catch {
      // Ignore history API restrictions
    }
  }

  const handleFullscreenChange = () => {
    if (disposed) return;
    const active = isFullscreenActive();
    options.onFullscreenChange?.(active);
    if (!active && Date.now() >= startupGraceUntil) {
      options.onInterruption('fullscreen_exit');
    }
  };

  const handleVisibilityChange = () => {
    if (disposed) return;
    if (document.hidden) {
      options.onInterruption('tab_switch');
    } else {
      void syncWakeLock();
    }
  };

  const handleWindowBlur = () => {
    if (disposed) return;
    // Brief grace avoids double-firing alongside fullscreen/back alerts or incoming call banners
    if (Date.now() < ignoreBlurUntil) return;
    ignoreBlurUntil = Date.now() + 450;
    if (!document.hidden) {
      options.onInterruption('window_blur');
    }
  };

  const handlePopState = () => {
    if (disposed || options.skipHistoryTrap) return;
    try {
      window.history.pushState({ examLock: true }, '', window.location.href);
    } catch {
      // Ignore history API restrictions
    }
    options.onInterruption('back_button');
  };

  const handleBeforeUnload = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = '';
  };

  const preventClipboardOrContext = (event: Event) => {
    const target = event.target as HTMLElement | null;
    // Allow normal copy/paste inside explicit text inputs/textareas only if pasting isn't restricted?
    // Keep right-click / long-press context menu and drag blocked everywhere; block copy/cut everywhere
    // to protect assessment content.
    if (
      event.type === 'paste' &&
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
    ) {
      // Block paste on exam inputs too so external answers cannot be pasted silently.
      event.preventDefault();
      return;
    }
    event.preventDefault();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (disposed) return;
    const key = event.key.toLowerCase();
    const ctrlOrMeta = event.ctrlKey || event.metaKey;

    const isBlockedDevTools =
      event.key === 'F12' ||
      (ctrlOrMeta && event.shiftKey && (key === 'i' || key === 'j' || key === 'c'));
    const isBlockedBrowserCombo =
      ctrlOrMeta && (key === 'p' || key === 's' || key === 'u' || key === 'c' || key === 'x');
    const isEscapeExit = event.key === 'Escape';

    if (isBlockedDevTools || isBlockedBrowserCombo) {
      event.preventDefault();
      options.onInterruption('blocked_shortcut');
    } else if (isEscapeExit && isFullscreenActive()) {
      event.preventDefault();
    }
  };

  document.addEventListener('fullscreenchange', handleFullscreenChange);
  document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('blur', handleWindowBlur);
  if (!options.skipHistoryTrap) {
    window.addEventListener('popstate', handlePopState);
  }
  window.addEventListener('beforeunload', handleBeforeUnload);
  document.addEventListener('contextmenu', preventClipboardOrContext, { passive: false });
  document.addEventListener('copy', preventClipboardOrContext, { passive: false });
  document.addEventListener('cut', preventClipboardOrContext, { passive: false });
  document.addEventListener('paste', preventClipboardOrContext, { passive: false });
  document.addEventListener('dragstart', preventClipboardOrContext, { passive: false });
  window.addEventListener('keydown', handleKeyDown, { passive: false });

  return () => {
    disposed = true;
    document.documentElement.classList.remove('exam-lockdown-active');
    document.body.classList.remove('exam-lockdown-active');

    document.removeEventListener('fullscreenchange', handleFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('blur', handleWindowBlur);
    if (!options.skipHistoryTrap) {
      window.removeEventListener('popstate', handlePopState);
    }
    window.removeEventListener('beforeunload', handleBeforeUnload);
    document.removeEventListener('contextmenu', preventClipboardOrContext);
    document.removeEventListener('copy', preventClipboardOrContext);
    document.removeEventListener('cut', preventClipboardOrContext);
    document.removeEventListener('paste', preventClipboardOrContext);
    document.removeEventListener('dragstart', preventClipboardOrContext);
    window.removeEventListener('keydown', handleKeyDown);

    if (wakeSentinel && !wakeSentinel.released) {
      void wakeSentinel.release().catch(() => undefined);
    }
    options.onWakeLockChange?.(false);
    releaseNativeLockTask();
    void exitExamFullscreen();
  };
}
