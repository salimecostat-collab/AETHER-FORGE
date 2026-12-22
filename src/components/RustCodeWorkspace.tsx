import React, { useEffect, useState } from 'react';
import { Copy, Download, FileCode, FolderTree, Save } from 'lucide-react';
import { CRATE_STATUS_MATRIX } from '../engine/presets';

interface WorkspaceFile {
  path: string;
  size: number;
  ext: string;
}

interface RustCodeWorkspaceProps {
  onLog: (level: 'info' | 'success' | 'error', source: string, msg: string) => void;
  refreshToken: number;
}

export const RustCodeWorkspace: React.FC<RustCodeWorkspaceProps> = ({ onLog, refreshToken }) => {
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<'editor' | 'status'>('editor');

  useEffect(() => {
    fetch('/api/workspace/files')
      .then((r) => r.json())
      .then((data) => {
        const list = (data.files ?? []) as WorkspaceFile[];
        setFiles(list);
        if (!activePath && list.length > 0) {
          const preferred = list.find((f) => f.path === 'editor/src/main.rs') ?? list[0];
          openFile(preferred.path);
        }
      })
      .catch((e) => onLog('error', 'Workspace', String(e)));
  }, [refreshToken]);

  const openFile = async (filePath: string) => {
    try {
      const res = await fetch(`/api/workspace/file?path=${encodeURIComponent(filePath)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setActivePath(filePath);
      setContent(data.content);
      setDirty(false);
      setView('editor');
    } catch (err) {
      onLog('error', 'Workspace', err instanceof Error ? err.message : 'Failed to open file.');
    }
  };

  const saveFile = async () => {
    if (!activePath) return;
    try {
      const res = await fetch('/api/workspace/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: activePath, content }),
      });
      if (!res.ok) throw new Error('Save failed');
      setDirty(false);
      onLog('success', 'Workspace', `Saved aether-forge/${activePath}`);
    } catch (err) {
      onLog('error', 'Workspace', err instanceof Error ? err.message : 'Save error');
    }
  };

  const downloadFile = () => {
    if (!activePath) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activePath.split('/').pop() || 'code.rs';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-1 min-h-0 w-full bg-[#0b0e14] overflow-hidden">
      {/* File Tree */}
      <aside className="w-72 shrink-0 flex flex-col bg-[#111620] border-r border-[#222a3a] min-h-0">
        <div className="flex items-center justify-between px-3 h-10 border-b border-[#222a3a]">
          <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[#e6edf3]">
            <FolderTree className="w-3.5 h-3.5 text-amber-400" />
            aether-forge/
          </span>
          <button
            onClick={() => setView((v) => (v === 'editor' ? 'status' : 'editor'))}
            className="text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer"
          >
            {view === 'editor' ? 'Crate Matrix' : 'Back to Code'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5 font-mono text-[11px]">
          {files.map((f) => (
            <button
              key={f.path}
              onClick={() => openFile(f.path)}
              className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-left cursor-pointer ${
                activePath === f.path && view === 'editor'
                  ? 'bg-[#1e293b] text-emerald-300'
                  : 'text-[#b8c4d4] hover:bg-[#182030]'
              }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <FileCode className="w-3.5 h-3.5 shrink-0 text-[#7c8aa0]" />
                <span className="truncate">{f.path}</span>
              </span>
              <span className="text-[10px] text-[#5c6a80] tabular-nums shrink-0">{f.size}B</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Editor or Crate Status Matrix */}
      {view === 'editor' ? (
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="flex items-center justify-between px-3 h-10 bg-[#121722] border-b border-[#222a3a] shrink-0">
            <span className="font-mono text-[12px] text-[#e2e8f0] truncate">
              {activePath ? `aether-forge/${activePath}` : 'No file open'}
              {dirty && <span className="text-amber-400 ml-2">Modified</span>}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(content);
                  onLog('info', 'Workspace', 'Copied file contents to clipboard');
                }}
                className="flex items-center gap-1 px-2.5 h-7 text-[11px] bg-[#181f2c] hover:bg-[#232d40] text-[#cbd5e1] border border-[#283244] rounded cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Copy
              </button>
              <button
                onClick={downloadFile}
                className="flex items-center gap-1 px-2.5 h-7 text-[11px] bg-[#181f2c] hover:bg-[#232d40] text-[#cbd5e1] border border-[#283244] rounded cursor-pointer"
              >
                <Download className="w-3 h-3" />
                Download
              </button>
              <button
                onClick={saveFile}
                disabled={!dirty}
                className="flex items-center gap-1 px-3 h-7 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded cursor-pointer"
              >
                <Save className="w-3 h-3" />
                Save
              </button>
            </div>
          </div>

          <textarea
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              setDirty(true);
            }}
            spellCheck={false}
            className="flex-1 w-full p-4 bg-[#0a0d13] text-[#d6deea] font-mono text-[12.5px] leading-6 outline-none resize-none"
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-6">
          <h2 className="text-[18px] font-semibold text-[#e6edf3]">Cargo Workspace Implementation Status</h2>
          <p className="text-[13px] text-[#8b949e] mt-1 max-w-2xl">
            Run <code className="text-emerald-300">cargo test --workspace</code> and{' '}
            <code className="text-emerald-300">cargo run -p aether_forge_editor</code> inside <code>aether-forge/</code> to execute the native Rust prototype.
          </p>

          <div className="mt-5 overflow-x-auto border border-[#222a3a] rounded-lg">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#121722] text-[#9aa5b6] border-b border-[#222a3a]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Crate</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium">Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2230]">
                {CRATE_STATUS_MATRIX.map((row) => (
                  <tr key={row.crate} className="hover:bg-[#141a26]">
                    <td className="py-2.5 px-4 font-mono text-[12px] text-[#e6edf3]">{row.crate}</td>
                    <td
                      className={`py-2.5 px-4 text-[12px] font-medium ${
                        row.status === 'Implemented'
                          ? 'text-emerald-400'
                          : row.status === 'Prototype'
                            ? 'text-amber-300'
                            : 'text-[#7c8aa0]'
                      }`}
                    >
                      {row.status}
                    </td>
                    <td className="py-2.5 px-4 text-[#b8c4d4]">{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
