import React, { useEffect, useState } from 'react';
import { X, Calendar, Clock, MapPin, Package, FileText, AlertCircle, Send } from 'lucide-react';
import { ClientBooking, ClientChangeRequestProposal, PackagePlan } from '../../types';
import { formatRupiah } from '../../utils/formatters';

interface ClientEditRequestModalProps {
  isOpen: boolean;
  client: ClientBooking;
  packages: PackagePlan[];
  onClose: () => void;
  onSubmit: (proposed: ClientChangeRequestProposal, reason: string) => void;
}

export const ClientEditRequestModal: React.FC<ClientEditRequestModalProps> = ({
  isOpen,
  client,
  packages,
  onClose,
  onSubmit
}) => {
  const [photoDate, setPhotoDate] = useState(client.photo_date || '');
  const [sessionTime, setSessionTime] = useState(client.session_time || '');
  const [campus, setCampus] = useState(client.campus || '');
  const [photoLocation, setPhotoLocation] = useState(client.photo_location || '');
  const [packageName, setPackageName] = useState(client.package_name || '');
  const [notes, setNotes] = useState(client.notes || '');
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setPhotoDate(client.photo_date || '');
    setSessionTime(client.session_time || '');
    setCampus(client.campus || '');
    setPhotoLocation(client.photo_location || '');
    setPackageName(client.package_name || '');
    setNotes(client.notes || '');
    setReason('');
    setErrorMsg('');
  }, [isOpen, client]);

  if (!isOpen) return null;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const proposed: ClientChangeRequestProposal = {};
    if (photoDate.trim() && photoDate.trim() !== (client.photo_date || '').trim()) {
      proposed.photo_date = photoDate.trim();
    }
    if (sessionTime.trim() && sessionTime.trim() !== (client.session_time || '').trim()) {
      proposed.session_time = sessionTime.trim();
    }
    if (campus.trim() && campus.trim() !== (client.campus || '').trim()) {
      proposed.campus = campus.trim();
    }
    if (photoLocation.trim() !== (client.photo_location || '').trim()) {
      proposed.photo_location = photoLocation.trim();
    }
    if (packageName.trim() && packageName.trim() !== (client.package_name || '').trim()) {
      proposed.package_name = packageName.trim();
    }
    if (notes.trim() !== (client.notes || '').trim()) {
      proposed.notes = notes.trim();
    }

    if (Object.keys(proposed).length === 0) {
      setErrorMsg('Belum ada data yang diubah. Silakan ubah minimal satu data sebelum mengajukan perubahan.');
      return;
    }

    onSubmit(proposed, reason.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-edit-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-[#121622] border border-[#C5A572]/35 rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 space-y-5 text-[#F2F1ED]">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div>
            <h2
              id="client-edit-modal-title"
              className="text-base sm:text-lg font-bold text-[#F6F1E6] font-['Plus_Jakarta_Sans']"
            >
              Edit Data Sesi Foto
            </h2>
            <p className="text-xs text-[#9CA1AD] mt-0.5">
              Ajukan perubahan tanggal wisuda, jam, lokasi, atau paket.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form edit data"
            className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#9CA1AD] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-950/35 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-200/90 leading-relaxed">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Perubahan tidak langsung berlaku otomatis. Admin Bestari akan mengecek ketersediaan jadwal fotografer &amp; detail paket terlebih dahulu sebelum menyetujui (ACC) atau menolak pengajuan Anda.
          </span>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-[#9CA1AD] font-semibold flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#C5A572]" />
                <span>Tanggal Sesi Foto</span>
              </label>
              <input
                type="date"
                value={photoDate}
                onChange={e => setPhotoDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/[0.12] text-[#F2F1ED] focus:border-[#C5A572] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[#9CA1AD] font-semibold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#C5A572]" />
                <span>Jam Sesi (WIB)</span>
              </label>
              <input
                type="text"
                value={sessionTime}
                onChange={e => setSessionTime(e.target.value)}
                placeholder="Contoh: 08:00 - 10:00"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/[0.12] text-[#F2F1ED] focus:border-[#C5A572] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-[#9CA1AD] font-semibold flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#C5A572]" />
                <span>Kampus</span>
              </label>
              <input
                type="text"
                value={campus}
                onChange={e => setCampus(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/[0.12] text-[#F2F1ED] focus:border-[#C5A572] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[#9CA1AD] font-semibold flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#C5A572]" />
                <span>Lokasi / Spot Foto</span>
              </label>
              <input
                type="text"
                value={photoLocation}
                onChange={e => setPhotoLocation(e.target.value)}
                placeholder="Contoh: Gedung Rektorat / Taman"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/[0.12] text-[#F2F1ED] focus:border-[#C5A572] outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[#9CA1AD] font-semibold flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[#C5A572]" />
              <span>Paket Foto</span>
            </label>
            {packages.length > 0 ? (
              <select
                value={packageName}
                onChange={e => setPackageName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/[0.12] text-[#F2F1ED] focus:border-[#C5A572] outline-none"
              >
                {!packages.some(p => p.name === packageName) && packageName && (
                  <option value={packageName}>{packageName}</option>
                )}
                {packages.map(pkg => (
                  <option key={pkg.id} value={pkg.name}>
                    {pkg.name} ({formatRupiah(pkg.price)} · {pkg.edit_quota} edit)
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={packageName}
                onChange={e => setPackageName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/[0.12] text-[#F2F1ED] focus:border-[#C5A572] outline-none"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-[#9CA1AD] font-semibold flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#C5A572]" />
              <span>Catatan Konsep (Opsional)</span>
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Catatan tambahan untuk sesi foto..."
              className="w-full px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/[0.12] text-[#F2F1ED] focus:border-[#C5A572] outline-none resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[#9CA1AD] font-semibold block">
              Alasan Perubahan (Opsional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="Contoh: Jadwal wisuda kampus diundur atau ingin upgrade paket"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/[0.12] text-[#F2F1ED] focus:border-[#C5A572] outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-[#1A202E] hover:bg-[#232A3C] border border-white/[0.1] text-[#D0D4DD] font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-gradient-to-br from-[#DEC084] to-[#C5A572] hover:brightness-105 text-[#0B0D12] font-bold flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ajukan Perubahan</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
