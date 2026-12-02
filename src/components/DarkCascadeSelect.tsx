'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface DarkCascadeOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface DarkCascadeSelectProps {
  label: string;
  value: string;
  placeholder: string;
  options: DarkCascadeOption[];
  disabled?: boolean;
  emptyOptionLabel?: string;
  searchable?: boolean;
  onChange: (value: string) => void;
}

export default function DarkCascadeSelect({
  label,
  value,
  placeholder,
  options,
  disabled = false,
  emptyOptionLabel,
  searchable = true,
  onChange,
}: DarkCascadeSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('keydown', onKeyDown);
    const t = setTimeout(() => searchInputRef.current?.focus(), 20);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('keydown', onKeyDown);
      clearTimeout(t);
    };
  }, [open]);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q))
    );
  }, [options, query]);

  const showSearch = searchable && options.length > 6;

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-[10px] font-bold uppercase text-zinc-400 mb-1">
        {label}
      </label>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full h-9 px-3 rounded-xl border text-xs flex items-center justify-between gap-2 transition text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          open
            ? 'bg-white/[0.1] border-[#EF629F] text-white shadow-[0_0_0_2px_rgba(239,98,159,0.18)]'
            : 'bg-white/[0.06] border-white/10 hover:border-white/20 text-white'
        }`}
      >
        <span className={`truncate ${selectedOption ? 'text-white font-semibold' : 'text-zinc-400'}`}>
          {selectedOption ? (
            <>
              {selectedOption.label}
              {selectedOption.sublabel ? (
                <span className="text-zinc-400 font-normal ml-1">({selectedOption.sublabel})</span>
              ) : null}
            </>
          ) : (
            placeholder
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#EF629F]' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 rounded-2xl bg-[#161622] border border-white/15 shadow-2xl overflow-hidden backdrop-blur-xl">
          {showSearch && (
            <div className="p-2 border-b border-white/10 bg-white/[0.02]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Type to search..."
                  className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-white/[0.06] border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#EECDA3]"
                />
              </div>
            </div>
          )}

          <div className="max-h-52 overflow-y-auto py-1 divide-y divide-white/[0.03]">
            {emptyOptionLabel && !query.trim() && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition cursor-pointer ${
                  value === ''
                    ? 'bg-[#EF629F]/15 text-[#EECDA3] font-semibold'
                    : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
                }`}
              >
                <span className="truncate">{emptyOptionLabel}</span>
                {value === '' && <Check className="w-3.5 h-3.5 text-[#EF629F] shrink-0" />}
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-[11px] text-zinc-500">
                No matches found
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#EF629F]/15 text-white font-bold'
                        : 'text-zinc-200 hover:bg-white/[0.07]'
                    }`}
                  >
                    <span className="truncate">
                      {opt.label}
                      {opt.sublabel ? (
                        <span className="text-zinc-400 font-normal ml-1.5 text-[11px]">
                          {opt.sublabel}
                        </span>
                      ) : null}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#EECDA3] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
