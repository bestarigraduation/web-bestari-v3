import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  TrendingUp,
  AlertCircle,
  Plus,
  CheckCircle2,
  Send,
  Download,
  Users,
  Wallet,
  ChevronDown,
  ChevronUp,
  Trash2,
  X,
  Clock
} from 'lucide-react';
import {
  Transaction,
  ClientBooking,
  PhotographerProfiles,
  FreelancePayoutItem,
  BookingStatus
} from '../../types';
import { formatRupiah, formatDateIndo, buildWhatsAppLink } from '../../utils/formatters';
import { CountUp } from '../common/CountUp';
import { findOrphanTransactions } from '../../utils/transactions';
import {
  buildFreelanceFinanceSummary,
  formatDurationIndo,
  type FreelanceFgLedger
} from '../../utils/freelanceFinance';

interface FinanceViewProps {
  transactions: Transaction[];
  clients: ClientBooking[];
  photographers?: string[];
  photographerProfiles?: PhotographerProfiles;
  selectedYear: number;
  onOpenNewTransactionModal: () => void;
  onRemoveOrphanTransactions?: () => number;
  onAddFreelancePayout?: (
    fgName: string,
    payout: Omit<FreelancePayoutItem, 'id' | 'created_at'>
  ) => void;
  onDeleteFreelancePayout?: (fgName: string, payoutId: string) => void;
}

const STATUS_SHORT_LABEL: Record<BookingStatus, string> = {
  confirmed: '01 Confirmed',
  photo_session: '02 Photo Session',
  file_uploaded: '03 Photo Gallery',
  selection_pending: '03 Photo Gallery',
  selection_submitted: '04 Selection',
  editing: '05 Editing',
  final_access: '06 Final Access',
  completed: '07 Completed',
  cancelled: 'Dibatalkan'
};

const PAYOUT_METHODS = [
  'Transfer SeaBank',
  'Transfer BCA',
  'Transfer Mandiri',
  'Transfer BRI',
  'Transfer BNI',
  'QRIS / E-Wallet',
  'Cash'
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const FinanceView: React.FC<FinanceViewProps> = ({
  transactions,
  clients,
  photographers = [],
  photographerProfiles = {},
  selectedYear,
  onOpenNewTransactionModal,
  onRemoveOrphanTransactions,
  onAddFreelancePayout,
  onDeleteFreelancePayout
}) => {
  const [filterType, setFilterType] = useState<string>('all');
  const [confirmOrphanCleanup, setConfirmOrphanCleanup] = useState(false);
  const orphanTransactions = findOrphanTransactions(transactions, clients);
  const orphanTotal = orphanTransactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const [activeTab, setActiveTab] = useState<'transactions' | 'outstanding' | 'freelance'>(
    'transactions'
  );
  const [expandedFgKey, setExpandedFgKey] = useState<string | null>(null);
  const [payoutTarget, setPayoutTarget] = useState<FreelanceFgLedger | null>(null);
  const [payoutAmount, setPayoutAmount] = useState<string>('');
  const [payoutDate, setPayoutDate] = useState<string>(getTodayIso());
  const [payoutMethod, setPayoutMethod] = useState<string>(PAYOUT_METHODS[0]);
  const [payoutNotes, setPayoutNotes] = useState<string>('');
  const [payoutError, setPayoutError] = useState<string | null>(null);

  // Filter clients by selected year
  const yearClients = clients.filter(c => c.booking_year === selectedYear);

  // Metrics
  const bookingRevenue = yearClients.reduce(
    (sum, c) => sum + (c.total_price || c.package_price),
    0
  );

  // Cash Received: ONLY verified transactions
  const verifiedTransactions = transactions.filter(t => t.status === 'verified');
  const cashReceived = verifiedTransactions.reduce((sum, t) => sum + t.amount, 0);

  // Outstanding
  const outstandingAmount = Math.max(0, bookingRevenue - cashReceived);

  // Freelance Finance Summary (sesi mulai status 03 Photo Gallery ke atas)
  const freelanceSummary = useMemo(
    () => buildFreelanceFinanceSummary(clients, photographers, photographerProfiles, selectedYear),
    [clients, photographers, photographerProfiles, selectedYear]
  );

  // Profit Vendor (Uang Bersih setelah seluruh hak fee freelance)
  const vendorNetProfit = cashReceived - freelanceSummary.totalFreelanceFee;
  // Kas riil di rekening setelah nominal freelance yang sudah dibayarkan
  const cashAfterPaidFreelance = cashReceived - freelanceSummary.totalFreelancePaid;

  // Filtered transactions
  const filteredTransactions = transactions.filter(t => {
    if (filterType === 'all') return true;
    return t.type === filterType;
  });

  // Outstanding clients list
  const outstandingClients = yearClients.filter(
    c => c.payment_status === 'DP' && c.paid_amount < (c.total_price || c.package_price)
  );

  const openPayoutModal = (ledger: FreelanceFgLedger) => {
    setPayoutTarget(ledger);
    setPayoutAmount(ledger.remainingDue > 0 ? String(ledger.remainingDue) : '');
    setPayoutDate(getTodayIso());
    setPayoutMethod(PAYOUT_METHODS[0]);
    setPayoutNotes('');
    setPayoutError(null);
  };

  const handleSubmitPayout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutTarget || !onAddFreelancePayout) return;
    const numericAmount = Number(String(payoutAmount).replace(/[^0-9]/g, ''));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setPayoutError('Nominal pembayaran harus lebih dari Rp 0.');
      return;
    }
    onAddFreelancePayout(payoutTarget.profileKey, {
      year: selectedYear,
      date: payoutDate || getTodayIso(),
      amount: numericAmount,
      payment_method: payoutMethod,
      notes: payoutNotes.trim() || undefined
    });
    setPayoutTarget(null);
    setPayoutError(null);
  };

  const handleExportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    let csvContent = '';
    let filename = '';

    if (activeTab === 'transactions') {
      const headers = [
        'Tanggal',
        'ID Pesanan',
        'Nama Klien',
        'Tipe',
        'Metode Pembayaran',
        'Nominal (IDR)',
        'Status',
        'Catatan'
      ];
      const rows = filteredTransactions.map(tx => [
        tx.date,
        tx.order_id,
        tx.client_name,
        tx.type,
        tx.payment_method,
        tx.amount,
        tx.status,
        tx.admin_notes || ''
      ]);
      csvContent = [headers, ...rows].map(row => row.map(esc).join(',')).join('\n');
      filename = `bestari-transaksi-${selectedYear}.csv`;
    } else if (activeTab === 'outstanding') {
      const headers = [
        'ID Pesanan',
        'Nama Klien',
        'Kampus',
        'Paket',
        'Total Harga (IDR)',
        'Sudah Dibayar (IDR)',
        'Sisa Tagihan (IDR)',
        'Status Pembayaran',
        'WhatsApp'
      ];
      const rows = outstandingClients.map(c => {
        const total = c.total_price || c.package_price;
        return [
          c.order_id,
          c.client_name,
          c.campus,
          c.package_name,
          total,
          c.paid_amount,
          Math.max(0, total - c.paid_amount),
          c.payment_status,
          c.phone
        ];
      });
      csvContent = [headers, ...rows].map(row => row.map(esc).join(',')).join('\n');
      filename = `bestari-piutang-${selectedYear}.csv`;
    } else {
      const headers = [
        'Fotografer',
        'Fee / Jam (IDR)',
        'Aturan 30 Menit',
        'Jumlah Sesi (>= 03)',
        'Total Durasi',
        'Total Fee (IDR)',
        'Sudah Dibayar (IDR)',
        'Sisa Tanggungan (IDR)'
      ];
      const rows = freelanceSummary.ledgers.map(l => [
        l.fgName,
        l.feePerHour,
        l.halfHourMode === 'fixed' && l.feeHalfHourFixed > 0
          ? `Nominal pasti (${formatRupiah(l.feeHalfHourFixed)})`
          : '50% dari tarif 1 jam',
        l.sessions.length,
        formatDurationIndo(l.totalMinutes),
        l.totalFee,
        l.totalPaid,
        l.remainingDue
      ]);
      csvContent = [headers, ...rows].map(row => row.map(esc).join(',')).join('\n');
      filename = `bestari-freelance-${selectedYear}.csv`;
    }

    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 1. Header & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-[#171A20] border border-[#292D35] rounded-2xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#C5A572]" />
            <h2 className="text-base font-bold text-[#F2F1ED]">
              Keuangan &amp; Arus Kas ({selectedYear})
            </h2>
          </div>
          <p className="text-xs text-[#9296A0]">
            Pencatatan pemasukan klien, tanggungan pembayaran fotografer freelance, serta profit bersih vendor Bestari.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#D8C49D] bg-[#111318] hover:bg-[#1D2027] border border-[#292D35] rounded-xl transition-all shrink-0"
          >
            <Download className="w-4 h-4 text-[#C5A572]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewTransactionModal}
            className="min-h-[44px] sm:min-h-0 flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-[#0B0C0F] bg-gradient-to-r from-[#C5A572] to-[#D8C49D] hover:from-[#D8C49D] hover:to-[#C5A572] rounded-xl transition-all shadow-md active:scale-95 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Transaksi</span>
          </button>
        </div>
      </div>

      {/* 2A. Row 1: Primary Revenue & Cash Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {/* Metric 1: Booking Revenue */}
        <div className="p-4 sm:p-5 bg-[#171A20] border border-[#292D35] rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9296A0] uppercase font-semibold">
            <span>Booking Revenue</span>
            <TrendingUp className="w-4 h-4 text-[#C5A572]" />
          </div>
          <div className="text-2xl lg:text-3xl font-extrabold text-[#F2F1ED] font-tabular">
            <CountUp value={bookingRevenue} format="rupiah" />
          </div>
          <p className="text-xs text-[#9296A0]">
            Total nilai paket dari {yearClients.length} booking resmi
          </p>
        </div>

        {/* Metric 2: Cash Received */}
        <div className="p-4 sm:p-5 bg-[#171A20] border border-emerald-900/40 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-emerald-400 uppercase font-semibold">
            <span>Cash Received</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl lg:text-3xl font-extrabold text-emerald-400 font-tabular">
            <CountUp value={cashReceived} format="rupiah" />
          </div>
          <p className="text-xs text-[#9296A0]">
            Dana masuk terverifikasi m-Banking / Rekening
          </p>
        </div>

        {/* Metric 3: Outstanding */}
        <div className="p-4 sm:p-5 bg-[#171A20] border border-amber-900/40 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-amber-400 uppercase font-semibold">
            <span>Outstanding (Piutang)</span>
            <AlertCircle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl lg:text-3xl font-extrabold text-amber-300 font-tabular">
            <CountUp value={outstandingAmount} format="rupiah" />
          </div>
          <p className="text-xs text-[#9296A0]">
            {outstandingClients.length} klien dalam proses pelunasan
          </p>
        </div>
      </div>

      {/* 2B. Row 2: Freelance Payable & Net Vendor Profit */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {/* Metric 4: Tanggungan Freelance */}
        <div
          className={`p-4 sm:p-5 bg-[#171A20] rounded-2xl space-y-2 border ${
            freelanceSummary.totalFreelanceDue > 0
              ? 'border-rose-900/50'
              : 'border-emerald-900/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs uppercase font-semibold">
            <span
              className={
                freelanceSummary.totalFreelanceDue > 0 ? 'text-rose-300' : 'text-emerald-400'
              }
            >
              Tanggungan Freelance
            </span>
            <Users
              className={`w-4 h-4 ${
                freelanceSummary.totalFreelanceDue > 0 ? 'text-rose-300' : 'text-emerald-400'
              }`}
            />
          </div>
          <div
            className={`text-2xl lg:text-3xl font-extrabold font-tabular ${
              freelanceSummary.totalFreelanceDue > 0 ? 'text-rose-300' : 'text-emerald-400'
            }`}
          >
            <CountUp value={freelanceSummary.totalFreelanceDue} format="rupiah" />
          </div>
          <div className="text-xs text-[#9296A0] space-y-0.5">
            <p>
              Sudah dibayar{' '}
              <span className="text-[#F2F1ED] font-semibold">
                {formatRupiah(freelanceSummary.totalFreelancePaid)}
              </span>{' '}
              · {freelanceSummary.unpaidFgCount} FG belum lunas
            </p>
            <p className="text-[11px] text-[#787D87]">
              Total hak fee {formatRupiah(freelanceSummary.totalFreelanceFee)} dari sesi status 03 Photo Gallery ke atas
            </p>
          </div>
        </div>

        {/* Metric 5: Profit Vendor (Uang Bersih) */}
        <div className="p-4 sm:p-5 bg-[#171A20] border border-[#C5A572]/40 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-[#D8C49D] uppercase font-semibold">
            <span>Profit Vendor (Uang Bersih)</span>
            <Wallet className="w-4 h-4 text-[#C5A572]" />
          </div>
          <div
            className={`text-2xl lg:text-3xl font-extrabold font-tabular ${
              vendorNetProfit < 0 ? 'text-rose-400' : 'text-[#E6D2AC]'
            }`}
          >
            {vendorNetProfit < 0 ? (
              <span>-{formatRupiah(Math.abs(vendorNetProfit))}</span>
            ) : (
              <CountUp value={vendorNetProfit} format="rupiah" />
            )}
          </div>
          <div className="text-xs text-[#9296A0] space-y-0.5">
            <p>
              Cash Received dikurangi total hak fee freelance (
              <span className="text-[#F2F1ED] font-semibold">
                {formatRupiah(freelanceSummary.totalFreelanceFee)}
              </span>
              )
            </p>
            <p className="text-[11px] text-[#787D87]">
              Kas riil saat ini (setelah freelance terbayar):{' '}
              <span className="text-emerald-300 font-semibold">
                {cashAfterPaidFreelance < 0
                  ? `-${formatRupiah(Math.abs(cashAfterPaidFreelance))}`
                  : formatRupiah(cashAfterPaidFreelance)}
              </span>
            </p>
          </div>
        </div>
      </div>

      {orphanTransactions.length > 0 && onRemoveOrphanTransactions && (
        <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-700/50 text-xs text-amber-100 space-y-2.5">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                Ada {orphanTransactions.length} transaksi ({formatRupiah(orphanTotal)}) milik klien yang sudah dihapus.
              </p>
              <p className="text-amber-200/80">
                Transaksi ini tidak punya klien lagi tetapi masih ikut terhitung di Cash Received:{' '}
                {orphanTransactions
                  .slice(0, 6)
                  .map(t => `${t.type} ${t.client_name} (${t.order_id}) ${formatRupiah(t.amount)}`)
                  .join('; ')}
                {orphanTransactions.length > 6 ? `; dan ${orphanTransactions.length - 6} lainnya` : ''}.
              </p>
            </div>
          </div>
          {confirmOrphanCleanup ? (
            <div className="flex flex-wrap items-center gap-2 pl-6">
              <span>Hapus permanen transaksi tersebut? Tindakan ini tercatat di log aktivitas.</span>
              <button
                type="button"
                onClick={() => {
                  onRemoveOrphanTransactions();
                  setConfirmOrphanCleanup(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0C0F] font-bold"
              >
                Ya, hapus
              </button>
              <button
                type="button"
                onClick={() => setConfirmOrphanCleanup(false)}
                className="px-3 py-1.5 rounded-lg bg-[#111318] border border-[#292D35] text-[#9296A0]"
              >
                Batal
              </button>
            </div>
          ) : (
            <div className="pl-6">
              <button
                type="button"
                onClick={() => setConfirmOrphanCleanup(true)}
                className="px-3 py-1.5 rounded-lg bg-[#111318] hover:bg-[#252932] border border-amber-700/60 text-amber-200 font-semibold"
              >
                Bersihkan transaksi klien terhapus
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3. Sub-navigation tabs: Transactions vs Outstanding vs Freelance */}
      <div className="grid grid-cols-3 sm:flex sm:items-center gap-2 border-b border-[#292D35] pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('transactions')}
          className={`min-h-[44px] sm:min-h-0 px-2.5 sm:px-4 py-2 text-xs font-semibold rounded-lg transition-colors text-center ${
            activeTab === 'transactions'
              ? 'text-[#0B0C0F] bg-[#C5A572]'
              : 'text-[#9296A0] hover:text-[#F2F1ED] hover:bg-[#171A20]'
          }`}
        >
          Transaksi ({transactions.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('outstanding')}
          className={`min-h-[44px] sm:min-h-0 px-2.5 sm:px-4 py-2 text-xs font-semibold rounded-lg transition-colors text-center ${
            activeTab === 'outstanding'
              ? 'text-[#0B0C0F] bg-[#C5A572]'
              : 'text-[#9296A0] hover:text-[#F2F1ED] hover:bg-[#171A20]'
          }`}
        >
          Outstanding ({outstandingClients.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('freelance')}
          className={`min-h-[44px] sm:min-h-0 px-2.5 sm:px-4 py-2 text-xs font-semibold rounded-lg transition-colors text-center flex items-center justify-center gap-1.5 ${
            activeTab === 'freelance'
              ? 'text-[#0B0C0F] bg-[#C5A572]'
              : 'text-[#9296A0] hover:text-[#F2F1ED] hover:bg-[#171A20]'
          }`}
        >
          <span>Pembayaran Freelance ({freelanceSummary.ledgers.length})</span>
          {freelanceSummary.unpaidFgCount > 0 && activeTab !== 'freelance' && (
            <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
          )}
        </button>
      </div>

      {/* Tab 1: Transactions List */}
      {activeTab === 'transactions' && (
        <div className="bg-[#171A20] border border-[#292D35] rounded-xl overflow-hidden space-y-4 p-3.5 sm:p-4">
          {/* Filter row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <span className="text-[#9296A0] font-medium">Filter Tipe Transaksi:</span>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
              {['all', 'DP', 'Pelunasan', 'Add-on'].map(t => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setFilterType(t)}
                  className={`shrink-0 min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 sm:py-1 rounded-lg text-xs font-medium transition-colors ${
                    filterType === t
                      ? 'bg-[#C5A572] text-[#0B0C0F] font-bold'
                      : 'bg-[#1D2027] text-[#9296A0] hover:text-[#F2F1ED]'
                  }`}
                >
                  {t === 'all' ? 'Semua' : t}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Vertical Cards (iPhone 14 Pro, zero sideways scroll) */}
          <div className="md:hidden space-y-2.5">
            {filteredTransactions.length === 0 ? (
              <p className="text-xs text-[#9296A0] text-center py-6">
                Belum ada transaksi untuk filter ini.
              </p>
            ) : (
              filteredTransactions.map(tx => (
                <div
                  key={tx.id}
                  className="p-3.5 bg-[#12151C] border border-[#292D35] rounded-xl space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-sm text-[#F2F1ED] block truncate">
                        {tx.client_name}
                      </span>
                      <span className="text-[11px] font-mono text-[#C5A572]">
                        {tx.order_id} · {formatDateIndo(tx.date)}
                      </span>
                    </div>
                    <span className="font-tabular text-sm font-bold text-emerald-400 shrink-0">
                      {formatRupiah(tx.amount)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#9296A0]">
                      {tx.type} · {tx.payment_method}
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-700/50 rounded">
                      VERIFIED
                    </span>
                  </div>
                  {tx.admin_notes && (
                    <p className="text-[11px] text-[#9296A0] border-t border-[#292D35]/60 pt-1.5">
                      {tx.admin_notes}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#101216] border-b border-[#292D35] text-[#666B76] uppercase tracking-wider">
                  <th className="py-3 px-4 font-mono">Tanggal</th>
                  <th className="py-3 px-4">Klien &amp; Order ID</th>
                  <th className="py-3 px-4">Tipe Transaksi</th>
                  <th className="py-3 px-4">Metode Bayar</th>
                  <th className="py-3 px-4 font-tabular text-right">Jumlah</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292D35]/50">
                {filteredTransactions.map(tx => (
                  <tr key={tx.id} className="hover:bg-[#1D2027]/60 transition-colors">
                    <td className="py-3 px-4 font-mono text-[#F2F1ED]">
                      {formatDateIndo(tx.date)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-[#F2F1ED] block">{tx.client_name}</span>
                      <span className="text-[10px] font-mono text-[#C5A572]">{tx.order_id}</span>
                    </td>
                    <td className="py-3 px-4 font-medium text-[#F2F1ED]">{tx.type}</td>
                    <td className="py-3 px-4 text-[#9296A0]">{tx.payment_method}</td>
                    <td className="py-3 px-4 font-tabular font-bold text-emerald-400 text-right">
                      {formatRupiah(tx.amount)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-700/50 rounded">
                        VERIFIED
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#666B76] text-[11px] truncate max-w-xs">
                      {tx.admin_notes || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Outstanding Payments */}
      {activeTab === 'outstanding' && (
        <div className="bg-[#171A20] border border-[#292D35] rounded-xl p-3.5 sm:p-4 space-y-3">
          <p className="text-xs text-[#9296A0]">
            Sesuai aturan operasional: Hasil foto utama terkunci di Client Portal sampai paket dilunasi (kecuali diberikan pengecualian khusus oleh Admin).
          </p>

          <div className="space-y-3">
            {outstandingClients.map(c => {
              const targetTotal = c.total_price || c.package_price;
              const remaining = Math.max(0, targetTotal - c.paid_amount);
              const waText = `Halo Kak ${c.client_name}, mengingatkan kembali terkait sesi foto wisuda di ${c.campus} (${c.order_id}). Sisa tagihan paket Anda sebesar ${formatRupiah(remaining)}. Pembayaran dapat ditransfer ke rekening SeaBank 901507540052 a/n Ivandra Bagus Pranata. Terima kasih!`;
              const waLink = buildWhatsAppLink(c.phone, waText);

              return (
                <div
                  key={c.id}
                  className="p-3.5 sm:p-4 bg-[#1D2027] border border-[#292D35] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono text-xs font-bold text-[#C5A572]">{c.order_id}</span>
                      <span className="font-bold text-sm text-[#F2F1ED]">{c.client_name}</span>
                      <span className="text-xs text-[#9296A0]">· {c.campus}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9296A0]">
                      <span>Paket: {c.package_name} ({formatRupiah(targetTotal)})</span>
                      <span>DP: {formatRupiah(c.paid_amount)}</span>
                      <span className="font-bold text-amber-300">
                        Sisa: {formatRupiah(remaining)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                    <a
                      href={waLink}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-emerald-300 bg-emerald-950/60 hover:bg-emerald-950 border border-emerald-800/60 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Reminder WA</span>
                    </a>

                    <button
                      type="button"
                      onClick={onOpenNewTransactionModal}
                      className="min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] rounded-lg transition-colors text-center"
                    >
                      Catat Pelunasan
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 3: Pembayaran Freelance */}
      {activeTab === 'freelance' && (
        <div className="bg-[#171A20] border border-[#292D35] rounded-xl p-3.5 sm:p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-[#111318] border border-[#292D35] text-xs text-[#9296A0]">
            <span>
              Sesi otomatis masuk tanggungan sejak status <strong className="text-[#F2F1ED]">03 Photo Gallery</strong> ke atas.
              Tarif per jam &amp; aturan sesi 30 menit diatur di <strong className="text-[#D8C49D]">Settings &gt; Tim Fotografer</strong>.
            </span>
            <span className="font-mono text-[11px] text-[#C5A572] shrink-0">
              Tahun {selectedYear}
            </span>
          </div>

          {freelanceSummary.ledgers.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2">
              <Users className="w-8 h-8 text-[#666B76] mx-auto" />
              <p className="text-sm font-semibold text-[#F2F1ED]">
                Belum ada fotografer freelance yang diatur tarifnya
              </p>
              <p className="text-xs text-[#9296A0] max-w-md mx-auto">
                Buka menu <strong className="text-[#D8C49D]">Settings &gt; Tim Fotografer</strong> lalu isi kolom{' '}
                <strong>Fee / Jam (Rp)</strong> pada fotografer freelance. Fotografer dengan fee Rp 0 dianggap owner/internal dan tidak masuk tanggungan.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {freelanceSummary.ledgers.map(ledger => {
                const isExpanded = expandedFgKey === ledger.profileKey;
                const halfHourDesc =
                  ledger.halfHourMode === 'fixed' && ledger.feeHalfHourFixed > 0
                    ? `30 mnt: ${formatRupiah(ledger.feeHalfHourFixed)}`
                    : '30 mnt: 50%';

                return (
                  <div
                    key={ledger.profileKey}
                    className="bg-[#12151C] border border-[#292D35] rounded-xl overflow-hidden"
                  >
                    {/* Summary Row */}
                    <div className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFgKey(isExpanded ? null : ledger.profileKey)
                        }
                        className="flex items-start sm:items-center gap-2.5 text-left min-w-0 flex-1"
                      >
                        <span className="mt-0.5 sm:mt-0 p-1 rounded-lg bg-[#1D2027] text-[#C5A572] shrink-0">
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-[#F2F1ED]">
                              {ledger.fgName}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-[#1D2027] border border-[#292D35] text-[#D8C49D]">
                              {formatRupiah(ledger.feePerHour)}/jam
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] bg-[#1D2027] border border-[#292D35] text-[#9296A0]">
                              {halfHourDesc}
                            </span>
                          </div>
                          <div className="text-xs text-[#9296A0] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <span>
                              Handle: <strong className="text-[#F2F1ED]">{ledger.sessions.length} sesi</strong>{' '}
                              ({formatDurationIndo(ledger.totalMinutes)})
                            </span>
                            <span>
                              Riwayat transfer: <strong className="text-[#F2F1ED]">{ledger.payouts.length}x</strong>
                            </span>
                          </div>
                        </div>
                      </button>

                      {/* Financial numbers + Pay CTA */}
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-3 sm:gap-5 border-t lg:border-t-0 border-[#292D35]/70 pt-3 lg:pt-0">
                        <div className="grid grid-cols-3 gap-3 sm:gap-5 text-left sm:text-right flex-1 sm:flex-initial">
                          <div>
                            <span className="block text-[10px] uppercase text-[#787D87]">Total Fee</span>
                            <span className="font-tabular text-xs sm:text-sm font-bold text-[#F2F1ED]">
                              {formatRupiah(ledger.totalFee)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase text-[#787D87]">Terbayar</span>
                            <span className="font-tabular text-xs sm:text-sm font-bold text-emerald-400">
                              {formatRupiah(ledger.totalPaid)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase text-[#787D87]">Sisa</span>
                            <span
                              className={`font-tabular text-xs sm:text-sm font-extrabold ${
                                ledger.remainingDue > 0 ? 'text-rose-300' : 'text-emerald-400'
                              }`}
                            >
                              {formatRupiah(ledger.remainingDue)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {ledger.remainingDue === 0 && ledger.totalFee > 0 && (
                            <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-700/50">
                              Lunas
                            </span>
                          )}
                          {onAddFreelancePayout && (
                            <button
                              type="button"
                              onClick={() => openPayoutModal(ledger)}
                              className={`min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 ${
                                ledger.remainingDue > 0
                                  ? 'bg-[#C5A572] hover:bg-[#D8C49D] text-[#0B0C0F]'
                                  : 'bg-[#1D2027] hover:bg-[#272B34] text-[#D8C49D] border border-[#292D35]'
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Bayar</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expanded Details: Eligible Sessions + Payout History */}
                    {isExpanded && (
                      <div className="border-t border-[#292D35] bg-[#0E1015] p-3.5 sm:p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Left: Sessions Handled (>= 03) */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-[#D8C49D]">
                              Rincian Sesi Dihandle ({ledger.sessions.length})
                            </h4>
                            <span className="text-[11px] text-[#787D87]">Status &ge; 03 Photo Gallery</span>
                          </div>

                          {ledger.sessions.length === 0 ? (
                            <p className="text-xs text-[#787D87] py-3">
                              Belum ada sesi dengan status 03 Photo Gallery ke atas di tahun {selectedYear}.
                            </p>
                          ) : (
                            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                              {ledger.sessions.map(s => (
                                <div
                                  key={s.key}
                                  className="p-2.5 rounded-lg bg-[#161920] border border-[#252932] flex items-start justify-between gap-2.5 text-xs"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-semibold text-[#F2F1ED] truncate">
                                        {s.clientName}
                                      </span>
                                      <span className="text-[10px] font-mono text-[#C5A572]">
                                        {s.orderId}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-[#9296A0] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                      <span>{formatDateIndo(s.photoDate)}</span>
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="w-3 h-3 text-[#787D87]" />
                                        {s.sessionTime} ({s.durationLabel})
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      <span className="text-[10px] text-[#787D87]">{s.packageName}</span>
                                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#1D2027] border border-[#292D35] text-[#D8C49D]">
                                        {STATUS_SHORT_LABEL[s.status] || s.status}
                                      </span>
                                    </div>
                                  </div>
                                  <span className="font-tabular font-bold text-[#F2F1ED] shrink-0">
                                    {formatRupiah(s.fee)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Right: Payout Transfer History */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                              Riwayat Pembayaran ({ledger.payouts.length})
                            </h4>
                            <span className="text-[11px] text-[#787D87]">
                              Total {formatRupiah(ledger.totalPaid)}
                            </span>
                          </div>

                          {ledger.payouts.length === 0 ? (
                            <p className="text-xs text-[#787D87] py-3">
                              Belum ada pembayaran tercatat untuk {ledger.fgName} di tahun {selectedYear}.
                            </p>
                          ) : (
                            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                              {ledger.payouts.map(p => (
                                <div
                                  key={p.id}
                                  className="p-2.5 rounded-lg bg-[#161920] border border-[#252932] flex items-center justify-between gap-2.5 text-xs"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-mono text-[#F2F1ED]">
                                        {formatDateIndo(p.date)}
                                      </span>
                                      <span className="text-[11px] text-[#9296A0]">· {p.payment_method}</span>
                                    </div>
                                    {p.notes && (
                                      <p className="text-[11px] text-[#787D87] truncate">{p.notes}</p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="font-tabular font-bold text-emerald-400">
                                      {formatRupiah(p.amount)}
                                    </span>
                                    {onDeleteFreelancePayout && (
                                      <button
                                        type="button"
                                        title="Hapus catatan pembayaran ini"
                                        onClick={() => {
                                          if (
                                            window.confirm(
                                              `Hapus catatan pembayaran ${formatRupiah(p.amount)} untuk ${ledger.fgName}?`
                                            )
                                          ) {
                                            onDeleteFreelancePayout(ledger.profileKey, p.id);
                                          }
                                        }}
                                        className="p-1.5 rounded-lg text-[#787D87] hover:text-rose-400 hover:bg-rose-950/40 transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Catat Pembayaran Freelance */}
      {payoutTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#171A20] border border-[#292D35] rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#292D35]">
              <div>
                <h3 className="text-sm font-bold text-[#F2F1ED]">
                  Catat Pembayaran Freelance
                </h3>
                <p className="text-xs text-[#9296A0] mt-0.5">
                  Fotografer: <strong className="text-[#D8C49D]">{payoutTarget.fgName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayoutTarget(null)}
                className="p-1.5 rounded-lg text-[#9296A0] hover:text-[#F2F1ED] hover:bg-[#232730]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPayout} className="p-5 space-y-4 text-xs">
              {/* Mini summary */}
              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[#111318] border border-[#292D35]">
                <div>
                  <span className="block text-[10px] text-[#787D87]">Total Fee</span>
                  <span className="font-tabular font-bold text-[#F2F1ED]">
                    {formatRupiah(payoutTarget.totalFee)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-[#787D87]">Terbayar</span>
                  <span className="font-tabular font-bold text-emerald-400">
                    {formatRupiah(payoutTarget.totalPaid)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-[#787D87]">Sisa</span>
                  <span className="font-tabular font-bold text-rose-300">
                    {formatRupiah(payoutTarget.remainingDue)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[#D8C49D] font-semibold">Nominal Bayar (Rp)</label>
                  {payoutTarget.remainingDue > 0 && (
                    <button
                      type="button"
                      onClick={() => setPayoutAmount(String(payoutTarget.remainingDue))}
                      className="text-[11px] text-[#C5A572] hover:underline"
                    >
                      Isi penuh ({formatRupiah(payoutTarget.remainingDue)})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={1}
                  step={1000}
                  required
                  value={payoutAmount}
                  onChange={e => {
                    setPayoutAmount(e.target.value);
                    setPayoutError(null);
                  }}
                  placeholder="Contoh: 250000"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#111318] border border-[#292D35] text-sm font-tabular font-bold text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                />
                <p className="text-[11px] text-[#787D87]">
                  Bisa diisi penuh untuk pelunasan atau sebagian (cicilan).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[#D8C49D] font-semibold">Tanggal Transfer</label>
                  <input
                    type="date"
                    required
                    value={payoutDate}
                    onChange={e => setPayoutDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#111318] border border-[#292D35] text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[#D8C49D] font-semibold">Metode Pembayaran</label>
                  <select
                    value={payoutMethod}
                    onChange={e => setPayoutMethod(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#111318] border border-[#292D35] text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                  >
                    {PAYOUT_METHODS.map(m => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[#D8C49D] font-semibold">Catatan (opsional)</label>
                <input
                  type="text"
                  value={payoutNotes}
                  onChange={e => setPayoutNotes(e.target.value)}
                  placeholder="Mis. Fee sesi wisuda minggu ke-2"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#111318] border border-[#292D35] text-[#F2F1ED] focus:outline-none focus:border-[#C5A572]"
                />
              </div>

              {payoutError && (
                <p className="text-xs text-rose-400 font-medium">{payoutError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayoutTarget(null)}
                  className="px-4 py-2 rounded-xl bg-[#111318] border border-[#292D35] text-[#9296A0] hover:text-[#F2F1ED] font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#C5A572] to-[#D8C49D] hover:from-[#D8C49D] hover:to-[#C5A572] text-[#0B0C0F] font-bold shadow-md"
                >
                  Simpan Pembayaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
