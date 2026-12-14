import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  MessageCircle,
  RefreshCw,
  UploadCloud
} from 'lucide-react';
import type { ClientBooking, PhotographerProfiles } from '../../types';
import { findPhotographerProfile, isRawTaskActive } from '../../services/fgAutomation';
import { buildFgPortalUrl, buildRawReminderText, buildWaShareLink } from '../../utils/fgMessages';
import { buildWhatsAppLink, formatDateIndo } from '../../utils/formatters';

interface FgWorkflowSectionProps {
  client: ClientBooking;
  photographerProfiles: PhotographerProfiles;
  isDriveConnected: boolean;
  onMarkRawComplete: (clientId: string) => void;
  onCheckRawNow: (clientId: string) => void;
}

function formatStamp(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Status RAW, undangan Calendar, & pengingat FG di panel detail klien (admin). */
export const FgWorkflowSection: React.FC<FgWorkflowSectionProps> = ({
  client,
  photographerProfiles,
  isDriveConnected,
  onMarkRawComplete,
  onCheckRawNow
}) => {
  const [confirmManual, setConfirmManual] = useState(false);
  const wf = client.fg_workflow || {};
  const raw = wf.raw;
  const codes = client.selected_photo_ids || [];
  const hasList = codes.length > 0;
  const rawActive = isRawTaskActive(client);
  const showRaw = hasList && (client.status === 'editing' || client.status === 'selection_submitted' || raw);

  if (!showRaw && !wf.gcal_session && !wf.drive_lock_pending && !wf.calendar_error) return null;

  const profile = findPhotographerProfile(photographerProfiles, client.photographer);
  const expected = raw?.expected || codes.length;
  const missing = raw && raw.status !== 'waiting' ? raw.missing : codes;
  const reminderText = buildRawReminderText({
    photographerName: client.photographer || 'Tim FG',
    clientName: client.client_name,
    campus: client.campus,
    missingCodes: missing,
    expected,
    rawFolderUrl: client.drive_raw_folder_url || client.drive_folder_url,
    portalUrl: buildFgPortalUrl(window.location.origin, client.id)
  });
  const reminderLink = profile?.whatsapp
    ? buildWhatsAppLink(profile.whatsapp, reminderText)
    : buildWaShareLink(reminderText);

  return (
    <section className="bg-[#171A20] border border-[#292D35] rounded-xl p-4 space-y-3 text-xs">
      <h3 className="font-bold text-[#C5A572] uppercase tracking-wider flex items-center gap-1.5">
        <UploadCloud className="w-3.5 h-3.5" />
        <span>Alur Kerja FG</span>
      </h3>

      {wf.gcal_session && (
        <div className="flex items-start gap-2 text-[#9296A0]">
          <CalendarCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Undangan Calendar sesi foto terkirim ke <b className="text-[#F2F1ED]">{wf.gcal_session.email}</b>{' '}
            (sinkron {formatStamp(wf.gcal_session.synced_at)}).
          </span>
        </div>
      )}
      {wf.calendar_error && (
        <div className="flex items-start gap-2 text-rose-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>Calendar: {wf.calendar_error}</span>
        </div>
      )}
      {wf.drive_lock_pending && (
        <div className="flex items-start gap-2 text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Penguncian folder JPG/Edited/Announcement belum berhasil. Sistem mencoba lagi otomatis saat Google
            terhubung.
          </span>
        </div>
      )}

      {showRaw && (
        <div className="p-3 rounded-lg bg-[#1D2027] border border-[#292D35] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#F2F1ED]">RAW pilihan klien</span>
            {raw?.status === 'complete' ? (
              <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Lengkap {raw.expected}/{raw.expected}
                {raw.completed_by === 'manual' ? ' (manual)' : ''}
              </span>
            ) : (
              <span className="font-mono font-bold text-amber-300">
                {raw?.found || 0}/{expected} file
              </span>
            )}
          </div>
          <div className="text-[#9296A0] space-y-0.5">
            <div>List disetor klien: {formatDateIndo(client.selection_submitted_at)}</div>
            <div>Dicek terakhir: {formatStamp(raw?.checked_at)}</div>
            {raw?.fg_reported_at && (
              <div>
                FG melapor sudah upload: {formatStamp(raw.fg_reported_at)}
                {raw.fg_reported_by ? ` (${raw.fg_reported_by})` : ''}
              </div>
            )}
            {raw?.error && <div className="text-amber-300">Catatan: {raw.error}</div>}
          </div>
          {rawActive && raw && raw.status === 'partial' && raw.missing.length > 0 && (
            <div className="font-mono text-[11px] text-rose-200 break-words">
              Belum ada: {raw.missing.slice(0, 40).join(', ')}
              {raw.missing.length > 40 ? `, +${raw.missing.length - 40} lainnya` : ''}
            </div>
          )}

          {rawActive && (
            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href={reminderLink}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold inline-flex items-center gap-1.5"
                title={profile?.whatsapp ? `Kirim ke ${profile.whatsapp}` : 'Nomor WA FG belum diisi di Pengaturan; pilih kontak manual'}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Ingatkan FG via WA
              </a>
              <button
                type="button"
                onClick={() => onCheckRawNow(client.id)}
                disabled={!isDriveConnected}
                className="px-2.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#252932] border border-[#292D35] text-[#D8C49D] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Cek Folder RAW Sekarang
              </button>
              {confirmManual ? (
                <span className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onMarkRawComplete(client.id);
                      setConfirmManual(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#C5A572] text-[#0B0C0F] font-bold"
                  >
                    Ya, tandai lengkap
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmManual(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#111318] border border-[#292D35] text-[#9296A0]"
                  >
                    Batal
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmManual(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#252932] border border-[#292D35] text-[#9296A0] font-semibold"
                  title="Pakai bila nama file RAW sempat diganti sehingga tidak terdeteksi otomatis"
                >
                  Tandai RAW Lengkap Manual
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
