import React, { useMemo } from 'react';

interface SessionTimePickerProps {
  value: string;
  onChange: (formattedRange: string) => void;
  compact?: boolean;
  className?: string;
}

const HOURS = Array.from({ length: 18 }, (_, i) => String(i + 5).padStart(2, '0')); // 05 .. 22
const MINUTES = ['00', '15', '30', '45'];

function snapMinute(min: number): string {
  const nearest = Math.round(min / 15) * 15;
  if (nearest >= 60) return '45';
  return String(Math.max(0, nearest)).padStart(2, '0');
}

function clampHour(h: number): string {
  const clamped = Math.max(5, Math.min(22, h));
  return String(clamped).padStart(2, '0');
}

export function parseSessionTimeToParts(value?: string): {
  startH: string;
  startM: string;
  endH: string;
  endM: string;
} {
  const raw = String(value || '').trim();
  const rangeMatch = raw.match(/(\d{1,2})\s*[:.]\s*(\d{2})\s*[-–—]\s*(\d{1,2})\s*[:.]\s*(\d{2})/);
  if (rangeMatch) {
    return {
      startH: clampHour(Number(rangeMatch[1])),
      startM: snapMinute(Number(rangeMatch[2])),
      endH: clampHour(Number(rangeMatch[3])),
      endM: snapMinute(Number(rangeMatch[4]))
    };
  }
  const singleMatch = raw.match(/(\d{1,2})\s*[:.]\s*(\d{2})/);
  if (singleMatch) {
    const sh = Number(singleMatch[1]);
    const sm = Number(singleMatch[2]);
    return {
      startH: clampHour(sh),
      startM: snapMinute(sm),
      endH: clampHour(sh + 1),
      endM: snapMinute(sm)
    };
  }
  return { startH: '08', startM: '30', endH: '10', endM: '00' };
}

function toTotalMinutes(h: string, m: string): number {
  return Number(h) * 60 + Number(m);
}

export const SessionTimePicker: React.FC<SessionTimePickerProps> = ({
  value,
  onChange,
  compact = false,
  className = ''
}) => {
  const parts = useMemo(() => parseSessionTimeToParts(value), [value]);

  const emit = (sh: string, sm: string, eh: string, em: string, changedStart: boolean) => {
    let nextEh = eh;
    let nextEm = em;
    const startTotal = toTotalMinutes(sh, sm);
    const endTotal = toTotalMinutes(eh, em);

    if (endTotal <= startTotal) {
      if (changedStart) {
        const bumped = Math.min(22 * 60 + 45, startTotal + 60);
        nextEh = clampHour(Math.floor(bumped / 60));
        nextEm = snapMinute(bumped % 60);
      } else {
        const bumped = Math.min(22 * 60 + 45, startTotal + 30);
        nextEh = clampHour(Math.floor(bumped / 60));
        nextEm = snapMinute(bumped % 60);
      }
    }

    onChange(`${sh}:${sm} - ${nextEh}:${nextEm}`);
  };

  const selectClass = compact
    ? 'h-9 px-1.5 rounded-lg bg-[#0B0D12] border border-white/[0.14] text-[#F4F1EB] font-mono text-xs font-semibold focus:border-[#D9B878] outline-none cursor-pointer text-center'
    : 'h-11 px-2 rounded-xl bg-[#0B0D12] border border-white/[0.14] text-[#F4F1EB] font-mono text-[13px] font-semibold focus:border-[#D9B878] outline-none cursor-pointer text-center';

  return (
    <div className={`flex flex-wrap items-center gap-1.5 sm:gap-2 ${className}`}>
      {/* Start Time */}
      <div className="inline-flex items-center gap-1">
        <select
          aria-label="Jam mulai"
          value={parts.startH}
          onChange={e => emit(e.target.value, parts.startM, parts.endH, parts.endM, true)}
          className={selectClass}
        >
          {HOURS.map(h => (
            <option key={`sh-${h}`} value={h}>
              {h}
            </option>
          ))}
        </select>
        <span className="text-[#D9B878] font-bold font-mono text-sm select-none">:</span>
        <select
          aria-label="Menit mulai"
          value={parts.startM}
          onChange={e => emit(parts.startH, e.target.value, parts.endH, parts.endM, true)}
          className={selectClass}
        >
          {MINUTES.map(m => (
            <option key={`sm-${m}`} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <span className="text-[#9CA1AD] font-semibold text-xs px-0.5 select-none">s/d</span>

      {/* End Time */}
      <div className="inline-flex items-center gap-1">
        <select
          aria-label="Jam selesai"
          value={parts.endH}
          onChange={e => emit(parts.startH, parts.startM, e.target.value, parts.endM, false)}
          className={selectClass}
        >
          {HOURS.map(h => (
            <option key={`eh-${h}`} value={h}>
              {h}
            </option>
          ))}
        </select>
        <span className="text-[#D9B878] font-bold font-mono text-sm select-none">:</span>
        <select
          aria-label="Menit selesai"
          value={parts.endM}
          onChange={e => emit(parts.startH, parts.startM, parts.endH, e.target.value, false)}
          className={selectClass}
        >
          {MINUTES.map(m => (
            <option key={`em-${m}`} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
