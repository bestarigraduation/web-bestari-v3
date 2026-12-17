import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronDown,
  Check,
  ArrowRight,
  LogOut,
  Camera,
  ExternalLink,
  Menu,
  X,
  Home,
  Inbox,
  CreditCard,
  Search,
  MoreHorizontal
} from 'lucide-react';
import { SystemNotification } from '../../types';
import { formatDateIndo } from '../../utils/formatters';
import { GoogleDriveButton } from '../common/GoogleDriveButton';
import { PWAInstallButton } from '../common/PWAInstallButton';

const BestariCrestLogo: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    className="w-[18px] h-[18px]"
    fill="none"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="8.2" stroke="#E2C185" strokeWidth="1.45" strokeOpacity="0.88" />
    <circle cx="12" cy="12" r="5.3" stroke="#EBCF98" strokeWidth="0.95" strokeOpacity="0.45" strokeDasharray="2 1.8" />
    <path
      d="M12 6.6L13.25 10.75L17.4 12L13.25 13.25L12 17.4L10.75 13.25L6.6 12L10.75 10.75L12 6.6Z"
      fill="#EBCF98"
    />
  </svg>
);

interface HeaderProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  pendingRequestsCount: number;
  totalClientsCount: number;
  scheduleAlertsCount?: number;
  onOpenClientPortal: () => void;
  onOpenFgPortal?: () => void;
  selectedYear: number;
  availableYears?: number[];
  onSelectYear: (year: number) => void;
  notifications: SystemNotification[];
  onNotificationClick: (notification: SystemNotification) => void;
  onMarkAllNotificationsRead: () => void;
  onDeleteNotification?: (notifId: string) => void;
  onClearAllNotifications?: () => void;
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
  onSelectTab,
  pendingRequestsCount,
  totalClientsCount,
  scheduleAlertsCount = 0,
  onOpenClientPortal,
  onOpenFgPortal,
  selectedYear,
  availableYears,
  onSelectYear,
  notifications,
  onNotificationClick,
  onMarkAllNotificationsRead,
  onDeleteNotification,
  onClearAllNotifications,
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
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showDesktopDriveMenu, setShowDesktopDriveMenu] = useState(false);
  const [showMobileDrawer, setShowMobileDrawer] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const yearRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const desktopDriveRef = useRef<HTMLDivElement>(null);
  const mobileTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Tutup dropdown saat klik/tap di luar area, atau tekan Escape
  useEffect(() => {
    if (!showNotifications && !showYearMenu && !showAccountMenu && !showDesktopDriveMenu && !showMobileDrawer) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(t)) setShowNotifications(false);
      if (yearRef.current && !yearRef.current.contains(t)) setShowYearMenu(false);
      if (accountRef.current && !accountRef.current.contains(t)) setShowAccountMenu(false);
      if (desktopDriveRef.current && !desktopDriveRef.current.contains(t)) setShowDesktopDriveMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowNotifications(false);
        setShowYearMenu(false);
        setShowAccountMenu(false);
        setShowDesktopDriveMenu(false);
        setShowMobileDrawer(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [showNotifications, showYearMenu, showAccountMenu, showDesktopDriveMenu, showMobileDrawer]);

  // Geser tab aktif ke tengah strip navigasi HP saat berpindah tab
  useEffect(() => {
    const activeBtn = mobileTabRefs.current[currentTab];
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [currentTab]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const navItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      shortLabel: 'Dashboard',
      badge: null as number | null,
      badgeTone: 'neutral' as const
    },
    {
      id: 'database',
      label: 'Main Database',
      shortLabel: 'Database',
      badge: totalClientsCount > 0 ? totalClientsCount : null,
      badgeTone: 'neutral' as const
    },
    {
      id: 'requests',
      label: 'Booking Requests',
      shortLabel: 'Requests',
      badge: pendingRequestsCount > 0 ? pendingRequestsCount : null,
      badgeTone: 'gold' as const
    },
    {
      id: 'schedule',
      label: 'Jadwal FG',
      shortLabel: 'Jadwal FG',
      badge: scheduleAlertsCount > 0 ? scheduleAlertsCount : null,
      badgeTone: 'rose' as const
    },
    {
      id: 'finance',
      label: 'Finance',
      shortLabel: 'Finance',
      badge: null as number | null,
      badgeTone: 'neutral' as const
    },
    {
      id: 'analytics',
      label: 'Analytics & AI',
      shortLabel: 'Analytics',
      badge: null as number | null,
      badgeTone: 'neutral' as const
    },
    {
      id: 'settings',
      label: 'Settings',
      shortLabel: 'Settings',
      badge: null as number | null,
      badgeTone: 'neutral' as const
    }
  ];

  const syncLabel =
    syncStatus === 'saved'
      ? 'Tersimpan'
      : syncStatus === 'saving'
      ? 'Menyimpan...'
      : syncStatus === 'error'
      ? 'Gagal simpan'
      : syncStatus === 'local_only'
      ? 'Mode Lokal'
      : 'Tersimpan';

  const syncDotClass =
    syncStatus === 'error'
      ? 'bg-rose-400 shadow-[0_0_8px_rgba(244,100,123,0.65)]'
      : syncStatus === 'saving'
      ? 'bg-[#D9B878] shadow-[0_0_8px_rgba(217,184,120,0.65)]'
      : 'bg-[#42C98A] shadow-[0_0_8px_rgba(66,201,138,0.65)]';

  const syncTooltip =
    syncStatus === 'error'
      ? syncError || 'Gagal menyimpan ke Supabase'
      : syncStatus === 'local_only'
      ? 'Login dengan Google agar perubahan tersimpan ke Supabase'
      : lastSyncedAt
      ? `Terakhir tersimpan ${new Date(lastSyncedAt).toLocaleTimeString('id-ID')}`
      : 'Status sinkronisasi aktif';

  const handleOpenFg = () => {
    if (onOpenFgPortal) {
      onOpenFgPortal();
    } else {
      onSelectTab('schedule');
    }
  };

  return (
    <>
      {/* ROW 1: Sticky Apple-Glass Top Utility Bar */}
      <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-[#0A0E17]/58 backdrop-blur-2xl border-b border-white/[0.12] shadow-[inset_0_-1px_0_rgba(255,255,255,0.04)]">
        <div className="dashboard-container-90 px-3.5 sm:px-5 lg:px-0">
          <div className="h-[58px] lg:h-[60px] flex items-center justify-between gap-2 sm:gap-3">
            {/* Left: Brand Identity + Live Sync Dot */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                data-no-scale
                onClick={() => onSelectTab('dashboard')}
                className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer rounded-xl min-h-[44px] focus-visible:outline-2 focus-visible:outline-[#D9B878]"
              >
                <div className="w-[32px] h-[32px] lg:w-[34px] lg:h-[34px] rounded-[11px] bg-gradient-to-br from-[#2B2720]/90 via-[#191B24]/90 to-[#111520]/95 border border-[#EBCF98]/45 shadow-[inset_0_1px_0_rgba(255,244,218,0.28),0_4px_14px_-4px_rgba(217,184,120,0.35)] flex items-center justify-center shrink-0">
                  <BestariCrestLogo />
                </div>
                <div className="flex flex-col leading-none">
                  <span className="font-display-figtree text-[14.5px] lg:text-[16px] font-semibold text-[#F6F1E6] tracking-[-0.015em] whitespace-nowrap">
                    Bestari Graduation
                  </span>
                  <span className="mt-1 inline-flex lg:hidden items-center gap-1.5 text-[10px] text-[#42C98A]">
                    <span className={`w-1.5 h-1.5 rounded-full ${syncDotClass}`} />
                    <span>{syncLabel}</span>
                  </span>
                </div>
              </button>

              {/* Desktop inline subtle sync indicator */}
              <div
                role="status"
                aria-live="polite"
                title={syncTooltip}
                className="hidden lg:inline-flex items-center gap-1.5 ml-1 text-[12px] text-[#B8BECB]"
              >
                <span className={`w-[7px] h-[7px] rounded-full shrink-0 ${syncDotClass}`} />
                <span>{syncLabel}</span>
                {syncStatus === 'error' && onRetrySync && (
                  <button
                    type="button"
                    onClick={onRetrySync}
                    className="ml-1 underline underline-offset-2 text-rose-300 hover:text-white cursor-pointer"
                  >
                    Ulangi
                  </button>
                )}
              </div>
            </div>

            {/* Right: Year (text only), Notifications, Admin Profile with Drive Badge & Logout */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Year Selector (Desktop sm+, text only without calendar icon) */}
              <div className="relative hidden sm:block" ref={yearRef}>
                <button
                  type="button"
                  data-no-scale
                  onClick={() => {
                    setShowNotifications(false);
                    setShowAccountMenu(false);
                    setShowDesktopDriveMenu(false);
                    setShowYearMenu(!showYearMenu);
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 text-[12.5px] font-medium text-[#F4F1EB] bg-[#121622]/60 hover:bg-[#1C2233]/75 backdrop-blur-xl border border-white/[0.15] rounded-full transition-colors font-figure-inter cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                  aria-expanded={showYearMenu}
                  aria-label={`Pilih tahun booking, saat ini ${selectedYear}`}
                >
                  <span>{selectedYear}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#B8BECB]" aria-hidden="true" />
                </button>

                {showYearMenu && (
                  <div className="absolute right-0 mt-2 w-44 bg-[#121622]/95 backdrop-blur-xl border border-white/[0.12] rounded-2xl shadow-2xl py-1.5 z-50">
                    <div className="px-3.5 py-1.5 text-[11px] font-medium text-[#9CA1AD]">
                      Periode Booking
                    </div>
                    {(availableYears && availableYears.length ? availableYears : [selectedYear]).map(year => (
                      <button
                        key={year}
                        type="button"
                        data-no-scale
                        onClick={() => {
                          onSelectYear(year);
                          setShowYearMenu(false);
                        }}
                        className={`w-full min-h-[40px] flex items-center justify-between px-3.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                          selectedYear === year
                            ? 'text-[#EBCF98] bg-white/[0.06] font-semibold'
                            : 'text-[#9CA1AD] hover:text-[#F2F1ED] hover:bg-white/[0.04]'
                        }`}
                      >
                        <span className="font-figure-inter">Tahun {year}</span>
                        {selectedYear === year && (
                          <span className="text-[10px] text-[#D9B878] font-semibold">Aktif</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Notifications Dropdown */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  data-no-scale
                  onClick={() => {
                    setShowYearMenu(false);
                    setShowAccountMenu(false);
                    setShowNotifications(!showNotifications);
                  }}
                  className={`relative flex items-center justify-center w-11 h-11 lg:w-9 lg:h-9 rounded-full border transition-colors cursor-pointer ${
                    unreadCount > 0
                      ? 'text-[#EBCF98] bg-[#121620]/85 border-white/[0.13] hover:bg-[#1B2130]'
                      : 'text-[#D0D4DD] bg-[#121620]/85 border-white/[0.11] hover:text-[#F2F1ED] hover:bg-[#1B2130]'
                  }`}
                  aria-label="Notifikasi Operasional"
                  aria-expanded={showNotifications}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className={`w-[16px] h-[16px] ${unreadCount > 0 ? 'bell-ring' : ''}`}
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 2.5a1.4 1.4 0 0 1 1.4 1.4v.62A6.6 6.6 0 0 1 18.6 11v3.2c0 .5.2 1 .56 1.36l.9.9c.7.7.2 1.9-.8 1.9H4.74c-1 0-1.5-1.2-.8-1.9l.9-.9c.36-.36.56-.86.56-1.36V11a6.6 6.6 0 0 1 5.2-6.48V3.9A1.4 1.4 0 0 1 12 2.5Z" />
                    <path d="M9.6 19.6h4.8a2.4 2.4 0 0 1-4.8 0Z" />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[17px] h-[17px] px-1 text-[10px] font-bold text-[#0B0C0F] bg-[#EBCF98] ring-2 ring-[#090B10] rounded-full font-figure-inter">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="fixed inset-x-3 top-[calc(4rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 bg-[#121622]/95 backdrop-blur-xl border border-white/[0.12] rounded-2xl shadow-2xl py-2 z-50">
                    <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/[0.08]">
                      <span className="text-xs font-semibold text-[#F2F1ED]">
                        Notifikasi Operasional ({unreadCount})
                      </span>
                      <div className="flex items-center gap-3">
                        {unreadCount > 0 ? (
                          <button
                            type="button"
                            onClick={onMarkAllNotificationsRead}
                            className="text-[11px] font-semibold text-[#D9B878] hover:underline cursor-pointer"
                          >
                            Tandai Dibaca
                          </button>
                        ) : (
                          notifications.length > 0 && (
                            <span className="text-[11px] text-[#9CA1AD]">Semua dibaca</span>
                          )
                        )}
                        {onClearAllNotifications && notifications.length > 0 && (
                          <button
                            type="button"
                            onClick={onClearAllNotifications}
                            className="text-[11px] font-semibold text-rose-300/85 hover:text-rose-200 hover:underline cursor-pointer"
                          >
                            Bersihkan
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-[60vh] sm:max-h-80 overflow-y-auto divide-y divide-white/[0.06]">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-[#9CA1AD]">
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
                            <div
                              key={n.id}
                              className={`relative flex items-start transition-colors hover:bg-white/[0.04] group ${
                                !n.read ? 'bg-[#D9B878]/[0.06]' : ''
                              }`}
                            >
                              <button
                                type="button"
                                data-no-scale
                                onClick={() => {
                                  setShowNotifications(false);
                                  onNotificationClick(n);
                                }}
                                className="flex-1 min-w-0 text-left p-3.5 pr-2 text-xs block cursor-pointer"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-semibold text-[#F2F1ED] flex items-center gap-1.5 min-w-0">
                                    {!n.read && (
                                      <span className="w-2 h-2 rounded-full bg-[#D9B878] shrink-0" />
                                    )}
                                    <span className="truncate">{n.title}</span>
                                  </span>
                                  <span className="text-[10px] text-[#9CA1AD] shrink-0 font-figure-inter">
                                    {formatDateIndo(n.timestamp)}
                                  </span>
                                </div>
                                <p className="mt-1 text-[#9CA1AD] leading-relaxed">{n.message}</p>
                                <div className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-[#D9B878] group-hover:underline">
                                  <span>{actionLabel}</span>
                                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                </div>
                              </button>

                              {onDeleteNotification && (
                                <button
                                  type="button"
                                  data-no-scale
                                  onClick={e => {
                                    e.stopPropagation();
                                    onDeleteNotification(n.id);
                                  }}
                                  aria-label={`Hapus notifikasi ${n.title}`}
                                  title="Hapus notifikasi"
                                  className="mt-2.5 mr-2 w-7 h-7 rounded-lg flex items-center justify-center text-[#7E8596] hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile/Tablet Account Popover (< lg) */}
              <div className="relative lg:hidden" ref={accountRef}>
                <button
                  type="button"
                  data-no-scale
                  onClick={() => {
                    setShowYearMenu(false);
                    setShowNotifications(false);
                    setShowAccountMenu(!showAccountMenu);
                  }}
                  aria-label="Menu akun admin dan tautan cepat"
                  aria-expanded={showAccountMenu}
                  className="flex items-center justify-center w-11 h-11 rounded-full bg-[#D9B878]/20 border border-[#D9B878]/50 text-[11.5px] font-bold text-[#EBCF98] cursor-pointer"
                >
                  BG
                </button>

                {showAccountMenu && (
                  <div className="fixed inset-x-3 top-[calc(4rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-72 bg-[#121622]/95 backdrop-blur-xl border border-white/[0.12] rounded-2xl shadow-2xl p-3.5 space-y-3 z-50">
                    <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08]">
                      <div>
                        <div className="text-xs font-semibold text-[#F6F1E6]">Bestari Admin</div>
                        <div className="text-[11px] text-[#9CA1AD]">{syncTooltip}</div>
                      </div>
                      {syncStatus === 'error' && onRetrySync && (
                        <button
                          type="button"
                          onClick={onRetrySync}
                          className="text-xs font-semibold text-[#D9B878] underline cursor-pointer"
                        >
                          Ulangi
                        </button>
                      )}
                    </div>

                    {/* Year selector for small phones */}
                    <div className="sm:hidden">
                      <div className="text-[11px] text-[#9CA1AD] mb-1.5">Tahun Booking</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(availableYears && availableYears.length ? availableYears : [selectedYear]).map(year => (
                          <button
                            key={year}
                            type="button"
                            data-no-scale
                            onClick={() => {
                              onSelectYear(year);
                              setShowAccountMenu(false);
                            }}
                            className={`h-9 px-3 rounded-full text-xs font-semibold font-figure-inter cursor-pointer border ${
                              selectedYear === year
                                ? 'bg-[#D9B878] text-[#0B0D12] border-[#D9B878]'
                                : 'bg-[#181D2B] text-[#C4C9D6] border-white/[0.1]'
                            }`}
                          >
                            {year}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <button
                        type="button"
                        data-no-scale
                        onClick={() => {
                          setShowAccountMenu(false);
                          onOpenClientPortal();
                        }}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1A202E] hover:bg-[#232A3C] border border-white/[0.1] text-xs font-semibold text-[#F2F1ED] flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <ExternalLink className="w-4 h-4 text-[#D9B878]" aria-hidden="true" />
                          <span>Buka Portal Klien</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#9CA1AD]" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        data-no-scale
                        onClick={() => {
                          setShowAccountMenu(false);
                          handleOpenFg();
                        }}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1A202E] hover:bg-[#232A3C] border border-white/[0.1] text-xs font-semibold text-[#F2F1ED] flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Camera className="w-4 h-4 text-[#D9B878]" aria-hidden="true" />
                          <span>Buka Portal FG</span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#9CA1AD]" aria-hidden="true" />
                      </button>

                      {onDriveSignIn && onDriveSignOut && (
                        <div className="pt-0.5">
                          <GoogleDriveButton
                            isConnected={isDriveConnected}
                            userEmail={driveUserEmail}
                            isConnecting={isConnectingDrive}
                            onSignIn={onDriveSignIn}
                            onSignOut={onDriveSignOut}
                          />
                        </div>
                      )}

                      <PWAInstallButton compact />

                      {onAdminLogout && (
                        <button
                          type="button"
                          data-no-scale
                          onClick={() => {
                            setShowAccountMenu(false);
                            onAdminLogout();
                          }}
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-rose-950/40 hover:bg-rose-950/70 border border-rose-800/50 text-xs font-semibold text-rose-200 flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" aria-hidden="true" />
                          <span>Kunci &amp; Keluar Admin</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop Admin Pill Chip with Google Drive Status Badge (✓ / ✕) & Logout (lg+) */}
              <div className="hidden lg:flex items-center gap-2">
                <div className="relative" ref={desktopDriveRef}>
                  <button
                    type="button"
                    data-no-scale
                    onClick={() => {
                      setShowNotifications(false);
                      setShowYearMenu(false);
                      setShowDesktopDriveMenu(prev => !prev);
                    }}
                    className="relative h-9 pl-[5px] pr-3.5 rounded-full bg-[#121622]/60 hover:bg-[#1C2233]/75 backdrop-blur-xl border border-white/[0.15] inline-flex items-center gap-2 text-[12.5px] font-medium text-[#F4F1EB] transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                    title={
                      isDriveConnected
                        ? `Google Drive aktif${driveUserEmail ? ` (${driveUserEmail})` : ''} — klik untuk kelola`
                        : 'Google Drive belum terhubung — klik untuk hubungkan'
                    }
                    aria-expanded={showDesktopDriveMenu}
                  >
                    <span className="w-[26px] h-[26px] rounded-full bg-[#D9B878]/24 border border-[#EBCF98]/55 flex items-center justify-center text-[10.5px] font-bold text-[#EBCF98]">
                      BG
                    </span>
                    <span>Bestari Admin</span>
                    <span
                      aria-label={isDriveConnected ? 'Google Drive aktif' : 'Google Drive tidak aktif'}
                      className={`absolute -top-1 -right-1 w-[17px] h-[17px] rounded-full flex items-center justify-center ring-2 ring-[#0A0E17] shadow-sm ${
                        isDriveConnected
                          ? 'bg-[#34D399] text-[#052E1C]'
                          : 'bg-[#F43F5E] text-white'
                      }`}
                    >
                      {isDriveConnected ? (
                        <Check className="w-2.5 h-2.5 stroke-[3.2]" aria-hidden="true" />
                      ) : (
                        <X className="w-2.5 h-2.5 stroke-[3.2]" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {showDesktopDriveMenu && (
                    <div className="absolute right-0 mt-2 w-72 bg-[#101420]/90 backdrop-blur-2xl border border-white/[0.16] rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_22px_48px_-14px_rgba(0,0,0,0.8)] p-3.5 space-y-3 z-50">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.09]">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#F6F1E6]">Bestari Admin</div>
                          <div className="text-[11px] text-[#9CA3B4] truncate">
                            {isDriveConnected
                              ? driveUserEmail || 'Google Drive & Calendar aktif'
                              : 'Google Drive belum terhubung'}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isDriveConnected
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                          }`}
                        >
                          {isDriveConnected ? 'Drive Aktif' : 'Offline'}
                        </span>
                      </div>

                      {onDriveSignIn && onDriveSignOut && (
                        <div>
                          <GoogleDriveButton
                            isConnected={isDriveConnected}
                            userEmail={driveUserEmail}
                            isConnecting={isConnectingDrive}
                            onSignIn={onDriveSignIn}
                            onSignOut={onDriveSignOut}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {onAdminLogout && (
                  <button
                    type="button"
                    data-no-scale
                    onClick={onAdminLogout}
                    className="flex items-center justify-center w-9 h-9 text-[#D0D4DD] hover:text-rose-300 hover:bg-[#1C2233]/75 bg-[#121622]/60 backdrop-blur-xl border border-white/[0.15] rounded-full transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                    title="Kunci & Keluar Admin"
                    aria-label="Kunci & Keluar Admin"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ROW 2 (Desktop lg+): Symmetrical Text-Only Portal Klien + +15% Iconic Apple Glass Dock + Text-Only Portal FG */}
      <div className="hidden lg:block relative z-30">
        <div className="dashboard-container-90 py-3.5 flex items-center justify-between gap-3">
          {/* Far Left Wing: Portal Klien (text only, no icon) */}
          <button
            type="button"
            data-no-scale
            onClick={onOpenClientPortal}
            className="h-9 px-4 rounded-full bg-[#101420]/58 backdrop-blur-2xl border border-white/[0.16] hover:border-[#D9B878]/50 hover:bg-[#1B2233]/70 text-[12.5px] font-medium text-[#F0ECE4] inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_10px_26px_-12px_rgba(0,0,0,0.6)] shrink-0"
            title="Buka Portal Klien"
          >
            <span>Portal Klien</span>
          </button>

          {/* Center: Iconic +15% Enlarged Floating Apple Glass Navigation Dock */}
          <nav
            aria-label="Navigasi utama admin"
            className="h-[54px] p-[5px] rounded-full bg-[#101420]/58 backdrop-blur-2xl border border-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_18px_42px_-16px_rgba(0,0,0,0.72)] inline-flex items-center gap-1 xl:gap-1.5 overflow-x-auto no-scrollbar max-w-full"
          >
            {navItems.map(item => {
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-no-scale
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-2 h-[44px] px-3.5 xl:px-[19px] rounded-full font-ui-inter text-[13.5px] xl:text-[14.5px] whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-gradient-to-br from-[#E2C488] to-[#C8A565] text-[#0B0D12] font-bold shadow-[inset_0_1px_0_rgba(255,250,235,0.45),0_8px_22px_-8px_rgba(217,184,120,0.72)]'
                      : 'text-[#C2C7D4] font-medium hover:text-[#F6F1E6] hover:bg-white/[0.07]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== null && (
                    <span
                      className={`px-[7px] py-[2px] text-[11px] font-semibold rounded-full font-figure-inter leading-none ${
                        item.badgeTone === 'gold'
                          ? isActive
                            ? 'bg-[#0B0D12]/20 text-[#0B0D12]'
                            : 'bg-[#D9B878] text-[#0B0D12]'
                          : item.badgeTone === 'rose'
                          ? 'bg-rose-500/90 text-white'
                          : isActive
                          ? 'bg-[#0B0D12]/20 text-[#0B0D12]'
                          : 'bg-white/[0.1] text-[#E2C185]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Far Right Wing: Portal FG (text only, no icon) */}
          <button
            type="button"
            data-no-scale
            onClick={handleOpenFg}
            className="h-9 px-4 rounded-full bg-[#101420]/58 backdrop-blur-2xl border border-white/[0.16] hover:border-[#D9B878]/50 hover:bg-[#1B2233]/70 text-[12.5px] font-medium text-[#F0ECE4] inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_10px_26px_-12px_rgba(0,0,0,0.6)] shrink-0"
            title="Buka Portal FG"
          >
            <span>Portal FG</span>
          </button>
        </div>
      </div>

      {/* MOBILE SUB-NAVIGATION BAR (< lg): Hamburger Button + Swipeable Pills */}
      <div className="lg:hidden relative z-30 px-3.5 sm:px-5 pt-2.5 pb-1.5 flex items-center gap-2">
        <button
          type="button"
          data-no-scale
          onClick={() => setShowMobileDrawer(prev => !prev)}
          aria-label="Buka menu navigasi lainnya"
          aria-expanded={showMobileDrawer}
          className="w-11 h-11 rounded-xl bg-[#121620]/86 backdrop-blur-xl border border-white/[0.11] flex items-center justify-center text-[#EAE7E0] shrink-0 cursor-pointer"
        >
          {showMobileDrawer ? <X className="w-[18px] h-[18px]" /> : <Menu className="w-[18px] h-[18px]" />}
        </button>

        <nav
          aria-label="Navigasi cepat mobile"
          className="flex-1 h-11 p-1 rounded-full bg-[#121620]/86 backdrop-blur-xl border border-white/[0.1] flex items-center gap-1 overflow-x-auto no-scrollbar snap-x snap-mandatory"
        >
          {navItems.map(item => {
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                ref={el => {
                  mobileTabRefs.current[item.id] = el;
                }}
                type="button"
                data-no-scale
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  onSelectTab(item.id);
                  setShowMobileDrawer(false);
                }}
                className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-[12.5px] whitespace-nowrap transition-colors cursor-pointer shrink-0 snap-center ${
                  isActive
                    ? 'bg-gradient-to-br from-[#DEC084] to-[#C8A565] text-[#0B0D12] font-bold'
                    : 'text-[#B4B9C6] font-medium hover:text-[#F2F1ED]'
                }`}
              >
                <span>{item.shortLabel}</span>
                {item.badge !== null && (
                  <span
                    className={`text-[10px] font-bold font-figure-inter ${
                      isActive ? 'text-[#0B0D12]' : 'text-[#D9B878]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* MOBILE HAMBURGER / MORE DRAWER (< lg) */}
      {showMobileDrawer && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end sm:justify-start bg-black/60 backdrop-blur-sm">
          <div
            className="flex-1"
            onClick={() => setShowMobileDrawer(false)}
            aria-hidden="true"
          />
          <div className="bg-[#111520]/96 backdrop-blur-2xl border-t sm:border border-white/[0.12] rounded-t-3xl sm:rounded-2xl sm:mx-5 sm:mt-16 p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
              <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#D9B878]">
                Menu Navigasi Admin
              </span>
              <button
                type="button"
                data-no-scale
                onClick={() => setShowMobileDrawer(false)}
                className="w-9 h-9 rounded-full bg-white/[0.06] flex items-center justify-center text-[#C4C9D6] cursor-pointer"
                aria-label="Tutup menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {navItems.map(item => {
                const isActive = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-no-scale
                    onClick={() => {
                      onSelectTab(item.id);
                      setShowMobileDrawer(false);
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-between border cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-br from-[#DEC084] to-[#C8A565] text-[#0B0D12] border-[#DEC084]'
                        : 'bg-[#181D2B] text-[#E8E5DE] border-white/[0.08]'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {item.badge !== null && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-figure-inter ${
                          isActive ? 'bg-[#0B0D12]/20 text-[#0B0D12]' : 'bg-white/[0.08] text-[#D9B878]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/[0.08]">
              <button
                type="button"
                data-no-scale
                onClick={() => {
                  setShowMobileDrawer(false);
                  onOpenClientPortal();
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#181D2B] border border-white/[0.1] text-xs font-semibold text-[#F2F1ED] flex items-center justify-center gap-2 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#D9B878]" />
                <span>Portal Klien</span>
              </button>
              <button
                type="button"
                data-no-scale
                onClick={() => {
                  setShowMobileDrawer(false);
                  handleOpenFg();
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#181D2B] border border-white/[0.1] text-xs font-semibold text-[#F2F1ED] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#D9B878]" />
                <span>Portal FG</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MOBILE FIXED FROSTED GLASS BOTTOM NAVIGATION BAR (< lg) */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)] bg-[#0A0C12]/92 backdrop-blur-2xl border-t border-white/[0.1]"
      >
        <div className="grid grid-cols-5 h-[62px] items-center px-1.5">
          <button
            type="button"
            data-no-scale
            onClick={() => {
              onSelectTab('dashboard');
              setShowMobileDrawer(false);
            }}
            className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[10.5px] cursor-pointer ${
              currentTab === 'dashboard' && !showMobileDrawer
                ? 'text-[#E2C185] font-bold'
                : 'text-[#9399AA] font-medium'
            }`}
          >
            <Home className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Home</span>
          </button>

          <button
            type="button"
            data-no-scale
            onClick={() => {
              onSelectTab('requests');
              setShowMobileDrawer(false);
            }}
            className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] text-[10.5px] cursor-pointer ${
              currentTab === 'requests' && !showMobileDrawer
                ? 'text-[#E2C185] font-bold'
                : 'text-[#9399AA] font-medium'
            }`}
          >
            <Inbox className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Request</span>
            {pendingRequestsCount > 0 && (
              <span className="absolute top-1.5 right-4 min-w-[15px] h-[15px] px-1 rounded-full bg-[#D9B878] text-[#0B0D12] text-[9px] font-bold flex items-center justify-center font-figure-inter">
                {pendingRequestsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-no-scale
            onClick={() => {
              onSelectTab('finance');
              setShowMobileDrawer(false);
            }}
            className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[10.5px] cursor-pointer ${
              currentTab === 'finance' && !showMobileDrawer
                ? 'text-[#E2C185] font-bold'
                : 'text-[#9399AA] font-medium'
            }`}
          >
            <CreditCard className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Transaksi</span>
          </button>

          <button
            type="button"
            data-no-scale
            onClick={() => {
              onSelectTab('database');
              setShowMobileDrawer(false);
            }}
            className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[10.5px] cursor-pointer ${
              currentTab === 'database' && !showMobileDrawer
                ? 'text-[#E2C185] font-bold'
                : 'text-[#9399AA] font-medium'
            }`}
          >
            <Search className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Cari</span>
          </button>

          <button
            type="button"
            data-no-scale
            onClick={() => setShowMobileDrawer(prev => !prev)}
            className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[10.5px] cursor-pointer ${
              showMobileDrawer || ['schedule', 'analytics', 'settings'].includes(currentTab)
                ? 'text-[#E2C185] font-bold'
                : 'text-[#9399AA] font-medium'
            }`}
          >
            <MoreHorizontal className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </>
  );
};
