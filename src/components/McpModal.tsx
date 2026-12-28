import { useMemo, useState } from 'react';
import { Check, Copy, Play, Terminal, X } from 'lucide-react';
import {
  LOCAL_MCP_TOOLS,
  buildMcpClientConfig,
  executeLocalMcpTool,
} from '../lib/mcpBridge';
import type { StudioProject } from '../types/studio';

interface McpModalProps {
  open: boolean;
  onClose: () => void;
  project: StudioProject;
  onApplyProject: (next: StudioProject) => void;
  onNotify: (msg: string) => void;
}

type McpTab = 'connect' | 'execute' | 'tools';

export function McpModal({
  open,
  onClose,
  project,
  onApplyProject,
  onNotify,
}: McpModalProps) {
  const [tab, setTab] = useState<McpTab>('connect');
  const [selectedTool, setSelectedTool] = useState<string>('add_camera_shot');
  const [argsText, setArgsText] = useState<string>(
    JSON.stringify({ type: 'medium', duration: 2.5, move: 'push_in' }, null, 2)
  );
  const [outputText, setOutputText] = useState<string>('');
  const [outputOk, setOutputOk] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);

  const backendUrl = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim() ?? '';
  const mcpConfigJson = useMemo(() => buildMcpClientConfig(backendUrl), [backendUrl]);

  if (!open) return null;

  const handleCopyConfig = async () => {
    try {
      await navigator.clipboard.writeText(mcpConfigJson);
      setCopied(true);
      onNotify('Configuration MCP copiée.');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Impossible de copier automatiquement.');
    }
  };

  const handleToolSelect = (toolName: string) => {
    setSelectedTool(toolName);
    const meta = LOCAL_MCP_TOOLS.find((t) => t.name === toolName);
    if (meta) {
      setArgsText(JSON.stringify(meta.exampleArgs, null, 2));
    }
    setOutputText('');
  };

  const handleRunLocalTool = () => {
    let parsedArgs: unknown;
    try {
      parsedArgs = JSON.parse(argsText || '{}');
    } catch {
      setOutputOk(false);
      setOutputText('JSON invalide : vérifiez la syntaxe des arguments.');
      return;
    }
    if (!parsedArgs || typeof parsedArgs !== 'object' || Array.isArray(parsedArgs)) {
      setOutputOk(false);
      setOutputText('Les arguments doivent être un objet JSON.');
      return;
    }
    const res = executeLocalMcpTool(
      project,
      selectedTool,
      parsedArgs as Record<string, unknown>
    );
    setOutputOk(res.ok);
    setOutputText(
      JSON.stringify(
        { ok: res.ok, message: res.message, ...(res.data !== undefined ? { data: res.data } : {}) },
        null,
        2
      )
    );
    if (res.ok && res.nextProject) {
      onApplyProject(res.nextProject);
      onNotify(res.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Connecteur MCP Moonbloc"
    >
      <div className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#121620] text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
              <Terminal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Serveur MCP Moonbloc</h2>
              <p className="text-[11px] text-white/50">
                Streamable HTTP · Protocole 2025-03-26 · {LOCAL_MCP_TOOLS.length} outils locaux
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-white/60 hover:bg-white/[0.06] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-white/10 px-5 pt-2.5">
          {(
            [
              { id: 'connect', label: 'Connexion client' },
              { id: 'execute', label: 'Exécuter un outil' },
              { id: 'tools', label: 'Outils disponibles' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-t-lg px-3 py-2 text-xs font-medium cursor-pointer border-b-2 transition-colors ${
                tab === item.id
                  ? 'border-sky-400 text-sky-200 bg-sky-500/10'
                  : 'border-transparent text-white/55 hover:text-white/85'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 studio-scroll space-y-4">
          {tab === 'connect' && (
            <>
              <p className="text-xs leading-relaxed text-white/75">
                Branchez n’importe quel client MCP compatible HTTP (agents IA, IDE ou scripts) sur
                l’endpoint <span className="font-mono text-sky-300">/mcp</span> de votre backend
                Moonbloc. L’accès vérifie votre jeton Bearer Supabase et reste isolé par compte.
              </p>
              <div className="rounded-xl border border-white/10 bg-black/40">
                <div className="flex items-center justify-between border-b border-white/8 px-3 py-2">
                  <span className="text-[11px] font-medium text-white/60">
                    Configuration MCP JSON
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyConfig()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[11px] text-white/85 hover:bg-white/[0.12] cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        Copié
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copier
                      </>
                    )}
                  </button>
                </div>
                <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-sky-100/90">
                  {mcpConfigJson}
                </pre>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-white/65 space-y-1">
                <div className="font-semibold text-white/85">Projet actif</div>
                <div>
                  ID : <span className="font-mono text-white/90">{project.id}</span> ·{' '}
                  {project.scenes.length} scène(s) · {project.characters.length} personnage(s) ·{' '}
                  {project.duration}s ({project.format})
                </div>
                <p className="text-white/50">
                  Remplacez <span className="font-mono">&lt;VOTRE_JETON_SUPABASE&gt;</span> dans
                  votre client MCP externe. Aucun jeton n’est stocké dans cette fenêtre.
                </p>
              </div>
            </>
          )}

          {tab === 'execute' && (
            <div className="space-y-3">
              <p className="text-xs text-white/65">
                Testez immédiatement un outil MCP directement sur le projet ouvert (fonctionne aussi
                en local hors ligne, avec annulation Ctrl+Z).
              </p>
              <div>
                <label className="mb-1 block text-[11px] text-white/60">Outil MCP</label>
                <select
                  value={selectedTool}
                  onChange={(e) => handleToolSelect(e.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-[#1A1E28] px-3 py-2 text-xs text-white"
                >
                  {LOCAL_MCP_TOOLS.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name} — {t.description}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-white/60">Arguments (JSON)</label>
                <textarea
                  value={argsText}
                  onChange={(e) => setArgsText(e.target.value)}
                  rows={6}
                  spellCheck={false}
                  className="w-full rounded-lg border border-white/12 bg-black/45 p-3 font-mono text-[11px] text-white focus:border-sky-400 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleRunLocalTool}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/35 py-2 text-xs font-semibold text-sky-100 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                Exécuter sur « {project.title} »
              </button>
              {outputText && (
                <pre
                  className={`max-h-44 overflow-auto rounded-lg border p-3 font-mono text-[11px] ${
                    outputOk
                      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                      : 'border-red-400/30 bg-red-500/10 text-red-100'
                  }`}
                >
                  {outputText}
                </pre>
              )}
            </div>
          )}

          {tab === 'tools' && (
            <div className="space-y-2">
              {LOCAL_MCP_TOOLS.map((tool) => (
                <div
                  key={tool.name}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-sky-300">
                      {tool.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        handleToolSelect(tool.name);
                        setTab('execute');
                      }}
                      className="text-[10px] text-white/60 hover:text-sky-200 cursor-pointer"
                    >
                      Tester
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-white/65">{tool.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
