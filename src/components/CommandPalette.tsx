import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  commands: PaletteCommand[];
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose, commands }) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const filtered = useMemo(
    () =>
      commands.filter(
        (c) =>
          c.label.toLowerCase().includes(query.toLowerCase()) ||
          c.group.toLowerCase().includes(query.toLowerCase())
      ),
    [commands, query]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/65 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg bg-[#141a26] border border-[#2d3a52] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-3.5 h-11 border-b border-[#222a3a]">
          <Search className="w-4 h-4 text-[#7c8aa0]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[activeIndex]) {
                filtered[activeIndex].run();
                onClose();
              }
            }}
            placeholder="Run command, spawn object, switch workspace..."
            className="flex-1 bg-transparent text-[13px] text-[#e6edf3] placeholder:text-[#5b687d] outline-none"
          />
          <span className="text-[10px] font-mono text-[#64748b]">ESC</span>
        </div>

        <div className="max-h-72 overflow-y-auto py-1">
          {filtered.map((cmd, idx) => (
            <button
              key={cmd.id}
              onClick={() => {
                cmd.run();
                onClose();
              }}
              onMouseEnter={() => setActiveIndex(idx)}
              className={`w-full flex items-center justify-between px-3.5 py-2 text-left text-[12.5px] cursor-pointer ${
                idx === activeIndex
                  ? 'bg-emerald-500/18 text-emerald-100'
                  : 'text-[#cbd5e1] hover:bg-[#1c2434]'
              }`}
            >
              <span className="flex items-center gap-2">
                <span className="text-[10px] text-[#7c8aa0] w-20 shrink-0">{cmd.group}</span>
                <span>{cmd.label}</span>
              </span>
              {cmd.shortcut && (
                <span className="text-[10px] font-mono text-[#7c8aa0]">{cmd.shortcut}</span>
              )}
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="text-[12px] text-[#64748b] text-center py-6">No matching commands</p>
          )}
        </div>
      </div>
    </div>
  );
};
