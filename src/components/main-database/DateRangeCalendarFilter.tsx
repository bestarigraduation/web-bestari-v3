import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatDateIndo } from '../../utils/formatters';

interface DateRangeCalendarFilterProps {
  selectedYear: number;
  startDate: string | null;
  endDate: string | null;
  sessionDateCounts: Record<string, number>;
  onChangeRange: (start: string | null, end: string | null) => void;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];
const DAY_HEADERS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function toIso(y: number, mZero: number, d: number): string {
  return `${y}-${String(mZero + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export const DateRangeCalendarFilter: React.FC<DateRangeCalendarFilterProps> = ({
  selectedYear,
  startDate,
  endDate,
  sessionDateCounts,
  onChangeRange
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Default calendar view month: startDate's month, or current month if in selectedYear, or first month with sessions
  const [viewYear, setViewYear] = useState<number>(selectedYear);
  const [viewMonth, setViewMonth] = useState<number>(() => {
    const now = new Date();
    return now.getFullYear() === selectedYear ? now.getMonth() : 0;
  });

  useEffect(() => {
    setViewYear(selectedYear);
    if (startDate && /^(\d{4})-(\d{2})/.test(startDate)) {
      const m = Number(startDate.slice(5, 7)) - 1;
      if (m >= 0 && m <= 11) setViewMonth(m);
      return;
    }
    const now = new Date();
    if (now.getFullYear() === selectedYear) {
      setViewMonth(now.getMonth());
    } else {
      const firstDate = Object.keys(sessionDateCounts)
        .filter(k => k.startsWith(`${selectedYear}-`))
        .sort()[0];
      if (firstDate) {
        const m = Number(firstDate.slice(5, 7)) - 1;
        if (m >= 0 && m <= 11) setViewMonth(m);
      } else {
        setViewMonth(0);
      }
    }
  }, [selectedYear]);

  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ iso: string; day: number; count: number } | null> = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIso(viewYear, viewMonth, d);
      cells.push({ iso, day: d, count: sessionDateCounts[iso] || 0 });
    }
    return cells;
  }, [viewYear, viewMonth, sessionDateCounts]);

  const handleDayClick = (iso: string) => {
    // 1st click or resetting an existing multi-day range -> select single date
    if (!startDate || (startDate && endDate && startDate !== endDate)) {
      onChangeRange(iso, iso);
      return;
    }
    // 2nd click on same date -> keep single day
    if (iso === startDate) {
      onChangeRange(iso, iso);
      return;
    }
    // 2nd click on different date -> create ordered range
    if (iso < startDate) {
      onChangeRange(iso, startDate);
    } else {
      onChangeRange(startDate, iso);
    }
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const isActive = Boolean(startDate);
  const labelText = useMemo(() => {
    if (!startDate) return 'Pilih Tanggal Sesi';
    if (!endDate || startDate === endDate) return formatDateIndo(startDate);
    return `${formatDateIndo(startDate)} - ${formatDateIndo(endDate)}`;
  }, [startDate, endDate]);

  const todayIso = useMemo(() => {
    const now = new Date();
    return toIso(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  return (
    <div className="relative inline-flex items-center gap-1.5" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
          isActive
            ? 'bg-[#D9B878]/20 border-[#D9B878]/60 text-[#EBCF98]'
            : 'bg-[#111318] border-[#292D35] text-[#D0D4DD] hover:border-[#C5A572]/50'
        }`}
      >
        <Calendar className="w-3.5 h-3.5 text-[#D9B878] shrink-0" aria-hidden="true" />
        <span>{labelText}</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onChangeRange(null, null);
          setIsOpen(false);
        }}
        className={`inline-flex items-center gap-1 min-h-[40px] sm:min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
          !isActive
            ? 'bg-[#C5A572] border-[#C5A572] text-[#0B0C0F]'
            : 'bg-[#111318] border-[#292D35] text-[#9296A0] hover:text-[#F2F1ED] hover:border-[#C5A572]/50'
        }`}
        title={`Tampilkan semua klien tahun ${selectedYear}`}
      >
        <span>Semua</span>
      </button>

      {isOpen && (
        <div className="fixed inset-x-3 top-24 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[320px] z-[80] rounded-2xl bg-[#121622]/98 backdrop-blur-2xl border border-white/[0.16] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.92)] p-3.5 space-y-3">
          {/* Header Month Nav */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Bulan sebelumnya"
              className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.1] flex items-center justify-center text-[#E8E5DE] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="text-xs font-bold text-[#F6F1E6] tracking-wide">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Bulan berikutnya"
              className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.1] flex items-center justify-center text-[#E8E5DE] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <p className="text-[10.5px] text-[#9CA1AD] text-center">
            Klik 1 tanggal, atau klik tanggal awal &amp; akhir untuk rentang.
          </p>

          {/* Day Headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {DAY_HEADERS.map(d => (
              <div key={d} className="text-[10px] font-semibold text-[#8E95A6] py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }
              const isStart = startDate === cell.iso;
              const isEnd = endDate === cell.iso;
              const inRange =
                Boolean(startDate && endDate) &&
                cell.iso >= startDate! &&
                cell.iso <= endDate!;
              const isToday = cell.iso === todayIso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleDayClick(cell.iso)}
                  title={cell.count > 0 ? `${cell.count} klien sesi foto` : 'Tidak ada sesi foto'}
                  className={`relative h-9 rounded-lg flex flex-col items-center justify-center text-xs font-mono transition-all cursor-pointer ${
                    isStart || isEnd
                      ? 'bg-gradient-to-br from-[#E2C488] to-[#C8A565] text-[#0B0D12] font-bold shadow-sm'
                      : inRange
                      ? 'bg-[#D9B878]/22 text-[#F6F1E6] border border-[#D9B878]/40'
                      : isToday
                      ? 'bg-white/[0.08] text-[#F6F1E6] border border-[#D9B878]/45 hover:bg-white/[0.14]'
                      : 'text-[#D0D4DD] hover:bg-white/[0.08]'
                  }`}
                >
                  <span className="leading-none">{cell.day}</span>
                  {cell.count > 0 && (
                    <span
                      className={`mt-0.5 w-1.5 h-1.5 rounded-full ${
                        isStart || isEnd ? 'bg-[#0B0D12]' : 'bg-[#E2C185]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Footer Quick Actions */}
          <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onChangeRange(null, null);
                  setIsOpen(false);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-[#E8E5DE] cursor-pointer"
              >
                Semua ({selectedYear})
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeRange(todayIso, todayIso);
                  const now = new Date();
                  setViewYear(now.getFullYear());
                  setViewMonth(now.getMonth());
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#D9B878]/15 hover:bg-[#D9B878]/25 border border-[#D9B878]/35 text-[11px] font-semibold text-[#EBCF98] cursor-pointer"
              >
                Hari Ini
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#C5A572] text-[#0B0C0F] text-[11px] font-bold cursor-pointer"
            >
              <span>Selesai</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
