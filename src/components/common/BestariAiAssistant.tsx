import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, ArrowRight, Sparkles, Loader2 } from 'lucide-react';
import { BookingRequest, ClientBooking, Transaction } from '../../types';
import { formatDateIndo, formatRupiah, getStatusDetails } from '../../utils/formatters';

interface BestariAiAssistantProps {
  clients: ClientBooking[];
  requests: BookingRequest[];
  transactions: Transaction[];
  selectedYear: number;
  onSelectClient: (client: ClientBooking) => void;
  onNavigateTab: (tab: string) => void;
}

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  source?: 'local' | 'gemini';
  matchedClients?: ClientBooking[];
  actionTab?: { tab: string; label: string };
}

const QUICK_PROMPTS = [
  'Cara cek ID & PIN klien?',
  'Siapa yang belum ada FG?',
  'Jadwal foto terdekat?',
  'Siapa yang belum lunas DP?'
];

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findMentionedClients(query: string, clients: ClientBooking[]): ClientBooking[] {
  const qNorm = normalizeText(query);
  if (!qNorm) return [];

  // 1. Direct match by order_id or client_id_display
  const byId = clients.filter(c => {
    const oid = (c.order_id || '').toLowerCase();
    const cid = (c.client_id_display || '').toLowerCase();
    return (oid && qNorm.includes(oid)) || (cid && qNorm.includes(cid));
  });
  if (byId.length > 0) return byId.slice(0, 3);

  // 2. Match by client full name or significant name tokens (length >= 3)
  const stopWords = new Set([
    'klien', 'atas', 'nama', 'siapa', 'sesi', 'foto', 'tanggal', 'tgl', 'berapa', 'kapan',
    'nomor', 'pin', 'cara', 'cek', 'tahu', 'mengetahui', 'ini', 'itu', 'yang', 'dan', 'atau',
    'untuk', 'dari', 'belum', 'sudah', 'jadwal', 'status', 'bayar', 'lunas', 'paket', 'kampus',
    'data', 'detail', 'edit', 'drive', 'portal', 'admin', 'bestari', 'bisa', 'tolong', 'dong'
  ]);
  const queryWords = qNorm.split(' ').filter(w => w.length >= 3 && !stopWords.has(w));
  if (queryWords.length === 0) return [];

  const scored = clients
    .map(c => {
      const nameNorm = normalizeText(c.client_name || '');
      if (!nameNorm) return { client: c, score: 0 };
      if (qNorm.includes(nameNorm)) return { client: c, score: 100 };
      const nameParts = nameNorm.split(' ').filter(p => p.length >= 3);
      let score = 0;
      for (const qw of queryWords) {
        if (nameParts.some(np => np === qw)) score += 15;
        else if (nameParts.some(np => np.startsWith(qw) || qw.startsWith(np))) score += 8;
      }
      return { client: c, score };
    })
    .filter(item => item.score >= 12)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 3).map(s => s.client);
}

function buildLocalAnswer(
  rawQuery: string,
  clients: ClientBooking[],
  requests: BookingRequest[],
  selectedYear: number
): Omit<ChatMessage, 'id' | 'role'> | null {
  const q = normalizeText(rawQuery);
  const yearClients = clients.filter(c => c.booking_year === selectedYear && c.status !== 'cancelled');

  // 1. Specific client lookup
  const mentioned = findMentionedClients(rawQuery, clients);
  if (mentioned.length > 0) {
    const wantsPinOrId = /\b(id|pin|akses|login|portal)\b/.test(q);
    const lines = mentioned.map(c => {
      const statusLabel = getStatusDetails(c.status).label;
      const fg = c.photographer?.trim() || 'Belum ditugaskan';
      const remaining = Math.max(0, (c.total_price || c.package_price) - c.paid_amount);
      const base =
        `• ${c.client_name} (${c.order_id})\n` +
        `  Jadwal: ${formatDateIndo(c.photo_date)} · ${c.session_time || '-'}\n` +
        `  Kampus: ${c.campus || '-'} · Paket: ${c.package_name || '-'}\n` +
        `  FG: ${fg} · Status: ${statusLabel} (${c.payment_status}${
          remaining > 0 ? `, sisa ${formatRupiah(remaining)}` : ''
        })`;
      if (wantsPinOrId) {
        return `${base}\n  ID Klien: ${c.client_id_display || c.order_id} · PIN Portal: ${
          c.portal_pin_display || '-'
        }`;
      }
      return base;
    });
    return {
      text: `Berikut data klien yang ditemukan:\n\n${lines.join('\n\n')}`,
      source: 'local',
      matchedClients: mentioned
    };
  }

  // 2. Technical How-To: ID & PIN klien
  if (/\b(id|pin)\b/.test(q) && /\b(cara|dimana|mana|cek|lihat|tahu|mengetahui|portal)\b/.test(q)) {
    return {
      text:
        'Cara mengetahui ID & PIN klien:\n' +
        '1. Buka tab Main Database lalu klik nama klien yang dicari.\n' +
        '2. Di panel Detail Klien bagian atas, tersedia ID Klien (Order ID) dan PIN 4-digit untuk login Portal Klien.\n' +
        '3. Anda juga bisa langsung tanya nama kliennya di chat ini (contoh: "ID dan PIN Gilang Hernanda").',
      source: 'local',
      actionTab: { tab: 'database', label: 'Buka Main Database' }
    };
  }

  // 3. Technical How-To: Edit Data / Reschedule / Auto-Move Google Drive
  if (/\b(edit data|reschedule|pindah|ubah tanggal|ganti tanggal|ajukan perubahan)\b/.test(q)) {
    return {
      text:
        'Alur Edit Data & Auto-Pindah Google Drive:\n' +
        '1. Klien klik tombol "Edit Data" di bawah kartu data klien pada Portal Klien, lalu klik "Ajukan Perubahan".\n' +
        '2. Pengajuan muncul sebagai banner kuning di panel Detail Klien admin untuk diperiksa (ACC / Tolak).\n' +
        '3. Saat Admin klik ACC atau mengubah tanggal sesi foto secara langsung, folder Google Drive klien (beserta JPG, Edited Photos, RAW, Announcement) otomatis dipindahkan ke path tanggal terbaru.',
      source: 'local',
      actionTab: { tab: 'database', label: 'Buka Main Database' }
    };
  }

  // 4. Technical How-To: Google Drive status (green check / red cross)
  if (/\b(drive|centang|silang|google drive|koneksi)\b/.test(q)) {
    return {
      text:
        'Status Google Drive kini ditampilkan lewat lencana kecil di pojok kanan atas chip "BG Bestari Admin":\n' +
        '• Centang hijau (✓) = Google Drive & Calendar aktif.\n' +
        '• Silang merah (✕) = Drive belum terhubung.\n' +
        'Klik chip "BG Bestari Admin" di pojok kanan atas kapan saja untuk menghubungkan atau memutuskan Google Drive.',
      source: 'local'
    };
  }

  // 5. Operational Query: Belum ada FG
  if (/\b(belum ada fg|fg kosong|tanpa fg|belum dapat fg|belum punya fg|fotografer kosong)\b/.test(q)) {
    const noFg = yearClients.filter(
      c => !c.photographer || c.photographer.trim() === '' || c.photographer === 'Belum Ditugaskan'
    );
    if (noFg.length === 0) {
      return {
        text: `Semua klien aktif di tahun ${selectedYear} sudah memiliki fotografer (FG).`,
        source: 'local'
      };
    }
    const list = noFg
      .slice(0, 5)
      .map(c => `• ${c.client_name} (${formatDateIndo(c.photo_date)} · ${c.campus || '-'})`)
      .join('\n');
    return {
      text: `Ada ${noFg.length} klien tahun ${selectedYear} yang belum memiliki FG:\n\n${list}${
        noFg.length > 5 ? `\n...dan ${noFg.length - 5} klien lainnya.` : ''
      }`,
      source: 'local',
      matchedClients: noFg.slice(0, 3),
      actionTab: { tab: 'schedule', label: 'Buka Jadwal FG' }
    };
  }

  // 6. Operational Query: Belum lunas / DP
  if (/\b(belum lunas|dp|tagihan|piutang|pelunasan)\b/.test(q)) {
    const dpClients = yearClients.filter(c => c.payment_status === 'DP');
    if (dpClients.length === 0) {
      return {
        text: `Tidak ada klien dengan status DP tertunda di tahun ${selectedYear}.`,
        source: 'local'
      };
    }
    const totalSisa = dpClients.reduce(
      (sum, c) => sum + Math.max(0, (c.total_price || c.package_price) - c.paid_amount),
      0
    );
    const list = dpClients
      .slice(0, 5)
      .map(c => {
        const sisa = Math.max(0, (c.total_price || c.package_price) - c.paid_amount);
        return `• ${c.client_name} (${c.order_id}) — sisa ${formatRupiah(sisa)}`;
      })
      .join('\n');
    return {
      text: `Ada ${dpClients.length} klien berstatus DP (total sisa ${formatRupiah(totalSisa)}):\n\n${list}`,
      source: 'local',
      matchedClients: dpClients.slice(0, 3),
      actionTab: { tab: 'finance', label: 'Buka Finance' }
    };
  }

  // 7. Operational Query: Jadwal foto terdekat / minggu ini / hari ini
  if (/\b(jadwal|sesi foto|terdekat|minggu ini|hari ini|upcoming|kalender)\b/.test(q)) {
    const upcoming = yearClients
      .filter(c => c.status === 'confirmed' || c.status === 'photo_session')
      .sort((a, b) => (a.photo_date || '').localeCompare(b.photo_date || ''));
    if (upcoming.length === 0) {
      return {
        text: `Belum ada jadwal sesi foto aktif di tahun ${selectedYear}.`,
        source: 'local'
      };
    }
    const list = upcoming
      .slice(0, 5)
      .map(
        c =>
          `• ${c.client_name} · ${formatDateIndo(c.photo_date)} (${c.session_time || '-'})\n  ${
            c.campus || '-'
          } · FG: ${c.photographer?.trim() || 'Belum diisi'}`
      )
      .join('\n');
    return {
      text: `Berikut ${Math.min(5, upcoming.length)} jadwal sesi foto terdekat (${upcoming.length} total aktif):\n\n${list}`,
      source: 'local',
      matchedClients: upcoming.slice(0, 3),
      actionTab: { tab: 'schedule', label: 'Buka Jadwal FG' }
    };
  }

  // 8. Operational Query: Editing queue
  if (/\b(editing|edit|deadline|editor)\b/.test(q)) {
    const editing = yearClients
      .filter(c => c.status === 'editing')
      .sort((a, b) => (a.editing_deadline || '').localeCompare(b.editing_deadline || ''));
    if (editing.length === 0) {
      return {
        text: `Tidak ada antrean editing aktif di tahun ${selectedYear}.`,
        source: 'local'
      };
    }
    const list = editing
      .slice(0, 5)
      .map(
        c =>
          `• ${c.client_name} (${c.order_id}) — target ${
            c.editing_deadline ? formatDateIndo(c.editing_deadline) : '-'
          }`
      )
      .join('\n');
    return {
      text: `Saat ini ada ${editing.length} klien di tahap Editing:\n\n${list}`,
      source: 'local',
      matchedClients: editing.slice(0, 3)
    };
  }

  // 9. Operational Query: Booking requests / ringkasan
  if (/\b(request|antrean booking|ringkasan|total klien|statistik)\b/.test(q)) {
    const editingCount = yearClients.filter(c => c.status === 'editing').length;
    const upcomingCount = yearClients.filter(
      c => c.status === 'confirmed' || c.status === 'photo_session'
    ).length;
    return {
      text:
        `Ringkasan Bestari Graduation (${selectedYear}):\n` +
        `• Total klien aktif: ${yearClients.length}\n` +
        `• Jadwal foto aktif: ${upcomingCount}\n` +
        `• Antrean editing: ${editingCount}\n` +
        `• Booking Requests masuk: ${requests.length}`,
      source: 'local',
      actionTab: requests.length > 0 ? { tab: 'requests', label: 'Buka Booking Requests' } : undefined
    };
  }

  return null;
}

export const BestariAiAssistant: React.FC<BestariAiAssistantProps> = ({
  clients,
  requests,
  selectedYear,
  onSelectClient,
  onNavigateTab
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Halo Admin! Tanyakan data klien (jadwal, ID/PIN, status DP/FG) atau bantuan teknis web Bestari di sini.',
      source: 'local'
    }
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, isSending]);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  const handleSend = async (customText?: string) => {
    const question = (customText ?? input).trim();
    if (!question || isSending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question
    };
    setMessages(prev => [...prev, userMsg]);
    if (!customText) setInput('');

    // 1. Try instant free local engine first (0 rupiah, works offline & without API key)
    const localReply = buildLocalAnswer(question, clients, requests, selectedYear);
    if (localReply) {
      setMessages(prev => [
        ...prev,
        {
          id: `a-${Date.now() + 1}`,
          role: 'assistant',
          ...localReply
        }
      ]);
      return;
    }

    // 2. Fallback to free Gemini AI Studio backend (/api/ai-assistant) for open-ended questions
    setIsSending(true);
    try {
      const compactClients = clients.slice(0, 40).map(c => ({
        name: c.client_name,
        order_id: c.order_id,
        pin: c.portal_pin_display,
        date: c.photo_date,
        time: c.session_time,
        campus: c.campus,
        pkg: c.package_name,
        fg: c.photographer || 'Belum Ditugaskan',
        status: c.status,
        payment: c.payment_status
      }));

      const res = await fetch('/api/ai-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          selectedYear,
          pendingRequestsCount: requests.length,
          clients: compactClients
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.answer) {
        setMessages(prev => [
          ...prev,
          {
            id: `a-${Date.now() + 2}`,
            role: 'assistant',
            text: String(data.answer),
            source: 'gemini'
          }
        ]);
      } else {
        setMessages(prev => [
          ...prev,
          {
            id: `a-${Date.now() + 2}`,
            role: 'assistant',
            text:
              'Pertanyaan ini membutuhkan koneksi Gemini AI gratis (GEMINI_API_KEY di Vercel). Sementara itu, Anda tetap bisa langsung menanyakan nama klien, jadwal foto, ID/PIN, FG kosong, atau status DP secara instan di sini.',
            source: 'local'
          }
        ]);
      }
    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: `a-${Date.now() + 2}`,
          role: 'assistant',
          text:
            'Koneksi ke server AI sedang tidak tersedia. Coba tanyakan langsung nama klien, jadwal foto, FG kosong, atau panduan teknis web.',
          source: 'local'
        }
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-50 flex flex-col items-end font-ui-inter">
      {/* Open Floating Apple-Glass Chat Popup */}
      {isOpen && (
        <section
          aria-label="Bestari AI Assistant"
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[370px] max-h-[72vh] rounded-[22px] bg-[#0F1420]/84 backdrop-blur-2xl border border-white/[0.18] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_26px_64px_-16px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
        >
          {/* Popup Header */}
          <div className="px-4 py-3 border-b border-white/[0.1] bg-gradient-to-r from-[#D9B878]/14 via-transparent to-transparent flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#E2C488] to-[#C8A565] text-[#0B0D12] flex items-center justify-center shadow-[0_6px_16px_-4px_rgba(217,184,120,0.65)] shrink-0">
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[#F6F1E6] leading-tight truncate">
                  Bestari AI Assistant
                </div>
                <div className="text-[10.5px] text-[#B0B6C4] truncate">
                  Tanya data klien &amp; panduan teknis web
                </div>
              </div>
            </div>
            <button
              type="button"
              data-no-scale
              onClick={() => setIsOpen(false)}
              aria-label="Tutup Bestari AI Assistant"
              className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-[#D0D5E0] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Quick Suggestion Chips */}
          <div className="px-3.5 py-2 border-b border-white/[0.07] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_PROMPTS.map(prompt => (
              <button
                key={prompt}
                type="button"
                data-no-scale
                onClick={() => void handleSend(prompt)}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium text-[#EBCF98] bg-[#D9B878]/12 hover:bg-[#D9B878]/22 border border-[#D9B878]/30 whitespace-nowrap transition-colors cursor-pointer shrink-0"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Messages List */}
          <div
            ref={scrollRef}
            className="flex-1 min-h-[210px] max-h-[340px] overflow-y-auto px-3.5 py-3 space-y-2.5"
          >
            {messages.map(msg => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-br from-[#E2C488] to-[#C8A565] text-[#0B0D12] font-medium rounded-br-md'
                      : 'bg-white/[0.07] border border-white/[0.11] text-[#F0ECE4] rounded-bl-md'
                  }`}
                >
                  {msg.text}

                  {msg.source === 'gemini' && (
                    <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-[#E2C185]/85">
                      <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>Dijawab oleh Gemini Free Tier</span>
                    </div>
                  )}

                  {msg.matchedClients && msg.matchedClients.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-white/[0.1] flex flex-wrap gap-1.5">
                      {msg.matchedClients.map(c => (
                        <button
                          key={c.id}
                          type="button"
                          data-no-scale
                          onClick={() => {
                            onSelectClient(c);
                            setIsOpen(false);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#D9B878]/20 hover:bg-[#D9B878]/32 border border-[#D9B878]/40 text-[#EBCF98] cursor-pointer"
                        >
                          <span>Detail {c.client_name.split(' ')[0]}</span>
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}

                  {msg.actionTab && (
                    <div className="mt-2">
                      <button
                        type="button"
                        data-no-scale
                        onClick={() => {
                          onNavigateTab(msg.actionTab!.tab);
                          setIsOpen(false);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E2C185] hover:underline cursor-pointer"
                      >
                        <span>{msg.actionTab.label}</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="flex items-center gap-2 text-[11.5px] text-[#B0B6C4] px-2 py-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E2C185]" aria-hidden="true" />
                <span>Sedang mencari jawaban...</span>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={e => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-2.5 border-t border-white/[0.1] bg-[#0A0D15]/70 flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Tanya jadwal klien, ID/PIN, atau teknis..."
              className="flex-1 min-w-0 h-10 px-3.5 rounded-full bg-white/[0.07] border border-white/[0.13] focus:border-[#D9B878]/65 focus:outline-none text-[12.5px] text-[#F6F1E6] placeholder:text-[#8E95A6]"
            />
            <button
              type="submit"
              data-no-scale
              disabled={!input.trim() || isSending}
              aria-label="Kirim pertanyaan"
              className="w-10 h-10 rounded-full bg-gradient-to-br from-[#E2C488] to-[#C8A565] text-[#0B0D12] disabled:opacity-45 flex items-center justify-center shadow-[0_6px_18px_-6px_rgba(217,184,120,0.7)] cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Circular Chat Orb */}
      <button
        type="button"
        data-no-scale
        onClick={() => setIsOpen(prev => !prev)}
        aria-label={isOpen ? 'Tutup Bestari AI Assistant' : 'Buka Bestari AI Assistant'}
        aria-expanded={isOpen}
        title="Bestari AI Assistant"
        className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-gradient-to-br from-[#E6C98E] via-[#D9B878] to-[#BD9855] text-[#0B0D12] border border-[#FFF3D6]/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_14px_34px_-8px_rgba(217,184,120,0.75)] hover:brightness-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
      >
        {isOpen ? (
          <X className="w-6 h-6" aria-hidden="true" />
        ) : (
          <MessageCircle className="w-6 h-6 stroke-[2.2]" aria-hidden="true" />
        )}
      </button>
    </div>
  );
};
