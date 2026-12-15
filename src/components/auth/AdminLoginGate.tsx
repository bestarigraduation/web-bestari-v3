import React, { useEffect, useState } from 'react';
import {
  Camera,
  Lock,
  User,
  ArrowRight,
  AlertCircle,
  Sparkles,
  Cloud,
  CalendarDays,
  GraduationCap,
  Eye,
  EyeOff,
  X
} from 'lucide-react';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { EmberSparks } from '../common/EmberSparks';
import { signInAdminWithGoogleSupabase } from '../../services/supabaseSync';

interface AdminLoginGateProps {
  onLoginSuccess: () => void;
  onOpenClientPortal: () => void;
  onOpenPublicBooking: () => void;
  onOpenFgPortal: () => void;
}

export const AdminLoginGate: React.FC<AdminLoginGateProps> = ({
  onLoginSuccess,
  onOpenClientPortal,
  onOpenPublicBooking,
  onOpenFgPortal
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  // Form login admin disembunyikan di balik tombol kecil; halaman depan fokus ke klien.
  const [showAdmin, setShowAdmin] = useState(false);

  // Matikan bokeh global di halaman depan supaya tampilannya bersih (efek foto + percikan sudah cukup).
  useEffect(() => {
    document.body.classList.add('booking-calm');
    return () => document.body.classList.remove('booking-calm');
  }, []);

  useEffect(() => {
    if (!showAdmin) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAdmin(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAdmin]);

  const handleGoogleAdminLogin = async () => {
    setError('');
    setIsGoogleSubmitting(true);
    try {
      await signInAdminWithGoogleSupabase();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Login Google dibatalkan atau gagal diproses.';
      setError(msg);
      setIsGoogleSubmitting(false);
    }
  };

  const handleCredentialLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      setError('Masukkan username dan password admin terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username: trimmedUsername, password })
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;

      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Username atau password tidak sesuai.');
        setIsSubmitting(false);
        return;
      }

      setUsername('');
      setPassword('');
      setShowAdmin(false);
      onLoginSuccess();
    } catch {
      setError('Gagal terhubung ke server autentikasi. Coba lagi sebentar.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07080B] text-[#F2F1ED] font-['DM_Sans'] antialiased">
      {/* Latar foto sinematik + percikan api */}
      <div aria-hidden="true" className="absolute inset-0">
        {/* Desktop: foto dibuat lebih lebar dari layar lalu digeser ke kiri, supaya foto cetak klien terlihat di kiri tombol */}
        <div className="absolute inset-y-0 left-0 right-0 md:-left-[28%]">
          <div
            className="banner-kenburns absolute inset-0 bg-cover"
            style={{ backgroundImage: "url('/images/bestari/hero-photo.jpg')", backgroundPosition: '70% 30%' }}
          />
          <div className="hero-lightsweep absolute inset-0" />
        </div>
        <EmberSparks count={30} />
        <div className="home-veil absolute inset-0" />
      </div>

      <div className="relative z-10 min-h-screen max-w-5xl mx-auto px-5 sm:px-8 flex flex-col">
        {/* Brand */}
        <header className="pt-7 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#12151D]/80 border border-[#C5A572]/40 flex items-center justify-center text-[#C5A572]">
            <Camera className="w-5 h-5" />
          </div>
          <span className="text-lg font-semibold tracking-wide font-the-season">Bestari Graduation</span>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center text-center py-12 sm:py-16">
          <div className="hero-rise flex items-center justify-center gap-4" style={{ animationDelay: '0.1s' }}>
            <span className="h-px w-10 bg-[#C5A572]" />
            <span className="text-[11px] sm:text-xs font-bold tracking-[0.4em] uppercase text-[#D8C49D]">
              Graduation Photography
            </span>
          </div>
          <h1
            className="hero-rise mt-5 font-['Plus_Jakarta_Sans'] font-extrabold uppercase leading-[0.95] tracking-[-0.035em] text-white text-[clamp(2.4rem,7vw,5.6rem)]"
            style={{ animationDelay: '0.25s' }}
          >
            Where Dreams
          </h1>
          <p
            className="hero-rise font-['Playfair_Display'] italic font-medium leading-[1.05] text-[clamp(2.6rem,7.6vw,6rem)] bg-gradient-to-r from-[#F3E2BC] via-[#C5A572] to-[#E8A76B] bg-clip-text text-transparent pb-2"
            style={{ animationDelay: '0.4s' }}
          >
            Meet Reality
          </p>

          {/* Dua pintu utama untuk klien */}
          <div className="hero-rise mt-10 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 w-full max-w-3xl mx-auto text-left" style={{ animationDelay: '0.6s' }}>
            <button
              type="button"
              onClick={onOpenPublicBooking}
              className="group text-left p-6 rounded-2xl bg-[#C5A572] hover:bg-[#D8C49D] text-[#0B0C0F] shadow-[0_18px_50px_-18px_rgba(197,165,114,0.8)] transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.3em] opacity-70">Mau booking sesi?</span>
              <span className="mt-3 flex items-center gap-3">
                <CalendarDays className="w-7 h-7" />
                <span className="text-2xl font-extrabold tracking-tight">Form Reservasi</span>
              </span>
              <span className="mt-2 block text-sm opacity-80">
                Pilih paket, jadwal, dan lokasi. DP Rp 100.000 mengunci jadwalmu.
              </span>
              <span className="mt-4 inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest">
                Mulai Reservasi
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenClientPortal}
              className="portal-glow group relative text-left p-6 rounded-2xl bg-[#12151D]/90 backdrop-blur-md transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <span className="absolute -top-3 right-5 px-3 py-1 rounded-full bg-gradient-to-r from-[#F3E2BC] to-[#E8A76B] text-[#0B0C0F] text-[10px] font-extrabold uppercase tracking-widest shadow-lg">
                Khusus Klien
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#D8C49D]">Sudah jadi klien?</span>
              <span className="mt-3 flex items-center gap-3">
                <GraduationCap className="w-7 h-7 text-[#C5A572]" />
                <span className="text-2xl font-extrabold tracking-tight text-[#F2F1ED]">Portal Klien</span>
              </span>
              <span className="mt-2 block text-sm text-[#F2F1ED]/75">
                Lihat progres, pilih foto, dan unduh hasil wisudamu dengan ID pesanan.
              </span>
              <span className="mt-4 inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[#C5A572]">
                <Sparkles className="w-4 h-4" />
                Buka Portal Klien
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </span>
            </button>
          </div>
        </main>

        {/* Footer: akses internal dibuat rapi dengan target sentuh 44px di HP */}
        <footer className="pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-7 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 text-xs text-[#9CA1AD]">
          <p>Bestari Graduation · #WhereDreamsMeetReality</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onOpenFgPortal}
              className="min-h-[44px] sm:min-h-0 px-1.5 -mx-1.5 inline-flex items-center gap-1.5 hover:text-[#F2F1ED] transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Portal Fotografer</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setShowAdmin(true);
              }}
              className="min-h-[44px] sm:min-h-0 px-1.5 -mx-1.5 inline-flex items-center gap-1.5 hover:text-[#F2F1ED] transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Masuk Admin</span>
            </button>
          </div>
        </footer>
      </div>

      {/* Login admin (muncul hanya setelah klik "Masuk Admin") */}
      {showAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-login-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={e => {
            if (e.target === e.currentTarget) setShowAdmin(false);
          }}
        >
          <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto p-6 sm:p-7 bg-[#12151D] border border-[#252A36] rounded-2xl shadow-2xl space-y-5">
            <button
              type="button"
              onClick={() => setShowAdmin(false)}
              aria-label="Tutup dialog login admin"
              className="absolute right-3 top-3 p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#9CA1AD] hover:text-[#F2F1ED] hover:bg-[#181C26] focus-visible:outline-2 focus-visible:outline-[#C5A572] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="space-y-1 border-b border-[#252A36] pb-4 pr-8">
              <div className="flex items-center gap-2 text-sm font-bold text-[#F2F1ED]">
                <Lock className="w-4 h-4 text-[#C5A572]" aria-hidden="true" />
                <h2 id="admin-login-heading">Verifikasi Akses Admin</h2>
              </div>
              <p className="text-xs text-[#9CA1AD] leading-relaxed">
                Masuk dengan akun Google Admin atau username dan password untuk mengakses database admin.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 bg-rose-950/60 border border-rose-800/70 rounded-xl flex items-start gap-2.5 text-xs text-rose-200"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {/* Primary Google Cloud Admin Login */}
            <button
              type="button"
              onClick={handleGoogleAdminLogin}
              disabled={isGoogleSubmitting || isSubmitting}
              className="w-full min-h-[44px] py-2.5 px-4 bg-[#C5A572] hover:bg-[#D8C49D] active:bg-[#B89762] text-[#0B0C0F] text-sm font-bold rounded-xl flex items-center justify-center gap-2 shadow-lg whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3E2BC] transition-colors cursor-pointer"
            >
              <Cloud className="w-4 h-4" aria-hidden="true" />
              <span>
                {isGoogleSubmitting ? 'Menghubungkan Cloud...' : 'Masuk Admin dengan Google'}
              </span>
            </button>

            <div className="flex items-center gap-3 text-[11px] text-[#9CA1AD]">
              <span className="h-px flex-1 bg-[#252A36]" />
              <span>atau masuk dengan username</span>
              <span className="h-px flex-1 bg-[#252A36]" />
            </div>

            {/* Username & Password Admin Login */}
            <form onSubmit={handleCredentialLogin} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-username"
                  className="block text-xs font-semibold text-[#D6D8DF]"
                >
                  Username
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-[#9CA1AD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    disabled={isSubmitting || isGoogleSubmitting}
                    placeholder="Masukkan username admin"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0B0C0F] border border-[#252A36] text-base sm:text-sm text-[#F2F1ED] placeholder:text-[#8E95A7] focus:border-[#C5A572] focus-visible:outline-2 focus-visible:outline-[#C5A572] disabled:opacity-60 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-semibold text-[#D6D8DF]"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-[#9CA1AD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    disabled={isSubmitting || isGoogleSubmitting}
                    placeholder="Masukkan password admin"
                    className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl bg-[#0B0C0F] border border-[#252A36] text-base sm:text-sm text-[#F2F1ED] placeholder:text-[#8E95A7] focus:border-[#C5A572] focus-visible:outline-2 focus-visible:outline-[#C5A572] disabled:opacity-60 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#9CA1AD] hover:text-[#F2F1ED] focus-visible:outline-2 focus-visible:outline-[#C5A572] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || isGoogleSubmitting}
                className="w-full min-h-[44px] py-2.5 px-4 bg-[#181C26] hover:bg-[#222836] active:bg-[#141821] border border-[#C5A572]/45 text-[#F2F1ED] text-sm font-bold rounded-xl flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A572] transition-colors cursor-pointer"
              >
                <span>{isSubmitting ? 'Memverifikasi...' : 'Masuk ke Database Admin'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
