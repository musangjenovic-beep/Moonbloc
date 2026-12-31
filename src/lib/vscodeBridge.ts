import type {
  AiActivityEvent,
  CameraFocusPart,
  StudioProject,
  ViewerFeedbackNote,
} from '../types/studio';

interface VsCodeBridgeHandlers {
  onLoadProject: (project: StudioProject, activity?: AiActivityEvent) => void;
  onCapturePng: () => string | undefined;
  onCaptureAngles?: (
    targetId?: string,
    angles?: Array<'front' | 'three_quarter' | 'side_left' | 'side_right' | 'closeup_face' | 'back'>
  ) => Array<{ angle: string; dataUrl: string }>;
  onSeek?: (time: number) => void;
  onActivity?: (event: AiActivityEvent) => void;
  onFocusPart?: (charId: string, part: CameraFocusPart, angle?: 'front' | 'three_quarter' | 'side_left' | 'side_right' | 'back') => void;
  onSetFollowAi?: (enabled: boolean) => void;
  onInspectCharacter?: (charId: string) => Record<string, unknown> | null;
  onSetViewerMode?: (enabled: boolean) => void;
}

export function isVsCodeViewerMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('viewer') === '1' || params.get('viewer') === 'true') return true;
    if (params.get('viewer') === '0' || params.get('studio') === '1') return false;
  } catch {
    // ignore URL parsing errors
  }
  return window.parent !== window;
}

export function sendFeedbackToVsCode(note: ViewerFeedbackNote): boolean {
  if (typeof window === 'undefined' || window.parent === window) return false;
  window.parent.postMessage({ type: 'moonbloc:viewerFeedback', note }, '*');
  return true;
}

export function sendCapturedPngToVsCode(dataUrl: string, auto = false, label?: string): boolean {
  if (typeof window === 'undefined' || window.parent === window) return false;
  if (!dataUrl || !dataUrl.startsWith('data:image/png;base64,')) return false;
  window.parent.postMessage({ type: 'moonbloc:capturedPng', dataUrl, auto, label }, '*');
  return true;
}

/**
 * postMessage bridge when Moonbloc is embedded inside the VS Code Webview.
 * Supports live project sync, real-time AI camera-follow activity events,
 * multi-angle captures, Moonmotor inspection reports, and human feedback notes.
 */
export function attachVsCodePreviewBridge(handlers: VsCodeBridgeHandlers): () => void {
  if (typeof window === 'undefined' || window.parent === window) {
    return () => {};
  }

  const sendCapture = (auto: boolean, label?: string) => {
    const dataUrl = handlers.onCapturePng();
    if (dataUrl && dataUrl.startsWith('data:image/png;base64,')) {
      window.parent.postMessage({ type: 'moonbloc:capturedPng', dataUrl, auto, label }, '*');
    }
  };

  const listener = (event: MessageEvent) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

    if (msg.type === 'moonbloc:loadProject') {
      const candidate = msg.project as Partial<StudioProject> | undefined;
      if (
        candidate &&
        typeof candidate === 'object' &&
        typeof candidate.id === 'string' &&
        Array.isArray(candidate.scenes)
      ) {
        const activity = msg.activity as AiActivityEvent | undefined;
        handlers.onLoadProject(candidate as StudioProject, activity);
      }
      return;
    }

    if (msg.type === 'moonbloc:activity') {
      const activity = msg.activity as AiActivityEvent | undefined;
      if (activity && typeof activity.label === 'string' && handlers.onActivity) {
        handlers.onActivity(activity);
      }
      return;
    }

    if (msg.type === 'moonbloc:focusPart') {
      if (typeof msg.charId === 'string' && handlers.onFocusPart) {
        const part = (msg.part as CameraFocusPart) || 'face';
        const angle = msg.angle as 'front' | 'three_quarter' | 'side_left' | 'side_right' | 'back' | undefined;
        handlers.onFocusPart(msg.charId, part, angle);
      }
      return;
    }

    if (msg.type === 'moonbloc:setFollowAi') {
      if (handlers.onSetFollowAi) {
        handlers.onSetFollowAi(Boolean(msg.enabled));
      }
      return;
    }

    if (msg.type === 'moonbloc:setViewerMode') {
      if (handlers.onSetViewerMode) {
        handlers.onSetViewerMode(Boolean(msg.enabled));
      }
      return;
    }

    if (msg.type === 'moonbloc:requestCapture') {
      const auto = Boolean(msg.auto);
      const label = typeof msg.label === 'string' ? msg.label : undefined;
      if (typeof msg.time === 'number' && Number.isFinite(msg.time) && handlers.onSeek) {
        handlers.onSeek(Math.max(0, msg.time));
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => sendCapture(auto, label));
        });
      } else {
        sendCapture(auto, label);
      }
      return;
    }

    if (msg.type === 'moonbloc:requestMultiCapture') {
      if (!handlers.onCaptureAngles) {
        sendCapture(true, 'fallback');
        return;
      }
      const targetId = typeof msg.targetId === 'string' ? msg.targetId : undefined;
      const angles = Array.isArray(msg.angles)
        ? (msg.angles as Array<'front' | 'three_quarter' | 'side_left' | 'side_right' | 'closeup_face' | 'back'>)
        : undefined;
      const requestId = typeof msg.requestId === 'string' ? msg.requestId : undefined;
      if (typeof msg.time === 'number' && Number.isFinite(msg.time) && handlers.onSeek) {
        handlers.onSeek(Math.max(0, msg.time));
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            const captures = handlers.onCaptureAngles!(targetId, angles);
            window.parent.postMessage(
              { type: 'moonbloc:capturedAngles', requestId, targetId, captures },
              '*'
            );
          });
        });
      } else {
        const captures = handlers.onCaptureAngles(targetId, angles);
        window.parent.postMessage(
          { type: 'moonbloc:capturedAngles', requestId, targetId, captures },
          '*'
        );
      }
      return;
    }

    if (msg.type === 'moonbloc:requestInspect') {
      const requestId = typeof msg.requestId === 'string' ? msg.requestId : undefined;
      const charId = typeof msg.charId === 'string' ? msg.charId : '';
      const report = handlers.onInspectCharacter ? handlers.onInspectCharacter(charId) : null;
      window.parent.postMessage(
        { type: 'moonbloc:inspectReport', requestId, charId, report },
        '*'
      );
    }
  };

  window.addEventListener('message', listener);
  window.parent.postMessage({ type: 'moonbloc:viewerReady' }, '*');
  return () => window.removeEventListener('message', listener);
}
