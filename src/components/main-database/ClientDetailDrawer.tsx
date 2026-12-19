import React, { useState, useEffect } from 'react';
import { isTransactionOfClient } from '../../utils/transactions';
import { createPortal } from 'react-dom';
import {
  X,
  Phone,
  Calendar,
  FolderOpen,
  DollarSign,
  ExternalLink,
  Copy,
  Check,
  CheckCircle2,
  FileText,
  User,
  ArrowRight,
  ShieldCheck,
  Edit3,
  Save,
  Star,
  Trash2,
  Camera,
  CloudUpload,
  Download,
  Loader2,
  AlertTriangle
} from 'lucide-react';
import {
  AddOnItem,
  BookingStatus,
  ClientBooking,
  ClientSessionItem,
  Transaction,
  PackagePlan,
  Region,
  MessageTemplates,
  PhotographerProfiles
} from '../../types';
import { FgWorkflowSection } from './FgWorkflowSection';
import { SessionTimePicker } from '../common/SessionTimePicker';
import { buildEditListText, buildFgBriefText } from '../../utils/fgMessages';
import {
  buildClientDrivePathParts,
  isPlaceholderDriveFolder,
  type DriveUploadResult
} from '../../services/googleDriveAuth';
import { buildInvoiceNumber, downloadInvoicePdf } from '../../utils/invoiceGenerator';
import {
  formatRupiah,
  formatDateIndo,
  formatDayMonthIndo,
  extractLastThreeDigits,
  sortPhotoCodesAscending,
  getStatusDetails,
  getPaymentBadge,
  buildWhatsAppLink,
  renderMessageTemplate
} from '../../utils/formatters';

interface ClientDetailDrawerProps {
  client: ClientBooking;
  transactions: Transaction[];
  packages: PackagePlan[];
  addons: AddOnItem[];
  photographers: string[];
  photographerProfiles?: PhotographerProfiles;
  onMarkRawComplete?: (clientId: string) => void;
  onCheckRawNow?: (clientId: string) => void;
  messageTemplates: MessageTemplates;
  isDriveConnected: boolean;
  onClose: () => void;
  onUpdateClient: (clientId: string, updates: Partial<ClientBooking>) => void;
  onApproveChangeRequest?: (clientId: string, adminNote?: string) => void;
  onRejectChangeRequest?: (clientId: string, adminNote?: string) => void;
  onDeleteClient: (clientId: string) => void;
  onFinishEditingAndOpenFinalAccess: (clientId: string) => void;
  onVerifyFullPayment: (
    clientId: string
  ) => Promise<{ client: ClientBooking; driveResult: DriveUploadResult } | null>;
  onSendInvoiceToDrive: (clientId: string) => Promise<DriveUploadResult>;
  onOpenInvoicePreview: (client: ClientBooking) => void;
  onOpenNewTransactionModal: () => void;
  onOpenClientPortalPreview: (clientId: string) => void;
}

export const ClientDetailDrawer: React.FC<ClientDetailDrawerProps> = ({
  client,
  transactions,
  packages,
  addons,
  photographers,
  photographerProfiles = {},
  onMarkRawComplete,
  onCheckRawNow,
  messageTemplates,
  isDriveConnected,
  onClose,
  onUpdateClient,
  onApproveChangeRequest,
  onRejectChangeRequest,
  onDeleteClient,
  onFinishEditingAndOpenFinalAccess,
  onVerifyFullPayment,
  onSendInvoiceToDrive,
  onOpenInvoicePreview,
  onOpenNewTransactionModal,
  onOpenClientPortalPreview
}) => {
  const sortedPhotographers = [...photographers].sort((a, b) =>
    a.trim().localeCompare(b.trim(), 'id', { sensitivity: 'base' })
  );
  const photographerOptions = [
    'Belum Ditugaskan',
    ...sortedPhotographers,
    'Lainnya (Ketik Manual)'
  ];
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [copiedPhotoList, setCopiedPhotoList] = useState(false);
  const [confirmDeleteClient, setConfirmDeleteClient] = useState(false);
  const [confirmVerifyPelunasan, setConfirmVerifyPelunasan] = useState(false);
  const [isVerifyingPelunasan, setIsVerifyingPelunasan] = useState(false);
  const [pelunasanFeedback, setPelunasanFeedback] = useState<string | null>(null);
  const [confirmSendDrive, setConfirmSendDrive] = useState(false);
  const [isSendingDrive, setIsSendingDrive] = useState(false);
  const [changeReqAdminNote, setChangeReqAdminNote] = useState('');

  // Full Admin Edit Mode state
  const [isEditingClient, setIsEditingClient] = useState(false);
  const [editError, setEditError] = useState('');
  const [editForm, setEditForm] = useState({
    status: client.status as BookingStatus,
    client_name: client.client_name,
    phone: client.phone,
    instagram: client.instagram || '',
    campus: client.campus,
    region_id: client.region_id,
    photo_location: client.photo_location,
    photo_date: client.photo_date,
    session_time: client.session_time,
    photographer: client.photographer,
    custom_photographer: '',
    package_id: client.package_id,
    edit_quota: client.edit_quota,
    drive_folder_url: client.drive_folder_url || '',
    notes: client.notes || ''
  });

  // Quick assign FG state when photographer is empty
  const [quickFg, setQuickFg] = useState<string>('');

  // Sync form state whenever selected client changes
  useEffect(() => {
    const rawFg = (client.photographer || '').trim();
    const normalizedFg = rawFg === '' ? 'Belum Ditugaskan' : rawFg;
    const isPresetFg = photographerOptions.includes(normalizedFg);
    setEditForm({
      status: client.status,
      client_name: client.client_name,
      phone: client.phone,
      instagram: client.instagram || '',
      campus: client.campus,
      region_id: client.region_id,
      photo_location: client.photo_location,
      photo_date: client.photo_date,
      session_time: client.session_time,
      photographer: isPresetFg ? normalizedFg : 'Lainnya (Ketik Manual)',
      custom_photographer: isPresetFg ? '' : rawFg,
      package_id: client.package_id,
      edit_quota: client.edit_quota,
      drive_folder_url: client.drive_folder_url || '',
      notes: client.notes || ''
    });
    setQuickFg('');
    setIsEditingClient(false);
    setCopiedBrief(false);
    setCopiedPhotoList(false);
    setConfirmDeleteClient(false);
    setConfirmVerifyPelunasan(false);
    setPelunasanFeedback(null);
    setConfirmSendDrive(false);
  }, [client.id, client.status, client.photographer, photographers]);

  // Pesan hasil hilang otomatis
  useEffect(() => {
    if (!pelunasanFeedback) return;
    const t = setTimeout(() => setPelunasanFeedback(null), 7000);
    return () => clearTimeout(t);
  }, [pelunasanFeedback]);

  const handleConfirmVerifyPelunasan = async () => {
    setIsVerifyingPelunasan(true);
    setPelunasanFeedback(null);
    try {
      const res = await onVerifyFullPayment(client.id);
      if (res?.driveResult?.ok) {
        setPelunasanFeedback(
          'Status LUNAS tersimpan & Invoice PDF otomatis terkirim ke folder Google Drive klien.'
        );
      } else {
        setPelunasanFeedback(
          `Status LUNAS tersimpan & Invoice dibuat. ${
            res?.driveResult?.errorMessage ||
            'Hubungkan Google Drive untuk pengiriman otomatis ke folder klien.'
          }`
        );
      }
    } finally {
      setIsVerifyingPelunasan(false);
      setConfirmVerifyPelunasan(false);
    }
  };

  const handleConfirmSendDriveOnly = async () => {
    setIsSendingDrive(true);
    setPelunasanFeedback(null);
    try {
      const res = await onSendInvoiceToDrive(client.id);
      if (res.ok) {
        setPelunasanFeedback('Invoice PDF berhasil dikirim ke folder Google Drive klien.');
      } else {
        setPelunasanFeedback(res.errorMessage || 'Gagal mengirim invoice ke Google Drive.');
      }
    } finally {
      setIsSendingDrive(false);
      setConfirmSendDrive(false);
    }
  };

  const clientTransactions = transactions.filter(
    t => isTransactionOfClient(t, client)
  );

  const statusInfo = getStatusDetails(client.status);
  const paymentBadge = getPaymentBadge(client.payment_status);

  const handleCopyLink = () => {
    const portalUrl = `${window.location.origin}?client_id=${client.client_id_display}`;
    navigator.clipboard.writeText(portalUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyPin = () => {
    if (client.portal_pin_display) {
      navigator.clipboard.writeText(client.portal_pin_display);
      setCopiedPin(true);
      setTimeout(() => setCopiedPin(false), 2000);
    }
  };

  const copyTextToClipboard = async (text: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  };

  const handleCopyPhotographerChat = async () => {
    const briefMessage = buildFgBriefText(
      client,
      client.photographer?.trim() || '-',
      messageTemplates.fg_h1_client_reminder
    );
    await copyTextToClipboard(briefMessage);
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2000);
  };

  const handleSaveClientEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setEditError('');
    if (!editForm.client_name.trim() || !editForm.phone.trim() || !editForm.campus.trim()) {
      setEditError('Nama klien, WhatsApp, dan kampus wajib diisi.');
      return;
    }

    const finalPhotographer =
      editForm.photographer === 'Lainnya (Ketik Manual)'
        ? editForm.custom_photographer.trim()
        : editForm.photographer === 'Belum Ditugaskan'
        ? ''
        : editForm.photographer;

    const chosenPackage = packages.find(p => p.id === editForm.package_id);

    const statusChanged = editForm.status !== client.status;
    onUpdateClient(client.id, {
      ...(statusChanged
        ? {
            status: editForm.status,
            editing_finished:
              editForm.status === 'final_access' || editForm.status === 'completed'
          }
        : {}),
      client_name: editForm.client_name.trim(),
      phone: editForm.phone.trim(),
      instagram: editForm.instagram.trim(),
      campus: editForm.campus.trim(),
      region_id: editForm.region_id,
      photo_location: editForm.photo_location.trim(),
      photo_date: editForm.photo_date,
      session_time: editForm.session_time.trim(),
      photographer: finalPhotographer,
      package_id: chosenPackage ? chosenPackage.id : client.package_id,
      package_name: chosenPackage ? chosenPackage.name : client.package_name,
      package_price: chosenPackage ? chosenPackage.price : client.package_price,
      total_price: chosenPackage ? chosenPackage.price : client.total_price || client.package_price,
      edit_quota: Number(editForm.edit_quota) || client.edit_quota,
      drive_folder_url: editForm.drive_folder_url.trim(),
      notes: editForm.notes.trim()
    });

    setIsEditingClient(false);
  };

  const targetTotal = client.total_price || client.package_price;
  const remainingBalance = Math.max(0, targetTotal - client.paid_amount);

  // Derive current sequential workflow step label matching screenshots
  const getStageDisplayName = () => {
    switch (client.status) {
      case 'confirmed':
        return '01 Booking Confirmed';
      case 'photo_session':
        return '02 Photo Session';
      case 'file_uploaded':
        return '03 Photo Gallery';
      case 'selection_pending':
      case 'selection_submitted':
        return '04 Photo Selection';
      case 'editing':
        return '05 Editing';
      case 'final_access':
        return '06 Final Access';
      case 'completed':
        return '07 Completed';
      default:
        return statusInfo.label;
    }
  };

  const selectedPhotoCodes =
    client.selected_photo_ids && client.selected_photo_ids.length > 0
      ? client.selected_photo_ids
      : [];

  const sortedPhotoCodes = sortPhotoCodesAscending(
    selectedPhotoCodes.length > 0 ? selectedPhotoCodes : ['BST-0101', 'BST-0102', 'BST-0103']
  );

  const handleCopyPhotoList = async () => {
    const listText = buildEditListText({
      clientName: client.client_name,
      campus: client.campus,
      submittedAt: client.selection_submitted_at || client.updated_at,
      codes: sortedPhotoCodes
    });

    await copyTextToClipboard(listText);
    setCopiedPhotoList(true);
    setTimeout(() => setCopiedPhotoList(false), 2000);
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[520px] lg:w-[560px] bg-[#111318] border-l border-[#292D35] shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
      {/* Header */}
      <div className="px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:p-5 border-b border-[#292D35] bg-[#101216] flex items-center justify-between gap-2.5 sm:gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold font-mono text-[#C5A572] bg-[#C5A572]/15 px-2 py-0.5 rounded border border-[#C5A572]/30">
              {client.order_id}
            </span>
            <span
              className={`px-2 py-0.5 text-xs font-semibold rounded-md border ${statusInfo.badgeBg} ${statusInfo.badgeText} ${statusInfo.badgeBorder}`}
            >
              {statusInfo.label}
            </span>
          </div>
          <h2 className="text-base font-bold text-[#F2F1ED] truncate">{client.client_name}</h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsEditingClient(!isEditingClient)}
            className={`min-h-[44px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors flex items-center gap-1.5 ${
              isEditingClient
                ? 'bg-[#C5A572] text-[#0B0C0F] border-[#C5A572]'
                : 'bg-[#171A20] text-[#D8C49D] hover:bg-[#1D2027] border-[#C5A572]/40'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isEditingClient ? 'Tutup Edit' : 'Edit Data'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 sm:w-auto sm:h-auto flex items-center justify-center p-2 text-[#9296A0] hover:text-[#F2F1ED] hover:bg-[#171A20] rounded-xl transition-colors"
            aria-label="Tutup Panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-5 space-y-5">
        {/* Admin Review Banner: Pengajuan Edit Data dari Portal Klien */}
        {client.fg_workflow?.change_request?.status === 'pending' && (
          <div className="rounded-2xl bg-amber-950/35 border border-amber-500/45 p-4 space-y-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-200 font-bold text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Pengajuan Perubahan Data dari Klien</span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 text-[10px] font-bold uppercase">
                Perlu Crosscheck
              </span>
            </div>

            {client.fg_workflow.change_request.reason && (
              <div className="p-2.5 rounded-xl bg-black/30 border border-white/[0.08] text-amber-100/90">
                <span className="font-semibold text-amber-300">Alasan Klien: </span>
                {client.fg_workflow.change_request.reason}
              </div>
            )}

            <div className="space-y-1.5 bg-black/25 rounded-xl p-3 border border-white/[0.08]">
              {client.fg_workflow.change_request.proposed.photo_date && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9CA1AD]">Tanggal Foto</span>
                  <span className="font-semibold text-[#F6F1E6]">
                    <span className="line-through text-[#7E8596] mr-1.5">
                      {formatDateIndo(client.photo_date)}
                    </span>
                    &rarr; {formatDateIndo(client.fg_workflow.change_request.proposed.photo_date)}
                  </span>
                </div>
              )}
              {client.fg_workflow.change_request.proposed.session_time && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9CA1AD]">Jam Sesi</span>
                  <span className="font-semibold text-[#F6F1E6]">
                    <span className="line-through text-[#7E8596] mr-1.5">
                      {client.session_time}
                    </span>
                    &rarr; {client.fg_workflow.change_request.proposed.session_time}
                  </span>
                </div>
              )}
              {client.fg_workflow.change_request.proposed.campus && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9CA1AD]">Kampus</span>
                  <span className="font-semibold text-[#F6F1E6]">
                    <span className="line-through text-[#7E8596] mr-1.5">{client.campus}</span>
                    &rarr; {client.fg_workflow.change_request.proposed.campus}
                  </span>
                </div>
              )}
              {client.fg_workflow.change_request.proposed.photo_location !== undefined && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9CA1AD]">Lokasi / Spot</span>
                  <span className="font-semibold text-[#F6F1E6]">
                    <span className="line-through text-[#7E8596] mr-1.5">
                      {client.photo_location || '-'}
                    </span>
                    &rarr; {client.fg_workflow.change_request.proposed.photo_location || '-'}
                  </span>
                </div>
              )}
              {client.fg_workflow.change_request.proposed.package_name && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9CA1AD]">Paket</span>
                  <span className="font-semibold text-[#F6F1E6]">
                    <span className="line-through text-[#7E8596] mr-1.5">
                      {client.package_name}
                    </span>
                    &rarr; {client.fg_workflow.change_request.proposed.package_name}
                  </span>
                </div>
              )}
              {client.fg_workflow.change_request.proposed.notes !== undefined && (
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[#9CA1AD] shrink-0">Catatan</span>
                  <span className="font-semibold text-[#F6F1E6] text-right">
                    {client.fg_workflow.change_request.proposed.notes || '-'}
                  </span>
                </div>
              )}
            </div>

            <p className="text-[11px] text-amber-200/80 leading-relaxed">
              Jika disetujui (ACC) dan tanggal/kampus berubah, folder Google Drive klien (beserta JPG, Edited Photos, RAW, &amp; Announcement) akan otomatis dipindahkan ke path tanggal baru tanpa mengubah link Drive.
            </p>

            <input
              type="text"
              value={changeReqAdminNote}
              onChange={e => setChangeReqAdminNote(e.target.value)}
              placeholder="Catatan Admin / alasan penolakan (opsional)..."
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/[0.12] text-[#F2F1ED] text-xs focus:border-[#C5A572] outline-none"
            />

            <div className="grid grid-cols-2 gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  onApproveChangeRequest?.(client.id, changeReqAdminNote);
                  setChangeReqAdminNote('');
                }}
                className="min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Setujui (ACC)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onRejectChangeRequest?.(client.id, changeReqAdminNote);
                  setChangeReqAdminNote('');
                }}
                className="min-h-[42px] px-3 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-500/50 text-rose-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Tolak</span>
              </button>
            </div>
          </div>
        )}

        {/* Ringkasan Keputusan Pengajuan Perubahan Terakhir + Quick WA */}
        {client.fg_workflow?.change_request &&
          client.fg_workflow.change_request.status !== 'pending' && (
            <div
              className={`rounded-xl px-3.5 py-2.5 border text-xs flex items-center justify-between gap-2 ${
                client.fg_workflow.change_request.status === 'approved'
                  ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                  : 'bg-rose-950/30 border-rose-500/30 text-rose-200'
              }`}
            >
              <span className="truncate">
                {client.fg_workflow.change_request.status === 'approved'
                  ? 'Pengajuan perubahan klien terakhir: Disetujui (ACC)'
                  : 'Pengajuan perubahan klien terakhir: Ditolak'}
                {client.fg_workflow.change_request.admin_note
                  ? ` · ${client.fg_workflow.change_request.admin_note}`
                  : ''}
              </span>
              {client.phone && (
                <a
                  href={buildWhatsAppLink(
                    client.phone,
                    client.fg_workflow.change_request.status === 'approved'
                      ? `Halo Kak ${client.client_name}, pengajuan perubahan data sesi foto (${client.order_id}) sudah kami SETUJUI (ACC) ya Kak. Data terbaru sudah diperbarui di Client Portal.${
                          client.fg_workflow.change_request.admin_note
                            ? ` Catatan: ${client.fg_workflow.change_request.admin_note}`
                            : ''
                        }`
                      : `Halo Kak ${client.client_name}, mohon maaf pengajuan perubahan data sesi foto (${client.order_id}) belum dapat kami setujui.${
                          client.fg_workflow.change_request.admin_note
                            ? ` Alasan: ${client.fg_workflow.change_request.admin_note}.`
                            : ''
                        } Silakan balas chat ini agar kita cari solusi jadwal/paket terbaik ya Kak.`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 font-semibold underline hover:text-white"
                >
                  Kabari WA
                </a>
              )}
            </div>
          )}
        {/* ================================================================
            ADMIN EDIT CLIENT DATA FORM (Poin 4)
           ================================================================ */}
        {isEditingClient ? (
          <form
            onSubmit={handleSaveClientEdit}
            className="bg-[#171A20] border border-[#C5A572]/50 rounded-2xl p-4 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#292D35]">
              <span className="font-bold text-[#C5A572] uppercase tracking-wider flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Data Lengkap Klien</span>
              </span>
              <span className="font-mono text-[11px] text-[#666B76]">{client.order_id}</span>
            </div>

            {editError && (
              <div className="p-2.5 bg-rose-950/60 border border-rose-800 text-rose-300 rounded-lg text-xs">
                {editError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[#9296A0] font-semibold block">Nama Klien *</label>
                <input
                  type="text"
                  value={editForm.client_name}
                  onChange={e => setEditForm({ ...editForm, client_name: e.target.value })}
                  required
                  className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[#9296A0] font-semibold block">Nomor WhatsApp *</label>
                <input
                  type="tel"
                  value={editForm.phone}
                  onChange={e => setEditForm({ ...editForm, phone: e.target.value })}
                  required
                  className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] font-mono focus:outline-none focus:border-[#C5A572]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[#9296A0] font-semibold block">Nama Kampus *</label>
                <input
                  type="text"
                  value={editForm.campus}
                  onChange={e => setEditForm({ ...editForm, campus: e.target.value })}
                  required
                  className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[#9296A0] font-semibold block">Instagram</label>
                <input
                  type="text"
                  value={editForm.instagram}
                  onChange={e => setEditForm({ ...editForm, instagram: e.target.value })}
                  placeholder="@username"
                  className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[#9296A0] font-semibold block">Tanggal Sesi Foto</label>
                <input
                  type="date"
                  value={editForm.photo_date}
                  onChange={e => setEditForm({ ...editForm, photo_date: e.target.value })}
                  className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] font-mono focus:outline-none focus:border-[#C5A572]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[#9296A0] font-semibold block">Jam Sesi (WIB)</label>
                <SessionTimePicker
                  compact
                  value={editForm.session_time}
                  onChange={val => setEditForm({ ...editForm, session_time: val })}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[#9296A0] font-semibold block">Pemilihan Fotografer (FG)</label>
                <select
                  value={editForm.photographer}
                  onChange={e => setEditForm({ ...editForm, photographer: e.target.value })}
                  className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                >
                  {photographerOptions.map(fg => (
                    <option key={fg} value={fg}>
                      {fg}
                    </option>
                  ))}
                </select>
              </div>

              {editForm.photographer === 'Lainnya (Ketik Manual)' ? (
                <div className="space-y-1">
                  <label className="text-[#9296A0] font-semibold block">Nama FG Manual</label>
                  <input
                    type="text"
                    value={editForm.custom_photographer}
                    onChange={e => setEditForm({ ...editForm, custom_photographer: e.target.value })}
                    placeholder="Ketik nama FG..."
                    className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-[#9296A0] font-semibold block">Wilayah</label>
                  <select
                    value={editForm.region_id}
                    onChange={e =>
                      setEditForm({ ...editForm, region_id: e.target.value as Region })
                    }
                    className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                  >
                    <option value="malang">Malang</option>
                    <option value="surabaya">Surabaya</option>
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[#9296A0] font-semibold block">Paket</label>
                <select
                  value={editForm.package_id}
                  onChange={e => {
                    const pkg = packages.find(p => p.id === e.target.value);
                    setEditForm({
                      ...editForm,
                      package_id: e.target.value,
                      edit_quota: pkg ? pkg.edit_quota : editForm.edit_quota
                    });
                  }}
                  className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                >
                  {packages
                    .filter(p => p.region === editForm.region_id)
                    .map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatRupiah(p.price)})
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[#9296A0] font-semibold block">Kuota Edit (Foto)</label>
                <input
                  type="number"
                  min={1}
                  value={editForm.edit_quota}
                  onChange={e => setEditForm({ ...editForm, edit_quota: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] font-mono focus:outline-none focus:border-[#C5A572]"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[#9296A0] font-semibold block">
                  Status Tahapan (Koreksi Manual)
                </label>
                <select
                  value={editForm.status}
                  onChange={e =>
                    setEditForm({ ...editForm, status: e.target.value as BookingStatus })
                  }
                  className="w-full px-3 py-2 bg-[#111318] border border-[#C5A572]/50 rounded-lg text-[#F2F1ED] font-semibold focus:outline-none focus:border-[#C5A572]"
                >
                  <option value="confirmed">01 Booking Confirmed</option>
                  <option value="photo_session">02 Photo Session</option>
                  <option value="file_uploaded">03 Photo Gallery</option>
                  <option value="selection_pending">04 Photo Selection</option>
                  <option value="editing">05 Editing Process</option>
                  <option value="final_access">06 Final Access</option>
                  <option value="completed">07 Completed</option>
                  <option value="cancelled">Dibatalkan</option>
                </select>
                <p className="text-[11px] text-[#787D87]">
                  Gunakan ini bila perlu mengembalikan/mengubah tahap klien secara manual (mis. dari 06 Final Access kembali ke 05 Editing).
                </p>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[#9296A0] font-semibold block">Link Folder Google Drive</label>
                <input
                  type="url"
                  value={editForm.drive_folder_url}
                  onChange={e => setEditForm({ ...editForm, drive_folder_url: e.target.value })}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] font-mono focus:outline-none focus:border-[#C5A572]"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[#9296A0] font-semibold block">Catatan Klien</label>
                <textarea
                  rows={2}
                  value={editForm.notes}
                  onChange={e => setEditForm({ ...editForm, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#292D35]">
              <button
                type="button"
                onClick={() => setIsEditingClient(false)}
                className="px-4 py-2 rounded-lg text-[#9296A0] hover:text-[#F2F1ED] bg-[#111318] border border-[#292D35]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg font-bold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* ================================================================
                1. WORKFLOW PRODUKSI BERURUTAN
               ================================================================ */}
            <section className="bg-[#171A20] border border-[#292D35] rounded-2xl p-4 space-y-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-[#F2F1ED]">
                  Workflow Produksi Berurutan
                </h3>
                <p className="text-xs text-[#9296A0]">
                  Tahap saat ini:{' '}
                  <strong className="text-[#D8C49D]">{getStageDisplayName()}</strong>
                </p>
              </div>

              {/* STAGE 01: Booking Confirmed */}
              {client.status === 'confirmed' && (
                <div className="space-y-2.5 pt-1">
                  <a
                    href={buildWhatsAppLink(
                      client.phone,
                      renderMessageTemplate(messageTemplates.pelunasan_fg_reminder, {
                        client_name: client.client_name,
                        order_id: client.order_id,
                        campus: client.campus,
                        photo_date: formatDateIndo(client.photo_date),
                        session_time: client.session_time,
                        photo_location: client.photo_location,
                        photographer: client.photographer,
                        remaining_balance: formatRupiah(remainingBalance)
                      })
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-2.5 px-4 rounded-xl bg-[#111318] hover:bg-[#1D2027] border border-[#292D35] text-xs font-semibold text-[#F2F1ED] flex items-center justify-center gap-2 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#C5A572]" />
                    <span>Tagih Pelunasan & Info Tim FG (WhatsApp)</span>
                  </a>

                  {client.payment_status !== 'LUNAS' && (
                    <button
                      type="button"
                      onClick={() => setConfirmVerifyPelunasan(true)}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-950/40 hover:bg-emerald-950/70 border border-emerald-700/60 text-xs font-bold text-emerald-400 flex items-center justify-center gap-2 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Verifikasi Pelunasan (Tandai LUNAS & Buat Invoice)</span>
                    </button>
                  )}

                  <button
                    onClick={() =>
                      onUpdateClient(client.id, {
                        status: 'photo_session'
                      })
                    }
                    className="w-full py-3 px-4 rounded-xl bg-[#D8BC8B] hover:bg-[#C5A572] text-[#0B0C0F] text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-md"
                  >
                    <span>Mulai Sesi Foto (02 Photo Session)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* STAGE 02: Photo Session */}
              {client.status === 'photo_session' && (
                <div className="space-y-2.5 pt-1">
                  {client.payment_status !== 'LUNAS' && (
                    <button
                      type="button"
                      onClick={() => setConfirmVerifyPelunasan(true)}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-950/40 hover:bg-emerald-950/70 border border-emerald-700/60 text-xs font-bold text-emerald-400 flex items-center justify-center gap-2 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Verifikasi Pelunasan (Tandai LUNAS & Buat Invoice)</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      const deadline = new Date();
                      deadline.setDate(deadline.getDate() + 5);
                      onUpdateClient(client.id, {
                        status: 'file_uploaded',
                        file_uploaded: true,
                        selection_deadline: deadline.toISOString().split('T')[0]
                      });
                    }}
                    className="w-full py-3 px-4 rounded-xl bg-[#D8BC8B] hover:bg-[#C5A572] text-[#0B0C0F] text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-md"
                  >
                    <span>Sesi Foto Selesai → Masuk 03 Photo Gallery</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* STAGE 03: Photo Gallery (Tanpa tombol Unlock Drive — langsung aktif untuk klien) */}
              {client.status === 'file_uploaded' && (
                <div className="space-y-3 pt-1">
                  <div className="p-3 bg-[#111318] border border-[#292D35] rounded-xl text-xs text-[#9296A0] leading-relaxed">
                    Galeri sudah terbuka di <strong className="text-[#C5A572]">Portal Klien</strong>. Subfolder{' '}
                    <strong className="text-[#F2F1ED]">JPG, Edited Photos, & Announcement</strong> otomatis diatur{' '}
                    <strong className="text-[#F2F1ED]">View Only</strong>, sedangkan <strong className="text-emerald-400">RAW</strong> tetap{' '}
                    <strong className="text-emerald-400">Editor</strong>. Menunggu klien klik <strong>Choose Photos to Edit</strong>.
                  </div>

                  <button
                    onClick={() => {
                      const deadline = new Date();
                      deadline.setDate(deadline.getDate() + 10);
                      onUpdateClient(client.id, {
                        status: 'editing',
                        selection_submitted: true,
                        selected_photo_ids:
                          selectedPhotoCodes.length > 0
                            ? selectedPhotoCodes
                            : ['BST-0101', 'BST-0102', 'BST-0103', 'BST-0104', 'BST-0105'],
                        selected_photos_count:
                          selectedPhotoCodes.length > 0 ? selectedPhotoCodes.length : 5,
                        selection_submitted_at: new Date().toISOString().split('T')[0],
                        editing_deadline: deadline.toISOString().split('T')[0]
                      });
                    }}
                    className="w-full py-3 px-4 rounded-xl bg-[#111318] hover:bg-[#1D2027] border border-[#C5A572]/50 text-[#D8C49D] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Finalisasi Pilihan Klien → Masuk 05 Editing</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* STAGE 04: Photo Selection */}
              {(client.status === 'selection_pending' ||
                client.status === 'selection_submitted') && (
                <div className="space-y-3 pt-1">
                  <div className="p-3 bg-[#111318] border border-[#292D35] rounded-xl text-xs text-[#9296A0]">
                    {client.selection_submitted ? (
                      <span>
                        Klien telah mengirim pilihan foto favorit di{' '}
                        <strong className="text-[#C5A572]">Portal Klien</strong> (
                        <strong className="text-emerald-400 font-mono">
                          {selectedPhotoCodes.length} / {client.edit_quota}
                        </strong>{' '}
                        foto dipilih). Siap difinalisasi ke Editing.
                      </span>
                    ) : (
                      <span>
                        Menunggu klien memilih foto favorit di{' '}
                        <strong className="text-[#C5A572]">Portal Klien</strong> (
                        {selectedPhotoCodes.length} / {client.edit_quota} foto dipilih).
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      const deadline = new Date();
                      deadline.setDate(deadline.getDate() + 10);
                      onUpdateClient(client.id, {
                        status: 'editing',
                        selection_submitted: true,
                        selected_photo_ids:
                          selectedPhotoCodes.length > 0
                            ? selectedPhotoCodes
                            : ['BST-0101', 'BST-0102', 'BST-0103', 'BST-0104', 'BST-0105'],
                        selected_photos_count:
                          selectedPhotoCodes.length > 0 ? selectedPhotoCodes.length : 5,
                        selection_submitted_at: new Date().toISOString().split('T')[0],
                        editing_deadline: deadline.toISOString().split('T')[0]
                      });
                    }}
                    className="w-full py-3 px-4 rounded-xl bg-[#111318] hover:bg-[#1D2027] border border-[#C5A572]/50 text-[#D8C49D] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Finalisasi Pilihan Klien → Masuk 05 Editing</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* STAGE 05: Editing */}
              {client.status === 'editing' && (
                <div className="space-y-3 pt-1">
                  <div className="p-3.5 bg-[#111318] border border-[#292D35] rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#9296A0]">
                        Daftar Kode Foto Pilihan Klien ({sortedPhotoCodes.length} Foto):
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyPhotoList}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors flex items-center gap-1.5 shrink-0 ${
                          copiedPhotoList
                            ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60'
                            : 'bg-[#171A20] hover:bg-[#1D2027] text-[#D8C49D] border-[#C5A572]/40'
                        }`}
                        title="Salin daftar foto terurut untuk dikirim ke editor"
                      >
                        {copiedPhotoList ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3 text-[#C5A572]" />
                        )}
                        <span>{copiedPhotoList ? 'Tersalin!' : 'Salin'}</span>
                      </button>
                    </div>

                    <div className="p-2.5 bg-[#171A20] border border-[#292D35]/70 rounded-lg text-[11px] font-mono text-[#D8C49D] space-y-1">
                      <div className="text-[#9296A0]">
                        Tgl penyerahan list:{' '}
                        <span className="text-[#F2F1ED] font-semibold">
                          {formatDayMonthIndo(client.selection_submitted_at || client.updated_at)}
                        </span>
                      </div>
                      <ol className="space-y-0.5 pt-1 text-[#F2F1ED]">
                        {sortedPhotoCodes.map((code, idx) => (
                          <li key={`${code}-${idx}`} className="flex items-center gap-2">
                            <span className="text-[#666B76] w-5 text-right">{idx + 1}.</span>
                            <span className="text-[#C5A572] font-bold">
                              {extractLastThreeDigits(code)}
                            </span>
                            <span className="text-[10px] text-[#666B76]">({code})</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Yakin hasil editing untuk ${client.client_name} sudah selesai diunggah dan ingin membuka 06 Final Access?`
                        )
                      ) {
                        onFinishEditingAndOpenFinalAccess(client.id);
                      }
                    }}
                    className="w-full py-3 px-4 rounded-xl bg-[#D8BC8B] hover:bg-[#C5A572] text-[#0B0C0F] text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-md"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>EDITING SELESAI & BUKA FINAL ACCESS</span>
                  </button>
                </div>
              )}

              {/* STAGE 06: Final Access */}
              {client.status === 'final_access' && (
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Tandai proyek ${client.client_name} sebagai 07 Completed (Selesai)?`
                        )
                      ) {
                        onUpdateClient(client.id, {
                          status: 'completed'
                        });
                      }
                    }}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B0C0F] text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-md"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Tandai Selesai (07 Completed)</span>
                  </button>
                </div>
              )}

              {/* STAGE 07: Completed */}
              {client.status === 'completed' && (
                <div className="p-4 bg-emerald-950/30 border border-emerald-700/50 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>07 Completed — Seluruh Tahap Selesai</span>
                  </div>
                  {client.feedback_rating ? (
                    <div className="pt-1 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-1 text-[#C5A572]">
                          {Array.from({ length: client.feedback_rating }).map((_, idx) => (
                            <Star key={idx} className="w-3.5 h-3.5 fill-[#C5A572] text-[#C5A572]" />
                          ))}
                          <span className="ml-1 font-mono font-bold">
                            ({client.feedback_rating}/5)
                          </span>
                        </div>
                        <span className="px-2 py-0.5 text-[10px] font-mono bg-[#C5A572]/15 text-[#D8C49D] border border-[#C5A572]/30 rounded">
                          Vendor & FG:{' '}
                          {client.photographer?.trim() && client.photographer !== 'Belum Ditugaskan'
                            ? client.photographer
                            : 'Belum Diisi'}
                        </span>
                      </div>
                      {client.feedback_comment && (
                        <p className="text-[#9296A0] italic">"{client.feedback_comment}"</p>
                      )}
                    </div>
                  ) : client.feedback_comment ? (
                    <div className="pt-1 space-y-1 text-xs">
                      <span className="text-[11px] text-[#9296A0] block">
                        Komentar saran tanpa rating bintang:
                      </span>
                      <p className="text-[#F2F1ED] italic">"{client.feedback_comment}"</p>
                    </div>
                  ) : client.feedback_skipped ? (
                    <p className="text-xs text-[#9296A0]">
                      Klien memilih melewati pengisian rating & ulasan (Opsional).
                    </p>
                  ) : (
                    <p className="text-xs text-[#9296A0]">
                      Belum ada ulasan dari klien (pengisian rating bersifat opsional).
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Quick Assign FG Banner if empty */}
            {(!client.photographer ||
              client.photographer.trim() === '' ||
              client.photographer === 'Belum Ditugaskan') && (
              <section className="bg-amber-950/25 border border-amber-700/50 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Fotografer (FG) Belum Diisi</span>
                  </span>
                  <span className="text-[10px] font-mono text-amber-400/80 uppercase">
                    Need Attention
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={quickFg}
                    onChange={e => setQuickFg(e.target.value)}
                    className="flex-1 px-3 py-2 bg-[#111318] border border-[#292D35] rounded-lg text-xs text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                  >
                    <option value="">-- Pilih Nama Fotografer --</option>
                    {sortedPhotographers.map(fg => (
                      <option key={fg} value={fg}>
                        {fg}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!quickFg}
                    onClick={() => {
                      if (!quickFg) return;
                      onUpdateClient(client.id, { photographer: quickFg });
                      setQuickFg('');
                    }}
                    className="px-3.5 py-2 text-xs font-bold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] disabled:opacity-40 rounded-lg transition-colors shrink-0"
                  >
                    Simpan FG
                  </button>
                </div>
              </section>
            )}

            {onMarkRawComplete && onCheckRawNow && (
              <FgWorkflowSection
                client={client}
                photographerProfiles={photographerProfiles}
                isDriveConnected={isDriveConnected}
                onMarkRawComplete={onMarkRawComplete}
                onCheckRawNow={onCheckRawNow}
              />
            )}

            {/* 2. Client Profile & Fast Actions */}
            <section className="bg-[#171A20] border border-[#292D35] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[#C5A572] uppercase tracking-wider flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  <span>Profil Klien & Kontak</span>
                </h3>
                <button
                  type="button"
                  onClick={handleCopyPhotographerChat}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors flex items-center gap-1.5 shrink-0 ${
                    copiedBrief
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60'
                      : 'bg-[#1D2027] hover:bg-[#252932] text-[#D8C49D] border-[#C5A572]/35'
                  }`}
                  title="Salin data klien & format chat WhatsApp untuk fotografer"
                >
                  {copiedBrief ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#C5A572]" />
                  )}
                  <span>{copiedBrief ? 'Tersalin!' : 'Salin Format Chat'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[#666B76] block">Kampus</span>
                  <span className="text-[#F2F1ED] font-medium">{client.campus}</span>
                </div>
                <div>
                  <span className="text-[#666B76] block">Wilayah Operasional</span>
                  <span className="text-[#F2F1ED] font-medium uppercase font-mono">
                    {client.region_id}
                  </span>
                </div>
                <div>
                  <span className="text-[#666B76] block">WhatsApp</span>
                  <a
                    href={buildWhatsAppLink(
                      client.phone,
                      `Halo Kak ${client.client_name}, salam dari Bestari Graduation terkait sesi wisuda #${client.order_id}...`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-400 hover:underline flex items-center gap-1 font-mono mt-0.5"
                  >
                    <Phone className="w-3 h-3" />
                    <span>{client.phone}</span>
                  </a>
                </div>
                <div>
                  <span className="text-[#666B76] block">Instagram</span>
                  <span className="text-[#9296A0] font-mono">{client.instagram || '-'}</span>
                </div>
              </div>
            </section>

            {/* 3. Booking Details */}
            <section className="bg-[#171A20] border border-[#292D35] rounded-xl p-4 space-y-3">
              <h3 className="text-xs font-bold text-[#C5A572] uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                <span>Detail Jadwal & Paket</span>
              </h3>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[#666B76] block">Tanggal Booking</span>
                  <span className="text-[#F2F1ED] font-mono">
                    {formatDateIndo(client.booking_date)}
                  </span>
                </div>
                <div>
                  <span className="text-[#666B76] block">Tanggal Sesi Foto</span>
                  <span className="text-[#F2F1ED] font-bold font-mono text-emerald-400">
                    {formatDateIndo(client.photo_date)}
                  </span>
                </div>
                <div>
                  <span className="text-[#666B76] block">Jam Sesi</span>
                  <span className="text-[#F2F1ED] font-mono">{client.session_time} WIB</span>
                </div>
                <div>
                  <span className="text-[#666B76] block">Fotografer (FG)</span>
                  <span
                    className={`font-semibold ${
                      client.photographer?.trim() && client.photographer !== 'Belum Ditugaskan'
                        ? 'text-[#F2F1ED]'
                        : 'text-amber-300 italic'
                    }`}
                  >
                    {client.photographer?.trim() && client.photographer !== 'Belum Ditugaskan'
                      ? client.photographer
                      : 'Belum Diisi'}
                  </span>
                </div>
                <div>
                  <span className="text-[#666B76] block">Nama Paket</span>
                  <span className="text-[#C5A572] font-semibold">{client.package_name}</span>
                </div>
                <div>
                  <span className="text-[#666B76] block">Kuota Edit Termasuk</span>
                  <span className="text-[#F2F1ED] font-mono">{client.edit_quota} Foto</span>
                </div>
              </div>

              {/* Pengaturan Multi-Sesi & FG per Sesi (1 ID & 1 PIN, Google Calendar terpisah per FG) */}
              {(() => {
                const syncSessionsToClient = (nextSessions: ClientSessionItem[]) => {
                  const assignedFgs = Array.from(
                    new Set(
                      nextSessions
                        .map(s => (s.photographer || '').trim())
                        .filter(fg => fg && fg !== 'Belum Ditugaskan')
                    )
                  );
                  const summaryFg = assignedFgs.length > 0 ? assignedFgs.join(' & ') : 'Belum Ditugaskan';
                  const summaryTime = nextSessions.map(s => s.session_time).filter(Boolean).join(' & ');
                  const summaryPkg = nextSessions.map(s => s.package_name).filter(Boolean).join(' + ');
                  const summaryQuota = nextSessions.reduce((sum, s) => sum + (s.edit_quota || 0), 0);
                  onUpdateClient(client.id, {
                    sessions: nextSessions.length > 1 ? nextSessions : undefined,
                    photographer: summaryFg,
                    session_time: summaryTime || client.session_time,
                    package_name: summaryPkg || client.package_name,
                    edit_quota: summaryQuota > 0 ? summaryQuota : client.edit_quota
                  });
                };

                const handleAddSecondSession = () => {
                  const baseSessions: ClientSessionItem[] =
                    Array.isArray(client.sessions) && client.sessions.length > 0
                      ? client.sessions
                      : [
                          {
                            id: 's1',
                            session_no: 1,
                            package_id: client.package_id,
                            package_name: client.package_name,
                            package_price: client.package_price,
                            edit_quota: client.edit_quota,
                            selected_addons: client.selected_addons || [],
                            session_time: client.session_time || '08:30 - 10:00',
                            photo_location: client.photo_location || '',
                            photographer: client.photographer || 'Belum Ditugaskan',
                            notes: client.notes || '',
                            file_uploaded: client.file_uploaded
                          }
                        ];
                  const nextNo = baseSessions.length + 1;
                  const defaultPkg =
                    packages.find(p => p.region === client.region_id && p.is_active) || packages[0];
                  const newSession: ClientSessionItem = {
                    id: `s${nextNo}`,
                    session_no: nextNo,
                    package_id: defaultPkg?.id || client.package_id,
                    package_name: defaultPkg?.name || client.package_name,
                    package_price: defaultPkg?.price || 0,
                    edit_quota: defaultPkg?.edit_quota || 15,
                    session_time: '11:00 - 12:30',
                    photo_location: client.photo_location || '',
                    photographer: 'Belum Ditugaskan',
                    notes: '',
                    file_uploaded: false
                  };
                  const nextList = [...baseSessions, newSession];
                  const addedPrice = newSession.package_price || 0;
                  const assignedFgs = Array.from(
                    new Set(
                      nextList
                        .map(s => (s.photographer || '').trim())
                        .filter(fg => fg && fg !== 'Belum Ditugaskan')
                    )
                  );
                  onUpdateClient(client.id, {
                    sessions: nextList,
                    photographer: assignedFgs.length > 0 ? assignedFgs.join(' & ') : 'Belum Ditugaskan',
                    session_time: nextList.map(s => s.session_time).join(' & '),
                    package_name: nextList.map(s => s.package_name).join(' + '),
                    edit_quota: nextList.reduce((sum, s) => sum + (s.edit_quota || 0), 0),
                    total_price: (client.total_price || client.package_price) + addedPrice
                  });
                };

                const hasMulti = Array.isArray(client.sessions) && client.sessions.length > 1;
                const fgChoices = [
                  'Belum Ditugaskan',
                  ...sortedPhotographers.filter(p => p && p !== 'Belum Ditugaskan' && p !== 'Lainnya (Ketik Manual)')
                ];

                return (
                  <div className="pt-3 mt-1 border-t border-white/[0.08] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#D9B878]">
                        {hasMulti
                          ? `Jadwal Multi-Sesi (${client.sessions!.length} Sesi · FG & Calendar Terpisah)`
                          : 'Punya Sesi Tambahan di Hari yang Sama?'}
                      </span>
                      <button
                        type="button"
                        onClick={handleAddSecondSession}
                        className="px-2.5 py-1 rounded-lg bg-[#D9B878]/15 hover:bg-[#D9B878]/25 border border-[#D9B878]/40 text-[11px] font-semibold text-[#EBCF98] cursor-pointer whitespace-nowrap"
                      >
                        + Tambah Sesi
                      </button>
                    </div>

                    {hasMulti && (
                      <div className="space-y-2">
                        {client.sessions!.map((s, idx) => (
                          <div
                            key={s.id}
                            className="p-3 rounded-xl bg-[#111318] border border-white/[0.1] space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="px-2 py-0.5 rounded-full bg-[#D9B878]/20 border border-[#D9B878]/40 text-[10.5px] font-bold text-[#EBCF98]">
                                  Sesi {s.session_no}
                                </span>
                                <span className="text-xs font-semibold text-[#F2F1ED] truncate">
                                  {s.package_name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {s.drive_jpg_subfolder_url && (
                                  <a
                                    href={s.drive_jpg_subfolder_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[10.5px] font-semibold text-sky-300 hover:underline"
                                  >
                                    JPG {s.session_no}
                                  </a>
                                )}
                                {s.drive_raw_subfolder_url && (
                                  <a
                                    href={s.drive_raw_subfolder_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[10.5px] font-semibold text-emerald-300 hover:underline"
                                  >
                                    RAW {s.session_no}
                                  </a>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              <div className="space-y-1">
                                <label className="text-[10px] font-semibold text-[#9296A0] uppercase block">
                                  FG Sesi {s.session_no} (Undangan Calendar Terpisah)
                                </label>
                                <select
                                  value={s.photographer || 'Belum Ditugaskan'}
                                  onChange={e => {
                                    const next = client.sessions!.map((item, i) =>
                                      i === idx ? { ...item, photographer: e.target.value } : item
                                    );
                                    syncSessionsToClient(next);
                                  }}
                                  className="w-full h-9 px-2.5 rounded-lg bg-[#171A20] border border-[#292D35] text-xs text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                                >
                                  {!fgChoices.includes(s.photographer || 'Belum Ditugaskan') && s.photographer && (
                                    <option value={s.photographer}>{s.photographer}</option>
                                  )}
                                  {fgChoices.map(fg => (
                                    <option key={fg} value={fg}>
                                      {fg}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="space-y-1">
                                <label className="text-[10px] font-semibold text-[#9296A0] uppercase block">
                                  Jam Sesi {s.session_no} (WIB)
                                </label>
                                <SessionTimePicker
                                  compact
                                  value={s.session_time}
                                  onChange={val => {
                                    const next = client.sessions!.map((item, i) =>
                                      i === idx ? { ...item, session_time: val } : item
                                    );
                                    syncSessionsToClient(next);
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>

            {/* 4. Payment Summary */}
            <section className="bg-[#171A20] border border-[#292D35] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#C5A572] uppercase tracking-wider flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>Status Pembayaran</span>
                </h3>
                <span
                  className={`px-2 py-0.5 text-xs font-bold rounded border ${paymentBadge.badgeBg} ${paymentBadge.badgeText} ${paymentBadge.badgeBorder}`}
                >
                  {paymentBadge.label}
                </span>
              </div>

              <div className="p-3 bg-[#1D2027] rounded-lg grid grid-cols-3 gap-2 text-center text-xs">
                <div>
                  <span className="text-[10px] text-[#666B76] uppercase">Total Tagihan</span>
                  <span className="font-bold text-[#F2F1ED] block mt-0.5 font-tabular">
                    {formatRupiah(targetTotal)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#666B76] uppercase">Terverifikasi</span>
                  <span className="font-bold text-emerald-400 block mt-0.5 font-tabular">
                    {formatRupiah(client.paid_amount)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#666B76] uppercase">Sisa Tagihan</span>
                  <span
                    className={`font-bold block mt-0.5 font-tabular ${
                      remainingBalance > 0 ? 'text-amber-400' : 'text-[#666B76]'
                    }`}
                  >
                    {formatRupiah(remainingBalance)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] text-[#9296A0] font-semibold block">
                  Riwayat Pembayaran Klien ({clientTransactions.length}):
                </span>
                {clientTransactions.length === 0 ? (
                  <p className="text-[11px] text-[#666B76]">Belum ada data pembayaran tercatat.</p>
                ) : (
                  <div className="space-y-1.5">
                    {clientTransactions.map(tx => (
                      <div
                        key={tx.id}
                        className="p-2 bg-[#1D2027] border border-[#292D35] rounded text-xs flex items-center justify-between"
                      >
                        <div>
                          <span className="font-semibold text-[#F2F1ED]">{tx.type}</span>
                          <span className="text-[10px] text-[#666B76] ml-2 font-mono">
                            {formatDateIndo(tx.date)}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-emerald-400">
                          {formatRupiah(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {confirmVerifyPelunasan &&
                createPortal(
                  <div
                    className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
                    onMouseDown={e => {
                      if (e.target === e.currentTarget && !isVerifyingPelunasan) setConfirmVerifyPelunasan(false);
                    }}
                  >
                    <div className="w-full max-w-md p-6 rounded-2xl bg-[#12151B] border border-[#C5A572]/50 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] space-y-4 text-xs">
                      <div className="flex items-center gap-3">
                        <span className="flex items-center justify-center w-10 h-10 rounded-full bg-[#C5A572]/15 border border-[#C5A572]/40">
                          <CloudUpload className="w-5 h-5 text-[#E3C58B]" />
                        </span>
                        <div className="font-bold text-sm text-[#F2F1ED] leading-snug">
                          Konfirmasi Pelunasan & Kirim Invoice
                        </div>
                      </div>
                      <p className="text-[#B4B8C2] leading-relaxed">
                        Status pembayaran <strong className="text-[#F2F1ED]">{client.client_name}</strong>{' '}
                        akan diubah ke <strong className="text-emerald-400">LUNAS</strong>, Invoice PDF{' '}
                        <span className="font-mono text-[#E3C58B]">{buildInvoiceNumber(client)}</span>{' '}
                        akan dibuat otomatis{' '}
                        {isDriveConnected
                          ? 'dan langsung dikirim ke folder Google Drive klien.'
                          : '(siap diunduh atau dikirim ke Drive setelah login Google Drive).'}
                      </p>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isVerifyingPelunasan}
                          onClick={() => setConfirmVerifyPelunasan(false)}
                          className="px-4 py-2 rounded-lg text-[#C9CCD3] bg-[#1D2027] border border-[#3A3F4A] hover:bg-[#252A33]"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={isVerifyingPelunasan}
                          onClick={handleConfirmVerifyPelunasan}
                          className="px-4 py-2 rounded-lg font-extrabold text-[#1A1308] bg-[#E3C58B] hover:bg-[#F1DBAA] flex items-center gap-1.5 disabled:opacity-70"
                        >
                          {isVerifyingPelunasan ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>{isVerifyingPelunasan ? 'Memproses...' : 'Ya, Verifikasi LUNAS'}</span>
                        </button>
                      </div>
                    </div>
                  </div>,
                  document.body
                )}

              {pelunasanFeedback &&
                createPortal(
                  <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-2rem)] max-w-md px-4 py-3 rounded-xl bg-[#12151B] border border-emerald-500/50 shadow-2xl text-xs text-[#F2F1ED] flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
                    <span className="leading-relaxed">{pelunasanFeedback}</span>
                  </div>,
                  document.body
                )}

              {remainingBalance > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmVerifyPelunasan(true)}
                    className="py-2 px-3 text-xs font-bold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] rounded-lg transition-colors flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verifikasi Pelunasan (LUNAS)</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenNewTransactionModal}
                    className="py-2 px-3 text-xs font-semibold text-emerald-300 bg-emerald-950/40 hover:bg-emerald-950/70 border border-emerald-800/40 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    <span>Catat Cicilan Manual</span>
                  </button>
                </div>
              )}

              {/* Invoice Pelunasan & Google Drive Sync Card */}
              {(client.payment_status === 'LUNAS' || client.invoice_number) && (
                <div className="p-3 bg-[#111318] border border-[#C5A572]/35 rounded-xl space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#9296A0] block">
                        Invoice Pelunasan Resmi
                      </span>
                      <span className="font-mono font-bold text-[#D8C49D]">
                        {buildInvoiceNumber(client)}
                      </span>
                    </div>

                    {client.invoice_drive_status === 'uploaded' ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 text-[10px] font-bold">
                        Terkirim ke Drive
                      </span>
                    ) : client.invoice_drive_status === 'error' ? (
                      <span className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-700/50 text-amber-300 text-[10px] font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Perlu Cek Drive</span>
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-[#1D2027] border border-[#292D35] text-[#9296A0] text-[10px] font-semibold">
                        Siap Kirim ke Drive
                      </span>
                    )}
                  </div>

                  {client.invoice_drive_error && client.invoice_drive_status === 'error' && (
                    <p className="text-[11px] text-amber-300/90 leading-relaxed">
                      {client.invoice_drive_error}
                    </p>
                  )}

                  {confirmSendDrive && (
                    <div className="p-2.5 rounded-lg bg-[#171A20] border border-[#C5A572]/40 space-y-2">
                      <p className="text-[11px] text-[#9296A0]">
                        Unggah Invoice PDF ke folder Google Drive{' '}
                        <strong className="text-[#F2F1ED]">{client.client_name}</strong>?
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={isSendingDrive}
                          onClick={() => setConfirmSendDrive(false)}
                          className="px-2.5 py-1 rounded bg-[#111318] border border-[#292D35] text-[#9296A0]"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={isSendingDrive}
                          onClick={handleConfirmSendDriveOnly}
                          className="px-2.5 py-1 rounded font-bold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] flex items-center gap-1"
                        >
                          {isSendingDrive && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>Kirim Sekarang</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onOpenInvoicePreview(client)}
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-[#F2F1ED] bg-[#1D2027] hover:bg-[#252932] border border-[#292D35] rounded-lg flex items-center gap-1"
                    >
                      <FileText className="w-3 h-3 text-[#C5A572]" />
                      <span>Lihat Invoice</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => downloadInvoicePdf(client, transactions, addons)}
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-[#D8C49D] bg-[#1D2027] hover:bg-[#252932] border border-[#C5A572]/30 rounded-lg flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>Unduh PDF</span>
                    </button>

                    {client.invoice_drive_file_url ? (
                      <a
                        href={client.invoice_drive_file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 bg-emerald-950/50 hover:bg-emerald-950 border border-emerald-700/50 rounded-lg flex items-center gap-1"
                      >
                        <span>Buka di Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmSendDrive(true)}
                        className="px-2.5 py-1.5 text-[11px] font-bold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] rounded-lg flex items-center gap-1"
                      >
                        <CloudUpload className="w-3 h-3" />
                        <span>Kirim ke Drive</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* 5. Drive & Portal Access */}
            <section className="bg-[#171A20] border border-[#292D35] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[#C5A572] uppercase tracking-wider flex items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Akses Google Drive & Client Portal</span>
                </h3>
                {!isPlaceholderDriveFolder(client.drive_folder_url) && (
                  <span className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 text-[10px] font-bold">
                    Folder Drive Aktif
                  </span>
                )}
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 bg-[#1D2027] rounded-lg space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[#666B76] block text-[10px] uppercase">
                        Struktur Path Main Drive
                      </span>
                      <span className="font-mono text-[#D8C49D] text-[11px] break-all block mt-0.5">
                        {client.drive_folder_path || buildClientDrivePathParts(client).fullPath}
                      </span>
                    </div>
                    <a
                      href={client.drive_folder_url || 'https://drive.google.com'}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 text-xs font-medium text-[#C5A572] bg-[#C5A572]/15 hover:bg-[#C5A572]/25 border border-[#C5A572]/30 rounded-lg flex items-center gap-1 shrink-0"
                    >
                      <span>Buka Drive</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  {/* 4 Subfolder Status / Direct Links */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1 border-t border-[#292D35]/70 text-[10px]">
                    {client.drive_jpg_folder_url ? (
                      <a
                        href={client.drive_jpg_folder_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded bg-[#111318] hover:bg-[#252932] border border-[#292D35] text-[#F2F1ED] flex items-center justify-between gap-1 truncate"
                      >
                        <span className="truncate font-semibold">JPG</span>
                        <ExternalLink className="w-2.5 h-2.5 text-[#C5A572] shrink-0" />
                      </a>
                    ) : (
                      <div className="px-2 py-1 rounded bg-[#111318]/70 border border-[#292D35]/60 text-[#9296A0] truncate">
                        JPG (FG)
                      </div>
                    )}

                    {client.drive_edited_folder_url ? (
                      <a
                        href={client.drive_edited_folder_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded bg-[#111318] hover:bg-[#252932] border border-[#292D35] text-[#F2F1ED] flex items-center justify-between gap-1 truncate"
                      >
                        <span className="truncate font-semibold">Edited Photos</span>
                        <ExternalLink className="w-2.5 h-2.5 text-[#C5A572] shrink-0" />
                      </a>
                    ) : (
                      <div className="px-2 py-1 rounded bg-[#111318]/70 border border-[#292D35]/60 text-[#9296A0] truncate">
                        Edited Photos
                      </div>
                    )}

                    {client.drive_announcement_folder_url ? (
                      <a
                        href={client.drive_announcement_folder_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded bg-[#111318] hover:bg-[#252932] border border-[#292D35] text-[#F2F1ED] flex items-center justify-between gap-1 truncate"
                      >
                        <span className="truncate font-semibold">
                          Announcement
                          {typeof client.drive_announcement_mirrored_count === 'number'
                            ? ` (${client.drive_announcement_mirrored_count})`
                            : ''}
                        </span>
                        <ExternalLink className="w-2.5 h-2.5 text-[#C5A572] shrink-0" />
                      </a>
                    ) : (
                      <div className="px-2 py-1 rounded bg-[#111318]/70 border border-[#292D35]/60 text-[#9296A0] truncate">
                        Announcement
                      </div>
                    )}

                    {client.drive_raw_folder_url ? (
                      <a
                        href={client.drive_raw_folder_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded bg-emerald-950/40 hover:bg-emerald-950/70 border border-emerald-700/50 text-emerald-300 flex items-center justify-between gap-1 truncate"
                        title="Subfolder RAW (Editor — untuk upload file RAW tim FG)"
                      >
                        <span className="truncate font-semibold">RAW</span>
                        <ExternalLink className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                      </a>
                    ) : (
                      <div className="px-2 py-1 rounded bg-[#111318]/70 border border-[#292D35]/60 text-[#9296A0] truncate">
                        RAW (FG)
                      </div>
                    )}
                  </div>
                </div>

                {/* Portal ID & PIN */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 bg-[#1D2027] rounded-lg">
                    <span className="text-[#666B76] block text-[10px] uppercase">
                      ID Klien Portal (3 Digit)
                    </span>
                    <span className="font-mono text-base font-extrabold text-[#C5A572]">
                      {client.client_id_display || client.order_id.substring(3, 6)}
                    </span>
                  </div>

                  <div className="p-3 bg-[#1D2027] rounded-lg flex items-center justify-between">
                    <div>
                      <span className="text-[#666B76] block text-[10px] uppercase">
                        PIN Akses (DDMM)
                      </span>
                      <span className="font-mono text-base font-bold text-emerald-400">
                        {client.portal_pin_display || '1201'}
                      </span>
                    </div>
                    <button
                      onClick={handleCopyPin}
                      className="px-2 py-1 text-xs font-medium text-[#9296A0] hover:text-[#F2F1ED] bg-[#252932] rounded-lg flex items-center gap-1"
                    >
                      {copiedPin ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedPin ? 'Tersalin' : 'Salin'}</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 flex items-center gap-2">
                  <button
                    onClick={handleCopyLink}
                    className="flex-1 py-2 px-3 text-xs font-medium text-[#F2F1ED] bg-[#1D2027] hover:bg-[#252932] border border-[#292D35] rounded-lg transition-colors flex items-center justify-center gap-1.5"
                  >
                    {copiedLink ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#C5A572]" />
                    )}
                    <span>{copiedLink ? 'Link Berhasil Disalin' : 'Salin Link Portal'}</span>
                  </button>

                  <button
                    onClick={() => onOpenClientPortalPreview(client.id)}
                    className="py-2 px-3 text-xs font-semibold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                    title="Langsung buka Portal Klien tanpa perlu memasukkan ID & PIN"
                  >
                    <span>Buka Portal</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </section>

            {/* 6. Notes */}
            <section className="bg-[#171A20] border border-[#292D35] rounded-xl p-4 space-y-2">
              <h3 className="text-xs font-bold text-[#C5A572] uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>Catatan Khusus Klien</span>
              </h3>
              <p className="text-xs text-[#9296A0] leading-relaxed italic bg-[#1D2027] p-2.5 rounded-lg border border-[#292D35]/50">
                {client.notes || 'Tidak ada catatan khusus.'}
              </p>
            </section>

            {/* 7. Delete Client Zone */}
            <section className="bg-rose-950/20 border border-rose-900/40 rounded-xl p-4 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-rose-300 block">Hapus Data Klien</span>
                <span className="text-[11px] text-[#9296A0] block">
                  Menghapus klien ini secara permanen dari Main Database.
                </span>
              </div>

              {confirmDeleteClient ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onDeleteClient(client.id)}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteClient(false)}
                    className="px-3 py-1.5 text-xs font-medium text-[#9296A0] bg-[#171A20] border border-[#292D35] rounded-lg transition-colors"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteClient(true)}
                  className="px-3 py-2 text-xs font-bold text-rose-400 hover:text-white bg-rose-950/60 hover:bg-rose-600 border border-rose-800/60 rounded-xl transition-colors flex items-center gap-1.5 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Klien</span>
                </button>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
