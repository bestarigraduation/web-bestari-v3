import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  ChevronDown,
  Calendar,
  Menu,
  ArrowRight,
  LogOut
} from 'lucide-react';
import { SystemNotification } from '../../types';
import { formatDateIndo } from '../../utils/formatters';
import { GoogleDriveButton } from '../common/GoogleDriveButton';
import { PWAInstallButton } from '../common/PWAInstallButton';

interface HeaderProps {
  currentTab: string;
  selectedYear: number;
  availableYears?: number[];
  onSelectYear: (year: number) => void;
  notifications: SystemNotification[];
  onNotificationClick: (notification: SystemNotification) => void;
  onMarkAllNotificationsRead: () => void;
  onToggleMobileSidebar: () => void;
  onAdminLogout?: () => void;
  syncStatus?: 'idle' | 'saving' | 'saved' | 'error' | 'local_only';
  syncError?: string;
  lastSyncedAt?: number | null;
  onRetrySync?: () => void;
  isDriveConnected?: boolean;
  driveUserEmail?: string | null;
  isConnectingDrive?: boolean;
  onDriveSignIn?: () => void;
  onDriveSignOut?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  selectedYear,
  availableYears,
  onSelectYear,
  notifications,
  onNotificationClick,
  onMarkAllNotificationsRead,
  onToggleMobileSidebar,
  onAdminLogout,
  syncStatus = 'idle',
  syncError,
  lastSyncedAt,
  onRetrySync,
  isDriveConnected = false,
  driveUserEmail,
  isConnectingDrive = false,
  onDriveSignIn,
  onDriveSignOut
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showYearMenu, setShowYearMenu] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const yearRef = useRef<HTMLDivElement>(null);

  // Tutup dropdown saat klik/tap di luar area, atau tekan Escape
  useEffect(() => {
    if (!showNotifications && !showYearMenu) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(t)) setShowNotifications(false);
      if (yearRef.current && !yearRef.current.contains(t)) setShowYearMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setShowNotifications(false); setShowYearMenu(false); }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [showNotifications, showYearMenu]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const tabTitles: Record<string, { title: string; subtitle: string }> = {
    dashboard: { title: 'Command Center', subtitle: 'Operasional Harian & Pemantauan Produksi' },
    database: { title: 'Main Database', subtitle: 'Pusat Data Booking & Manajemen Klien' },
    requests: { title: 'Booking Requests', subtitle: 'Antrean Pengajuan Masuk & Verifikasi DP' },
    schedule: { title: 'Jadwal Sesi & FG', subtitle: 'Matriks Jadwal Harian & Deteksi Bentrok Fotografer' },
    finance: { title: 'Keuangan & Transaksi', subtitle: 'Pemasukan Kas, Pelunasan, & Add-on' },
    analytics: { title: 'Analytics & AI Insights', subtitle: 'Metrik Performa Fotografer & Insight Cerdas' },
    settings: { title: 'Pengaturan Sistem', subtitle: 'Tarif Paket, Aturan Operasional, & Template' }
  };

  const activeHeader = tabTitles[currentTab] || { title: 'Command Center', subtitle: 'Operasional Harian' };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between px-4 lg:px-8 py-3.5 bg-[#090B10]/85 backdrop-blur-xl border-b border-[#252A36]">
      {/* Left: Mobile hamburger + Page Title */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleMobileSidebar}
          className="lg:hidden flex items-center justify-center w-10 h-10 text-[#F2F1ED] hover:text-[#E3C58B] active:scale-95 rounded-lg transition-all"
          aria-label="Toggle Navigation Menu"
        >
          <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <line x1="4" y1="6.5" x2="20" y2="6.5" />
            <line x1="4" y1="12" x2="15" y2="12" />
            <line x1="4" y1="17.5" x2="20" y2="17.5" />
          </svg>
        </button>

        <div className="flex flex-col">
          <h1 className="font-editorial text-lg lg:text-2xl font-semibold text-[#F6F1E6] tracking-tight leading-none">
            {activeHeader.title}
          </h1>
          <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C5A572]/80 hidden sm:block">
            {activeHeader.subtitle}
          </span>
        </div>
      </div>

      {/* Right: Install App, Drive Connect, Year Selector, Notification, Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        {syncStatus !== 'idle' && (
          <div
            role="status"
            aria-live="polite"
            title={
              syncStatus === 'error'
                ? syncError || 'Gagal menyimpan ke Supabase'
                : syncStatus === 'local_only'
                ? 'Login dengan Google agar perubahan tersimpan ke Supabase'
                : lastSyncedAt
                ? `Terakhir tersimpan ${new Date(lastSyncedAt).toLocaleTimeString('id-ID')}`
                : undefined
            }
            className={`flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border text-[11px] font-semibold ${
              syncStatus === 'saved'
                ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/60'
                : syncStatus === 'saving'
                ? 'bg-[#171A20] text-[#D8C49D] border-[#C5A572]/40'
                : 'bg-red-950/60 text-red-200 border-red-800/70'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                syncStatus === 'saved'
                  ? 'bg-emerald-400'
                  : syncStatus === 'saving'
                  ? 'bg-[#C5A572] animate-pulse'
                  : 'bg-red-400'
              }`}
            />
            <span className="hidden sm:inline">
              {syncStatus === 'saved' && 'Tersimpan ke Supabase'}
              {syncStatus === 'saving' && 'Menyimpan...'}
              {syncStatus === 'error' && 'Gagal menyimpan, mencoba lagi'}
              {syncStatus === 'local_only' && 'Belum tersimpan: login Google'}
            </span>
            {syncStatus === 'error' && onRetrySync && (
              <button
                type="button"
                onClick={onRetrySync}
                className="underline underline-offset-2 hover:text-white cursor-pointer"
              >
                Coba lagi
              </button>
            )}
          </div>
        )}
        <PWAInstallButton compact />

        {onDriveSignIn && onDriveSignOut && (
          <div className="hidden sm:block">
            <GoogleDriveButton
              isConnected={isDriveConnected}
              userEmail={driveUserEmail}
              isConnecting={isConnectingDrive}
              onSignIn={onDriveSignIn}
              onSignOut={onDriveSignOut}
              compact
            />
          </div>
        )}

        {/* Year Selector */}
        <div className="relative" ref={yearRef}>
          <button
            onClick={() => setShowYearMenu(!showYearMenu)}
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-[#F2F1ED] bg-[#171A20] hover:bg-[#1D2027] border border-[#292D35] rounded-lg transition-colors tabular-nums"
          >
            <Calendar className="w-3.5 h-3.5 text-[#C5A572]" />
            <span>Tahun {selectedYear}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#9296A0]" />
          </button>

          {showYearMenu && (
            <div className="absolute right-0 mt-2 w-44 bg-[#171A20] border border-[#292D35] rounded-xl shadow-2xl py-1 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="px-3 py-1.5 text-[11px] font-medium text-[#666B76] uppercase tracking-wider">
                Pilih Periode Booking
              </div>
              {(availableYears && availableYears.length ? availableYears : [selectedYear]).map(year => (
                <button
                  key={year}
                  onClick={() => {
                    onSelectYear(year);
                    setShowYearMenu(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs text-left transition-colors ${
                    selectedYear === year
                      ? 'text-[#C5A572] bg-[#1D2027] font-semibold'
                      : 'text-[#9296A0] hover:text-[#F2F1ED] hover:bg-[#1D2027]/50'
                  }`}
                >
                  <span>Tahun {year}</span>
                  {selectedYear === year && <span className="text-[10px] text-[#C5A572] font-mono">Aktif</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className={`relative flex items-center justify-center w-10 h-10 rounded-full border transition-colors ${
              unreadCount > 0
                ? 'text-[#E3C58B] bg-[#C5A572]/10 border-[#C5A572]/50 hover:bg-[#C5A572]/20'
                : 'text-[#C9CCD3] bg-[#171A20] border-[#3A3F4A] hover:text-[#F2F1ED] hover:bg-[#1D2027]'
            }`}
            aria-label="Notifikasi Operasional"
          >
            <svg viewBox="0 0 24 24" className={`w-[22px] h-[22px] ${unreadCount > 0 ? 'bell-ring' : ''}`} fill="currentColor" aria-hidden="true">
              <path d="M12 2.5a1.4 1.4 0 0 1 1.4 1.4v.62A6.6 6.6 0 0 1 18.6 11v3.2c0 .5.2 1 .56 1.36l.9.9c.7.7.2 1.9-.8 1.9H4.74c-1 0-1.5-1.2-.8-1.9l.9-.9c.36-.36.56-.86.56-1.36V11a6.6 6.6 0 0 1 5.2-6.48V3.9A1.4 1.4 0 0 1 12 2.5Z" />
              <path d="M9.6 19.6h4.8a2.4 2.4 0 0 1-4.8 0Z" />
            </svg>
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[19px] h-[19px] px-1 text-[10px] font-extrabold text-[#0B0C0F] bg-[#E3C58B] ring-2 ring-[#090B10] rounded-full tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#171A20] border border-[#292D35] rounded-xl shadow-2xl py-2 z-50">
              <div className="flex items-center justify-between px-4 py-2 border-b border-[#292D35]">
                <span className="text-xs font-bold text-[#F2F1ED] tracking-wide">
                  Notifikasi Operasional ({unreadCount})
                </span>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className="text-[11px] font-semibold text-[#C5A572] hover:underline"
                  >
                    Tandai Semua Dibaca
                  </button>
                ) : (
                  <span className="text-[11px] text-[#666B76]">Semua dibaca</span>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-[#292D35]/50">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#666B76]">
                    Belum ada notifikasi saat ini.
                  </div>
                ) : (
                  notifications.map(n => {
                    const actionLabel =
                      n.type === 'booking_request' || n.type === 'pending_dp'
                        ? 'Buka Antrean Booking Requests'
                        : n.type === 'payment_pending'
                        ? 'Buka Verifikasi Pembayaran'
                        : 'Buka Detail Klien';

                    return (
                      <button
                        type="button"
                        key={n.id}
                        data-no-scale
                        onClick={() => {
                          setShowNotifications(false);
                          onNotificationClick(n);
                        }}
                        className={`w-full text-left p-3.5 text-xs transition-colors hover:bg-[#1D2027] block cursor-pointer group ${
                          !n.read ? 'bg-[#C5A572]/5' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[#F2F1ED] flex items-center gap-1.5">
                            {!n.read && (
                              <span className="w-2 h-2 rounded-full bg-[#C5A572] shrink-0" />
                            )}
                            <span>{n.title}</span>
                          </span>
                          <span className="text-[10px] text-[#666B76] shrink-0 font-mono">
                            {formatDateIndo(n.timestamp)}
                          </span>
                        </div>
                        <p className="mt-1 text-[#9296A0] leading-relaxed">{n.message}</p>
                        <div className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-[#C5A572] group-hover:underline">
                          <span>{actionLabel}</span>
                          <ArrowRight className="w-3 h-3" />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Single Admin Profile & Lock Button */}
        <div className="flex items-center gap-2.5 pl-2 border-l border-[#292D35]">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#C5A572] to-[#8F7242] flex items-center justify-center text-xs font-bold text-[#0B0C0F] shadow-sm">
            BG
          </div>
          <div className="hidden md:flex items-center text-left">
            <span className="text-xs font-semibold text-[#F2F1ED] leading-none">
              Bestari Admin
            </span>
          </div>
          {onAdminLogout && (
            <button
              type="button"
              onClick={onAdminLogout}
              className="p-2 text-[#9296A0] hover:text-rose-400 hover:bg-[#171A20] border border-[#292D35] rounded-lg transition-colors"
              title="Kunci & Keluar Admin"
              aria-label="Kunci & Keluar Admin"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
