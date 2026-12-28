import type { StudioProject } from '../types/studio';

interface VsCodeBridgeHandlers {
  onLoadProject: (project: StudioProject) => void;
  onCapturePng: () => string | undefined;
}

/**
 * Lightweight postMessage bridge when Moonbloc is embedded inside a VS Code Webview iframe.
 * Does nothing in regular standalone browser sessions.
 */
export function attachVsCodePreviewBridge(handlers: VsCodeBridgeHandlers): () => void {
  if (typeof window === 'undefined' || window.parent === window) {
    return () => {};
  }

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
        handlers.onLoadProject(candidate as StudioProject);
      }
      return;
    }

    if (msg.type === 'moonbloc:requestCapture') {
      const dataUrl = handlers.onCapturePng();
      if (dataUrl && dataUrl.startsWith('data:image/png;base64,')) {
        window.parent.postMessage({ type: 'moonbloc:capturedPng', dataUrl }, '*');
      }
    }
  };

  window.addEventListener('message', listener);
  return () => window.removeEventListener('message', listener);
}
