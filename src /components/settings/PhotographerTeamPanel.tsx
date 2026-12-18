import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CalendarOff,
  Check,
  Edit3,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Trash2
} from 'lucide-react';
import type { PhotographerProfile, PhotographerProfiles } from '../../types';
import { isValidEmail } from '../../services/fgAutomation';
import { formatWhatsappDisplay, isValidWhatsapp } from '../../utils/adminContact';

export interface FgAutomationStatusView {
  running: boolean;
  lastRunAt: string | null;
  authExpired: boolean;
  calendarScopeMissing: boolean;
  calendarError: string | null;
  /** Server menolak memberi kunci papan Portal FG. */
  boardKeyMissing?: boolean;
}

interface PhotographerTeamPanelProps {
  photographers: string[];
  profiles: PhotographerProfiles;
  isDriveConnected: boolean;
  driveUserEmail?: string | null;
  automationStatus: FgAutomationStatusView;
  onAddPhotographer: (name: string, profile?: PhotographerProfile) => boolean;
  onUpdatePhotographer: (oldName: string, newName: string) => boolean;
  onUpdatePhotographerProfile: (name: string, profile: PhotographerProfile) => void;
  onDeletePhotographer: (name: string) => void;
  onReconnectGoogle: () => void;
  onRunAutomationNow: () => void;
}

interface ProfileDraft {
  name: string;
  email: string;
  whatsapp: string;
  calendar_enabled: boolean;
}

const emptyDraft: ProfileDraft = { name: '', email: '', whatsapp: '', calendar_enabled: true };

function validateDraft(d: ProfileDraft): string | null {
  if (!d.name.trim()) return 'Nama fotografer tidak boleh kosong.';
  if (d.email.trim() && !isValidEmail(d.email)) return 'Format email belum benar.';
  if (d.whatsapp.trim() && !isValidWhatsapp(d.whatsapp)) return 'Nomor WhatsApp harus diawali 08 (10–13 digit).';
  if (d.calendar_enabled && !d.email.trim()) return 'Isi email FG bila undangan Google Calendar diaktifkan.';
  return null;
}

const inputClass =
  'px-3 py-2 bg-[#111318] border border-[#292D35] rounded-xl text-[#F2F1ED] placeholder-[#666B76] focus:outline-none focus:border-[#C5A572]';

const CalendarToggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({
  checked,
  onChange
}) => (
  <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[#D8C49D]">
    <input
      type="checkbox"
      checked={checked}
      onChange={e => onChange(e.target.checked)}
      className="w-4 h-4 accent-[#C5A572]"
    />
    <span>Kirim undangan Google Calendar</span>
  </label>
);

export const PhotographerTeamPanel: React.FC<PhotographerTeamPanelProps> = ({
  photographers,
  profiles,
  isDriveConnected,
  driveUserEmail,
  automationStatus,
  onAddPhotographer,
  onUpdatePhotographer,
  onUpdatePhotographerProfile,
  onDeletePhotographer,
  onReconnectGoogle,
  onRunAutomationNow
}) => {
  const [newDraft, setNewDraft] = useState<ProfileDraft>(emptyDraft);
  const [editingName, setEditingName] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ProfileDraft>(emptyDraft);
  const [error, setError] = useState('');
  const [savedName, setSavedName] = useState<string | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const problem = validateDraft(newDraft);
    if (problem) {
      setError(problem);
      return;
    }
    const ok = onAddPhotographer(newDraft.name, {
      email: newDraft.email,
      whatsapp: newDraft.whatsapp,
      calendar_enabled: newDraft.calendar_enabled
    });
    if (!ok) {
      setError('Nama fotografer sudah terdaftar di daftar resmi.');
      return;
    }
    setNewDraft(emptyDraft);
  };

  const startEdit = (name: string) => {
    const p = profiles[name] || {};
    setEditingName(name);
    setEditDraft({
      name,
      email: p.email || '',
      whatsapp: p.whatsapp || '',
      calendar_enabled: Boolean(p.calendar_enabled)
    });
    setError('');
  };

  const saveEdit = () => {
    if (!editingName) return;
    setError('');
    const problem = validateDraft(editDraft);
    if (problem) {
      setError(problem);
      return;
    }
    const newName = editDraft.name.trim();
    if (newName !== editingName && !onUpdatePhotographer(editingName, newName)) {
      setError('Nama fotografer tersebut sudah digunakan.');
      return;
    }
    onUpdatePhotographerProfile(newName, {
      email: editDraft.email,
      whatsapp: editDraft.whatsapp,
      calendar_enabled: editDraft.calendar_enabled
    });
    setSavedName(newName);
    setTimeout(() => setSavedName(null), 2000);
    setEditingName(null);
  };

  const calendarUsers = photographers.filter(fg => profiles[fg]?.calendar_enabled && profiles[fg]?.email);
  const needsReconnect = automationStatus.authExpired || automationStatus.calendarScopeMissing;

  return (
    <div className="space-y-4 text-xs">
      {/* Status Google Calendar & otomatisasi FG */}
      <div className="p-4 bg-[#171A20] border border-[#292D35] rounded-2xl space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[#F2F1ED] flex items-center gap-1.5">
              <CalendarCheck className="w-4 h-4 text-[#C5A572]" />
              Google Calendar &amp; Pengecekan RAW
            </h3>
            <p className="text-[#9296A0] leading-relaxed max-w-xl">
              Acara sesi foto dan tugas upload RAW dibuat di kalender akun Google admin
              {driveUserEmail ? ` (${driveUserEmail})` : ''}, lalu FG diundang lewat emailnya. Berjalan
              otomatis selama web admin terbuka dan Google terhubung; folder RAW dicek tiap 15 menit.
            </p>
            <p className="text-[#666B76]">
              {calendarUsers.length} dari {photographers.length} FG menerima undangan Calendar.
              {automationStatus.lastRunAt
                ? ` Terakhir berjalan ${new Date(automationStatus.lastRunAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}.`
                : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={onRunAutomationNow}
              disabled={!isDriveConnected || automationStatus.running}
              className="px-3 py-2 rounded-xl bg-[#1D2027] hover:bg-[#252932] border border-[#292D35] text-[#D8C49D] font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${automationStatus.running ? 'animate-spin' : ''}`} />
              <span>{automationStatus.running ? 'Memproses...' : 'Sinkron Sekarang'}</span>
            </button>
            <button
              type="button"
              onClick={onReconnectGoogle}
              className={`px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 ${
                needsReconnect || !isDriveConnected
                  ? 'bg-[#C5A572] hover:bg-[#D8C49D] text-[#0B0C0F]'
                  : 'bg-[#1D2027] hover:bg-[#252932] border border-[#292D35] text-[#9296A0]'
              }`}
              title="Login ulang Google untuk memperbarui token & menyetujui izin Calendar"
            >
              <span>Hubungkan Ulang Google</span>
            </button>
          </div>
        </div>

        {automationStatus.boardKeyMissing && (
          <div className="p-3 bg-rose-950/40 border border-rose-700/50 rounded-xl text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>
              Jadwal belum terkirim ke Portal FG karena server tidak mengenali sesi admin. Klik tombol keluar
              (logout) di web admin, lalu login lagi dengan Google admin.
            </span>
          </div>
        )}
        {!isDriveConnected && (
          <div className="p-3 bg-amber-950/40 border border-amber-700/50 rounded-xl text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>
              Google belum terhubung. Undangan Calendar, pengecekan RAW, dan penguncian folder menunggu sampai
              admin menghubungkan Google.
            </span>
          </div>
        )}
        {automationStatus.authExpired && (
          <div className="p-3 bg-amber-950/40 border border-amber-700/50 rounded-xl text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>
              Sesi Google sudah kedaluwarsa. Klik <b>Hubungkan Ulang Google</b>; antrean Calendar dan cek RAW
              akan dilanjutkan otomatis.
            </span>
          </div>
        )}
        {automationStatus.calendarScopeMissing && (
          <div className="p-3 bg-amber-950/40 border border-amber-700/50 rounded-xl text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>
              Akun Google belum memberi izin Calendar. Klik <b>Hubungkan Ulang Google</b> lalu centang izin
              Google Calendar pada halaman persetujuan.
            </span>
          </div>
        )}
        {automationStatus.calendarError && !automationStatus.calendarScopeMissing && (
          <div className="p-3 bg-rose-950/40 border border-rose-700/50 rounded-xl text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>Google Calendar: {automationStatus.calendarError}</span>
          </div>
        )}
      </div>

      {/* Daftar & form FG */}
      <div className="p-5 bg-[#171A20] border border-[#292D35] rounded-2xl space-y-4">
        {error && (
          <div className="p-3 bg-rose-950/60 border border-rose-800 text-rose-300 rounded-xl">{error}</div>
        )}

        <form onSubmit={handleAdd} className="space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={newDraft.name}
              onChange={e => setNewDraft({ ...newDraft, name: e.target.value })}
              placeholder="Nama fotografer baru"
              className={inputClass}
            />
            <input
              type="email"
              value={newDraft.email}
              onChange={e => setNewDraft({ ...newDraft, email: e.target.value })}
              placeholder="Email FG (untuk Calendar)"
              className={inputClass}
            />
            <input
              type="tel"
              value={newDraft.whatsapp}
              onChange={e => setNewDraft({ ...newDraft, whatsapp: e.target.value })}
              placeholder="WhatsApp FG (08xx)"
              className={inputClass}
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <CalendarToggle
              checked={newDraft.calendar_enabled}
              onChange={v => setNewDraft({ ...newDraft, calendar_enabled: v })}
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl font-bold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah FG</span>
            </button>
          </div>
        </form>

        {(() => {
          const sortedPhotographers = [...photographers].sort((a, b) => {
            const nameCmp = a.trim().localeCompare(b.trim(), 'id', { sensitivity: 'base' });
            if (nameCmp !== 0) return nameCmp;
            const emailA = (profiles[a]?.email || '').trim().toLowerCase();
            const emailB = (profiles[b]?.email || '').trim().toLowerCase();
            return emailA.localeCompare(emailB, 'id', { sensitivity: 'base' });
          });

          return (
            <div className="bg-[#111318] border border-[#292D35] rounded-xl overflow-hidden">
              {/* Desktop Table Header (Main Database style, 1 row = 1 FG) */}
              <div className="hidden md:grid md:grid-cols-[44px_minmax(150px,1.2fr)_minmax(190px,1.5fr)_minmax(130px,1fr)_170px_84px] items-center gap-3 px-4 py-3 bg-[#101216] border-b border-[#292D35] text-[11px] font-medium tracking-wider uppercase text-[#666B76]">
                <span>No</span>
                <span>Nama Fotografer</span>
                <span>Email</span>
                <span>WhatsApp</span>
                <span>Google Calendar</span>
                <span className="text-right">Aksi</span>
              </div>

              <div className="divide-y divide-[#292D35]/50">
                {sortedPhotographers.map((fg, idx) => {
                  const p = profiles[fg] || {};
                  const isEditing = editingName === fg;
                  const calendarOn = Boolean(p.calendar_enabled && p.email);

                  if (isEditing) {
                    return (
                      <div key={fg} className="p-4 bg-[#1D2027]/70 space-y-2.5">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={e => setEditDraft({ ...editDraft, name: e.target.value })}
                            className={`w-full ${inputClass} border-[#C5A572]`}
                            placeholder="Nama fotografer"
                          />
                          <input
                            type="email"
                            value={editDraft.email}
                            onChange={e => setEditDraft({ ...editDraft, email: e.target.value })}
                            className={`w-full ${inputClass}`}
                            placeholder="Email FG"
                          />
                          <input
                            type="tel"
                            value={editDraft.whatsapp}
                            onChange={e => setEditDraft({ ...editDraft, whatsapp: e.target.value })}
                            className={`w-full ${inputClass}`}
                            placeholder="WhatsApp FG (08xx)"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                          <CalendarToggle
                            checked={editDraft.calendar_enabled}
                            onChange={v => setEditDraft({ ...editDraft, calendar_enabled: v })}
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={saveEdit}
                              className="px-3.5 py-1.5 rounded-lg bg-[#C5A572] hover:bg-[#D8C49D] text-[#0B0C0F] font-bold"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingName(null)}
                              className="px-3.5 py-1.5 rounded-lg bg-[#111318] text-[#9296A0] border border-[#292D35]"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={fg}
                      className="px-4 py-3 hover:bg-[#1D2027]/70 transition-colors flex flex-col md:grid md:grid-cols-[44px_minmax(150px,1.2fr)_minmax(190px,1.5fr)_minmax(130px,1fr)_170px_84px] md:items-center gap-2 md:gap-3"
                    >
                      <div className="flex items-center justify-between md:contents">
                        <div className="flex items-center gap-2.5 md:contents">
                          <span className="text-[#C5A572] font-mono tabular-nums text-xs">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-[#F2F1ED] truncate">{fg}</span>
                            {savedName === fg && (
                              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 md:hidden">
                          <button
                            type="button"
                            onClick={() => startEdit(fg)}
                            className="p-1.5 rounded-lg bg-[#171A20] hover:bg-[#252932] text-[#D8C49D] border border-[#292D35]"
                            title="Edit data fotografer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePhotographer(fg)}
                            className="p-1.5 rounded-lg bg-[#171A20] hover:bg-rose-950/60 text-[#9296A0] hover:text-rose-400 border border-[#292D35]"
                            title="Hapus FG"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-[#9296A0] min-w-0">
                        <Mail className="w-3 h-3 text-[#666B76] shrink-0" />
                        <span className="truncate">{p.email || 'Email belum diisi'}</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[#9296A0] min-w-0">
                        <Phone className="w-3 h-3 text-[#666B76] shrink-0" />
                        <span className="truncate">
                          {p.whatsapp ? formatWhatsappDisplay(p.whatsapp) : 'WhatsApp belum diisi'}
                        </span>
                      </div>

                      <div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${
                            calendarOn
                              ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                              : 'bg-[#171A20] border-[#292D35] text-[#666B76]'
                          }`}
                        >
                          {calendarOn ? <CalendarCheck className="w-3 h-3" /> : <CalendarOff className="w-3 h-3" />}
                          {calendarOn ? 'Undangan Calendar aktif' : 'Tanpa Calendar'}
                        </span>
                      </div>

                      <div className="hidden md:flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(fg)}
                          className="p-1.5 rounded-lg bg-[#171A20] hover:bg-[#252932] text-[#D8C49D] border border-[#292D35]"
                          title="Edit data fotografer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePhotographer(fg)}
                          className="p-1.5 rounded-lg bg-[#171A20] hover:bg-rose-950/60 text-[#9296A0] hover:text-rose-400 border border-[#292D35]"
                          title="Hapus FG"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
