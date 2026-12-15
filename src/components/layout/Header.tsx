import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronDown,
  Calendar,
  ArrowRight,
  LogOut,
  Camera,
  ExternalLink
} from 'lucide-react';
import { SystemNotification } from '../../types';
import { formatDateIndo } from '../../utils/formatters';
import { GoogleDriveButton } from '../common/GoogleDriveButton';
import { PWAInstallButton } from '../common/PWAInstallButton';

interface HeaderProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  pendingRequestsCount: number;
  totalClientsCount: number;
  scheduleAlertsCount?: number;
  onOpenClientPortal: () => void;
  selectedYear: number;
  availableYears?: number[];
  onSelectYear: (year: number) => void;
  notifications: SystemNotification[];
  onNotificationClick: (notification: SystemNotification) => void;
  onMarkAllNotificationsRead: () => void;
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
  selectedYear,
  availableYears,
  onSelectYear,
  notifications,
  onNotificationClick,
  onMarkAllNotificationsRead,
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
  const notifRef = useRef<HTMLDivElement>(null);
  const yearRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const mobileTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Tutup dropdown saat klik/tap di luar area, atau tekan Escape
  useEffect(() => {
    if (!showNotifications && !showYearMenu && !showAccountMenu) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(t)) setShowNotifications(false);
      if (yearRef.current && !yearRef.current.contains(t)) setShowYearMenu(false);
      if (accountRef.current && !accountRef.current.contains(t)) setShowAccountMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowNotifications(false);
        setShowYearMenu(false);
        setShowAccountMenu(false);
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
  }, [showNotifications, showYearMenu, showAccountMenu]);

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

  const renderNavPills = (compactDesktop: boolean) => (
    <nav
      aria-label="Navigasi utama admin"
      className={`flex items-center gap-1 rounded-full bg-[#111520] border border-white/[0.08] p-1 ${
        compactDesktop
          ? 'shrink-0 gap-0.5'
          : 'overflow-x-auto no-scrollbar snap-x snap-mandatory w-full justify-start sm:justify-center'
      }`}
    >
      {navItems.map(item => {
        const isActive = currentTab === item.id;
        return (
          <button
            key={item.id}
            ref={!compactDesktop ? el => { mobileTabRefs.current[item.id] = el; } : undefined}
            type="button"
            data-no-scale
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelectTab(item.id)}
            className={`inline-flex items-center gap-1.5 rounded-full font-ui-inter whitespace-nowrap transition-colors cursor-pointer shrink-0 snap-center ${
              compactDesktop ? 'h-9 px-3 text-[12px]' : 'min-h-[44px] sm:min-h-[40px] px-3.5 text-[13px] sm:text-[12px]'
            } ${
              isActive
                ? 'bg-[#1D2333] text-[#F6F1E6] font-semibold border border-[#C5A572]/35 shadow-sm'
                : 'text-[#9CA1AD] font-medium border border-transparent hover:text-[#F2F1ED] hover:bg-white/[0.04]'
            }`}
          >
            {compactDesktop ? (
              <span>{item.label}</span>
            ) : (
              <>
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </>
            )}
            {item.badge !== null && (
              <span
                className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full font-figure-inter leading-none ${
                  item.badgeTone === 'gold'
                    ? 'bg-[#C5A572] text-[#0B0C0F]'
                    : item.badgeTone === 'rose'
                    ? 'bg-rose-500/90 text-white'
                    : isActive
                    ? 'bg-white/10 text-[#E3C58B]'
                    : 'bg-white/[0.07] text-[#9CA1AD]'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-[#090B10]/90 backdrop-blur-xl border-b border-white/[0.07]">
      <div className="max-w-[1400px] mx-auto px-3.5 sm:px-6 lg:px-8">
        {/* Main Header Row */}
        <div className="h-[60px] sm:h-[68px] flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Brand Identity */}
          <button
            type="button"
            data-no-scale
            onClick={() => onSelectTab('dashboard')}
            className="flex items-center gap-2 sm:gap-2.5 text-left shrink-0 cursor-pointer rounded-xl min-h-[44px] focus-visible:outline-2 focus-visible:outline-[#C5A572]"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] sm:rounded-[11px] bg-gradient-to-br from-[#232836] to-[#131722] border border-[#C5A572]/45 flex items-center justify-center text-[#C5A572] shrink-0">
              <Camera className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-display-figtree text-[15px] font-semibold text-[#F6F1E6] tracking-[-0.015em]">
                <span className="sm:hidden">Bestari</span>
                <span className="hidden sm:inline">Bestari Graduation</span>
              </span>
              <span className="mt-1 text-[10px] text-[#9CA1AD] tracking-wide hidden sm:inline">
                #WhereDreamsMeetReality
              </span>
            </div>
          </button>

          {/* Center: Always-Visible Pill Navigation (Desktop xl+) */}
          <div className="hidden xl:flex items-center justify-center min-w-0">
            {renderNavPills(true)}
          </div>

          {/* Right: Portal, Drive, Year, Notifications, Profile & Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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
                className={`hidden 2xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-medium ${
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
                      ? 'bg-[#C5A572]'
                      : 'bg-red-400'
                  }`}
                />
                <span>
                  {syncStatus === 'saved' && 'Tersimpan'}
                  {syncStatus === 'saving' && 'Menyimpan...'}
                  {syncStatus === 'error' && 'Gagal simpan'}
                  {syncStatus === 'local_only' && 'Mode Lokal'}
                </span>
                {syncStatus === 'error' && onRetrySync && (
                  <button
                    type="button"
                    onClick={onRetrySync}
                    className="underline underline-offset-2 hover:text-white cursor-pointer"
                  >
                    Ulangi
                  </button>
                )}
              </div>
            )}

            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>

            {/* Portal Klien Quick Button (Desktop md+) */}
            <button
              type="button"
              data-no-scale
              onClick={onOpenClientPortal}
              className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-medium text-[#E8E6E0] bg-[#141822] hover:bg-[#1C2230] border border-white/[0.1] transition-colors cursor-pointer whitespace-nowrap"
              title="Buka Portal Klien"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#C5A572]" aria-hidden="true" />
              <span>Portal Klien</span>
            </button>

            {onDriveSignIn && onDriveSignOut && (
              <div className="hidden lg:block">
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
                type="button"
                data-no-scale
                onClick={() => {
                  setShowNotifications(false);
                  setShowAccountMenu(false);
                  setShowYearMenu(!showYearMenu);
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-9 px-2.5 sm:px-3 text-xs font-semibold text-[#F2F1ED] bg-[#141822] hover:bg-[#1C2230] border border-white/[0.1] rounded-full transition-colors font-figure-inter cursor-pointer"
                aria-expanded={showYearMenu}
                aria-label={`Pilih tahun booking, saat ini ${selectedYear}`}
              >
                <Calendar className="w-3.5 h-3.5 text-[#C5A572]" aria-hidden="true" />
                <span>{selectedYear}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#9CA1AD]" aria-hidden="true" />
              </button>

              {showYearMenu && (
                <div className="absolute right-0 mt-2 w-44 bg-[#141822] border border-white/[0.1] rounded-2xl shadow-2xl py-1.5 z-50">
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
                      className={`w-full min-h-[44px] sm:min-h-0 flex items-center justify-between px-3.5 py-2.5 sm:py-2 text-xs text-left transition-colors cursor-pointer ${
                        selectedYear === year
                          ? 'text-[#E3C58B] bg-white/[0.06] font-semibold'
                          : 'text-[#9CA1AD] hover:text-[#F2F1ED] hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="font-figure-inter">Tahun {year}</span>
                      {selectedYear === year && (
                        <span className="text-[10px] text-[#C5A572] font-semibold">Aktif</span>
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
                className={`relative flex items-center justify-center w-11 h-11 sm:w-9 sm:h-9 rounded-full border transition-colors cursor-pointer ${
                  unreadCount > 0
                    ? 'text-[#E3C58B] bg-[#C5A572]/12 border-[#C5A572]/45 hover:bg-[#C5A572]/20'
                    : 'text-[#C9CCD3] bg-[#141822] border-white/[0.1] hover:text-[#F2F1ED] hover:bg-[#1C2230]'
                }`}
                aria-label="Notifikasi Operasional"
                aria-expanded={showNotifications}
              >
                <svg
                  viewBox="0 0 24 24"
                  className={`w-[18px] h-[18px] ${unreadCount > 0 ? 'bell-ring' : ''}`}
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 2.5a1.4 1.4 0 0 1 1.4 1.4v.62A6.6 6.6 0 0 1 18.6 11v3.2c0 .5.2 1 .56 1.36l.9.9c.7.7.2 1.9-.8 1.9H4.74c-1 0-1.5-1.2-.8-1.9l.9-.9c.36-.36.56-.86.56-1.36V11a6.6 6.6 0 0 1 5.2-6.48V3.9A1.4 1.4 0 0 1 12 2.5Z" />
                  <path d="M9.6 19.6h4.8a2.4 2.4 0 0 1-4.8 0Z" />
                </svg>
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-[#0B0C0F] bg-[#E3C58B] ring-2 ring-[#090B10] rounded-full font-figure-inter">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="fixed inset-x-3 top-[calc(4.15rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 bg-[#141822] border border-white/[0.1] rounded-2xl shadow-2xl py-2 z-50">
                  <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.08]">
                    <span className="text-xs font-semibold text-[#F2F1ED]">
                      Notifikasi Operasional ({unreadCount})
                    </span>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        onClick={onMarkAllNotificationsRead}
                        className="text-[11px] font-semibold text-[#C5A572] hover:underline cursor-pointer"
                      >
                        Tandai Semua Dibaca
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#9CA1AD]">Semua dibaca</span>
                    )}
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
                          <button
                            type="button"
                            key={n.id}
                            data-no-scale
                            onClick={() => {
                              setShowNotifications(false);
                              onNotificationClick(n);
                            }}
                            className={`w-full text-left p-3.5 text-xs transition-colors hover:bg-white/[0.04] block cursor-pointer group ${
                              !n.read ? 'bg-[#C5A572]/[0.06]' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-semibold text-[#F2F1ED] flex items-center gap-1.5">
                                {!n.read && (
                                  <span className="w-2 h-2 rounded-full bg-[#C5A572] shrink-0" />
                                )}
                                <span>{n.title}</span>
                              </span>
                              <span className="text-[10px] text-[#9CA1AD] shrink-0 font-figure-inter">
                                {formatDateIndo(n.timestamp)}
                              </span>
                            </div>
                            <p className="mt-1 text-[#9CA1AD] leading-relaxed">{n.message}</p>
                            <div className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-[#C5A572] group-hover:underline">
                              <span>{actionLabel}</span>
                              <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Mobile/Tablet Account & Quick Actions Popover (< lg) */}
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
                className="flex items-center justify-center w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-[#C5A572]/18 border border-[#C5A572]/45 text-[12px] font-bold text-[#E3C58B] cursor-pointer"
              >
                BG
              </button>

              {showAccountMenu && (
                <div className="fixed inset-x-3 top-[calc(4.15rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-72 bg-[#141822] border border-white/[0.1] rounded-2xl shadow-2xl p-3.5 space-y-3 z-50">
                  <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08]">
                    <div>
                      <div className="text-xs font-semibold text-[#F6F1E6]">Bestari Admin</div>
                      <div className="text-[11px] text-[#9CA1AD]">
                        {syncStatus === 'saved'
                          ? 'Tersimpan ke Supabase'
                          : syncStatus === 'saving'
                          ? 'Menyimpan perubahan...'
                          : syncStatus === 'error'
                          ? 'Gagal menyimpan'
                          : syncStatus === 'local_only'
                          ? 'Mode lokal'
                          : 'Sesi admin aktif'}
                      </div>
                    </div>
                    {syncStatus === 'error' && onRetrySync && (
                      <button
                        type="button"
                        onClick={onRetrySync}
                        className="text-xs font-semibold text-[#D8B884] underline cursor-pointer"
                      >
                        Ulangi
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      data-no-scale
                      onClick={() => {
                        setShowAccountMenu(false);
                        onOpenClientPortal();
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1C2230] hover:bg-[#252C3E] border border-white/[0.1] text-xs font-semibold text-[#F2F1ED] flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <ExternalLink className="w-4 h-4 text-[#C5A572]" aria-hidden="true" />
                        <span>Buka Portal Klien</span>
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

            {/* Desktop Admin Avatar & Logout (lg+) */}
            <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-white/[0.08]">
              <div
                className="w-8 h-8 rounded-full bg-[#C5A572]/20 border border-[#C5A572]/45 flex items-center justify-center text-[11px] font-bold text-[#E3C58B]"
                title="Bestari Admin"
              >
                BG
              </div>
              <span className="hidden 2xl:inline text-xs font-medium text-[#F2F1ED]">
                Bestari Admin
              </span>
              {onAdminLogout && (
                <button
                  type="button"
                  data-no-scale
                  onClick={onAdminLogout}
                  className="flex items-center justify-center w-9 h-9 text-[#9CA1AD] hover:text-rose-400 hover:bg-[#1C2230] bg-[#141822] border border-white/[0.1] rounded-full transition-colors cursor-pointer"
                  title="Kunci & Keluar Admin"
                  aria-label="Kunci & Keluar Admin"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Always-Visible Pill Navigation Row for Screens < xl (Never Hidden) */}
        <div className="xl:hidden pb-2.5 pt-0.5 flex items-center">
          {renderNavPills(false)}
        </div>
      </div>
    </header>
  );
};

