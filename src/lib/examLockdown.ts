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
  lockBackButton?: (locked: boolean) => void;
}

declare global {
  interface Window {
    AndroidExamBridge?: AndroidExamBridge;
  }
}

interface NavigatorWithKeyboardLock {
  keyboard?: {
    lock?: (keyCodes?: string[]) => Promise<void>;
    unlock?: () => void;
  };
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
    } else if (el.webkitRequestFullscreen) {
      await Promise.resolve(el.webkitRequestFullscreen());
    } else {
      return false;
    }
    try {
      const nav = navigator as unknown as NavigatorWithKeyboardLock;
      await nav.keyboard?.lock?.(['Escape']);
    } catch {
      // Keyboard Lock API is unsupported on mobile browsers and some non-Chromium desktops.
    }
    return true;
  } catch {
    // Fullscreen can require a fresh user gesture or be declined by older mobile WebViews.
  }
  return false;
}

export async function exitExamFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as unknown as DocumentWithWebkitFullscreen;
  try {
    const nav = typeof navigator !== 'undefined' ? (navigator as unknown as NavigatorWithKeyboardLock) : null;
    nav?.keyboard?.unlock?.();
  } catch {
    // Ignore unsupported keyboard unlock calls.
  }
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
  let engaged = false;
  try {
    window.AndroidExamBridge?.lockBackButton?.(true);
    if (window.AndroidExamBridge?.lockBackButton) {
      engaged = true;
    }
    if (window.AndroidExamBridge?.startLockTask) {
      window.AndroidExamBridge.startLockTask();
      engaged = true;
    }
  } catch {
    // Ignore if bridge method throws in browser sandbox.
  }
  return engaged;
}

export function releaseNativeLockTask(): void {
  if (typeof window === 'undefined') return;
  try {
    window.AndroidExamBridge?.lockBackButton?.(false);
    window.AndroidExamBridge?.stopLockTask?.();
  } catch {
    // Ignore cleanup errors.
  }
}

export interface ArmBackGuardOptions {
  fromUserGesture?: boolean;
}

/**
 * Pushes a tagged history guard entry while preserving existing React Router state.
 * Tracks whether the guard entry was pushed during real user activation so Chrome's
 * History Manipulation Intervention cannot skip past it on mobile Back presses.
 */
export function armExamBackNavigationGuard(
  url?: string,
  options: ArmBackGuardOptions = {}
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const currentState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};
    const navWithActivation =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { userActivation?: { isActive?: boolean } })
        : null;
    const supportsUserActivation = typeof navWithActivation?.userActivation?.isActive === 'boolean';
    const isActivated = supportsUserActivation
      ? Boolean(navWithActivation?.userActivation?.isActive)
      : Boolean(options.fromUserGesture);

    const hasGuard = currentState.quizsphereExamGuard === true;
    const hasActivatedGuard = currentState.quizsphereGuardActivated === true;

    // Already protected by a genuinely user-activated guard entry — do not bloat history.
    if (hasGuard && (hasActivatedGuard || !isActivated)) {
      return true;
    }

    const targetUrl =
      url ?? `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.history.pushState(
      {
        ...currentState,
        quizsphereExamGuard: true,
        quizsphereGuardActivated: isActivated,
      },
      '',
      targetUrl
    );
    return true;
  } catch {
    return false;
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
    armExamBackNavigationGuard();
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

  const handlePopState = (event: PopStateEvent) => {
    if (disposed || options.skipHistoryTrap) return;
    event.stopImmediatePropagation?.();
    ignoreBlurUntil = Date.now() + 450;
    armExamBackNavigationGuard();
    options.onInterruption('back_button');
  };

  const handleNativeBackButton = (event: Event) => {
    if (disposed) return;
    event.preventDefault();
    event.stopImmediatePropagation?.();
    ignoreBlurUntil = Date.now() + 450;
    options.onInterruption('back_button');
  };

  const handleUserGestureReArm = () => {
    if (disposed || options.skipHistoryTrap) return;
    // Re-arming inside a real pointer/key gesture satisfies Chromium's user-activation
    // check for history.pushState so subsequent Android Back presses stay trapped.
    armExamBackNavigationGuard(undefined, { fromUserGesture: true });
  };

  const handleBeforeUnload = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = '';
  };

  const preventClipboardOrContext = (event: Event) => {
    const target = event.target as HTMLElement | null;
    // Keep right-click / long-press context menu and drag blocked everywhere; block copy/cut/paste
    // across the assessment to protect question integrity.
    if (
      event.type === 'paste' &&
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
    ) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (disposed) return;
    if (!options.skipHistoryTrap) {
      armExamBackNavigationGuard(undefined, { fromUserGesture: true });
    }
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
  document.addEventListener('backbutton', handleNativeBackButton, true);
  if (!options.skipHistoryTrap) {
    window.addEventListener('popstate', handlePopState, true);
    window.addEventListener('pointerdown', handleUserGestureReArm, true);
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
    document.removeEventListener('backbutton', handleNativeBackButton, true);
    if (!options.skipHistoryTrap) {
      window.removeEventListener('popstate', handlePopState, true);
      window.removeEventListener('pointerdown', handleUserGestureReArm, true);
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
