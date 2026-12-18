import { supabase } from '../../lib/supabase';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Lock,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  Camera,
  Download,
  Phone,
  FileText,
  ChevronRight,
  X,
  Check,
  ArrowLeft,
  Star,
  Send,
  LogOut,
  AlertTriangle,
  HelpCircle,
  ExternalLink,
  Image as ImageIcon,
  Edit3,
  Search,
  Maximize2
} from 'lucide-react';
import {
  ClientBooking,
  BookingStatus,
  Transaction,
  AddOnItem,
  PackagePlan,
  ClientChangeRequest,
  ClientChangeRequestProposal
} from '../../types';
import {
  formatRupiah,
  formatDateIndo,
  buildWhatsAppLink,
  shouldAutoStartPhotoSession
} from '../../utils/formatters';
import { useAdminWhatsapp } from '../../utils/adminContact';
import { downloadInvoicePdf } from '../../utils/invoiceGenerator';
import { ClientHelpCenter } from './ClientHelpCenter';
import { ClientEditRequestModal } from './ClientEditRequestModal';
import { EmberSparks } from '../common/EmberSparks';
import {
  listDriveFolderImages,
  fetchDriveImageBlobUrl,
  DriveGalleryPhoto
} from '../../services/googleDriveAuth';
import {
  fetchPortalCardByCredentials,
  submitPortalActionReliably,
  flushPendingPortalActions,
  PortalSendStatus
} from '../../services/supabaseSync';

interface MirroredGalleryFile {
  id: string;
  name: string;
}

interface ClientPortalProps {
  clients: ClientBooking[];
  transactions?: Transaction[];
  packages?: PackagePlan[];
  addons?: AddOnItem[];
  activeClientId?: string;
  initialClientIdQuery?: string;
  onExitPortal: () => void;
  onStartPhotoSelection: (clientId: string) => void;
  onSubmitPhotoSelection: (clientId: string, selectedIds: string[]) => void;
  onCompleteFinalAccess: (clientId: string) => void;
  onSubmitFeedback: (clientId: string, rating: number | undefined, comment: string) => void;
  onSkipFeedback: (clientId: string) => void;
  onRequestClientEdit?: (
    clientId: string,
    proposed: ClientChangeRequestProposal,
    reason: string
  ) => void;
}

const PORTAL_STEPS = [
  { step: 1, label: '01 Booking Confirmed' },
  { step: 2, label: '02 Photo Session' },
  { step: 3, label: '03 Photo Gallery' },
  { step: 4, label: '04 Photo Selection' },
  { step: 5, label: '05 Editing Process' },
  { step: 6, label: '06 Final Delivery' },
  { step: 7, label: '07 Finished' }
];

function getStepNumberFromStatus(status: BookingStatus): number {
  switch (status) {
    case 'confirmed':
      return 1;
    case 'photo_session':
      return 2;
    case 'file_uploaded':
      return 3;
    case 'selection_pending':
    case 'selection_submitted':
      return 4;
    case 'editing':
      return 5;
    case 'final_access':
      return 6;
    case 'completed':
      return 7;
    default:
      return 1;
  }
}

function extractDriveFileId(urlOrId?: string): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) return trimmed;
  const matchD = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD?.[1]) return matchD[1];
  const matchId = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchId?.[1]) return matchId[1];
  return null;
}

function buildPublicDriveThumbnailUrl(fileId: string, width = 400): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${width}`;
}

function normalizeMirroredGallery(rawGallery: unknown): MirroredGalleryFile[] {
  if (!Array.isArray(rawGallery)) return [];
  const seen = new Set<string>();
  const result: MirroredGalleryFile[] = [];

  for (let i = 0; i < rawGallery.length; i++) {
    const item = rawGallery[i];
    if (typeof item === 'string') {
      const fid = extractDriveFileId(item) || item.trim();
      if (fid && !seen.has(fid)) {
        seen.add(fid);
        result.push({ id: fid, name: fid });
      }
    } else if (item && typeof item === 'object') {
      const obj = item as { id?: string; name?: string; title?: string; fileId?: string };
      const rawCandidate = obj.id || obj.fileId || '';
      const fid = extractDriveFileId(rawCandidate) || rawCandidate.trim();
      const label = (obj.name || obj.title || fid || `IMG_${i + 1}`).trim();
      if (fid && !seen.has(fid)) {
        seen.add(fid);
        result.push({ id: fid, name: label });
      }
    }
  }

  return result;
}

const LOGIN_GUARD_KEY = 'bestari_portal_login_guard';
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_LOCK_MINUTES = 10;
const readLoginGuard = (): { fails: number; lockUntil: number } => {
  try {
    const raw = JSON.parse(localStorage.getItem(LOGIN_GUARD_KEY) || '{}');
    return { fails: Number(raw.fails) || 0, lockUntil: Number(raw.lockUntil) || 0 };
  } catch {
    return { fails: 0, lockUntil: 0 };
  }
};
const writeLoginGuard = (g: { fails: number; lockUntil: number }) => {
  try {
    localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(g));
  } catch {
    /* abaikan */
  }
};

export const ClientPortal: React.FC<ClientPortalProps> = ({
  clients,
  transactions = [],
  packages = [],
  addons = [],
  activeClientId,
  initialClientIdQuery = '',
  onExitPortal,
  onStartPhotoSelection,
  onSubmitPhotoSelection,
  onCompleteFinalAccess,
  onSubmitFeedback,
  onSkipFeedback,
  onRequestClientEdit
}) => {
  const adminWaNumber = useAdminWhatsapp();
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [localChangeReq, setLocalChangeReq] = useState<ClientChangeRequest | null>(null);

  // Auto-open directly if opened via Admin ("Buka Portal" with activeClientId), otherwise require ID & PIN
  useEffect(() => {
    if (activeClientId && clients.some(c => c.id === activeClientId)) {
      setSelectedClientId(activeClientId);
      setIsLoggedIn(true);
      setLoginError('');
    } else {
      setIsLoggedIn(false);
      setSelectedClientId('');
      setInputOrderId(initialClientIdQuery || '');
      setInputPin('');
      setLoginError('');
    }
  }, [activeClientId, initialClientIdQuery]);

  const [selectedClientId, setSelectedClientId] = useState<string>(() =>
    activeClientId && clients.some(c => c.id === activeClientId) ? activeClientId : ''
  );
  const [serverClient, setServerClient] = useState<ClientBooking | null>(null);
  const [serverTransactions, setServerTransactions] = useState<Transaction[] | null>(null);
  const [serverAddons, setServerAddons] = useState<AddOnItem[] | null>(null);
  const [serverGalleryFiles, setServerGalleryFiles] = useState<MirroredGalleryFile[]>([]);
  const [portalCardHash, setPortalCardHash] = useState<string | null>(null);
  const [inputOrderId, setInputOrderId] = useState(() => initialClientIdQuery || '');
  const [inputPin, setInputPin] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() =>
    Boolean(activeClientId && clients.some(c => c.id === activeClientId))
  );

  const [portalNowMs, setPortalNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setPortalNowMs(Date.now()), 30 * 1000);
    return () => window.clearInterval(id);
  }, []);

  const client = useMemo(() => {
    let resolved: ClientBooking | null = null;
    if (supabase && serverClient) {
      resolved = serverClient;
    } else {
      const localMatch = clients.find(c => c.id === selectedClientId) || null;
      if (localMatch && serverClient && serverClient.id === localMatch.id) {
        resolved =
          new Date(serverClient.updated_at).getTime() >= new Date(localMatch.updated_at).getTime()
            ? serverClient
            : localMatch;
      } else {
        resolved = localMatch || serverClient;
      }
    }
    if (resolved && shouldAutoStartPhotoSession(resolved, portalNowMs)) {
      return { ...resolved, status: 'photo_session' as const };
    }
    return resolved;
  }, [clients, selectedClientId, serverClient, portalNowMs]);

  // Sub-view inside Stage 4 (`selection_pending`) after clicking "Choose Photos to Edit"
  const [isPickingPhotos, setIsPickingPhotos] = useState(false);
  const [showLoginHelpCenter, setShowLoginHelpCenter] = useState(false);

  // Photo selection state synced with logged-in client
  const editQuota = client?.edit_quota || 15;
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([]);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // Live Google Drive JPG subfolder photos + fallback mirrored gallery_files from portal_cards
  const GALLERY_PAGE_SIZE = 40;
  const [drivePhotos, setDrivePhotos] = useState<
    Array<{ id: string; title: string; src: string; fullSrc?: string; sessionNo?: number; sessionLabel?: string }>
  >([]);
  const [activeSessionTab, setActiveSessionTab] = useState<'all' | number>('all');
  const [visiblePhotoCount, setVisiblePhotoCount] = useState<number>(GALLERY_PAGE_SIZE);
  const [photoSearchQuery, setPhotoSearchQuery] = useState('');
  const [showOnlySelected, setShowOnlySelected] = useState(false);
  const [isLoadingDriveGallery, setIsLoadingDriveGallery] = useState(false);
  const [isUsingLiveDriveGallery, setIsUsingLiveDriveGallery] = useState(false);

  // Review & Rating state for Finished stage (Opsional)
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [feedbackComment, setFeedbackComment] = useState<string>('');
  const [reviewSubmitted, setReviewSubmitted] = useState<boolean>(false);
  const [reviewSkipped, setReviewSkipped] = useState<boolean>(false);

  // Sync local interactive states whenever client changes or updates from Admin
  useEffect(() => {
    if (!client) return;
    setSelectedPhotos(client.selected_photo_ids || []);
    setRating(client.feedback_rating || 0);
    setFeedbackComment(client.feedback_comment || '');
    setReviewSubmitted(Boolean(client.feedback_rating || client.feedback_comment));
    setReviewSkipped(
      Boolean(client.feedback_skipped && !client.feedback_rating && !client.feedback_comment)
    );
    setVisiblePhotoCount(GALLERY_PAGE_SIZE);
    setPhotoSearchQuery('');
    setShowOnlySelected(false);
    if (client.status !== 'selection_pending' && client.status !== 'file_uploaded') {
      setIsPickingPhotos(false);
    }
  }, [
    client?.id,
    client?.status,
    client?.feedback_rating,
    client?.feedback_comment,
    client?.feedback_skipped
  ]);

  // Load images from client's Google Drive JPG folder; fallback to mirrored gallery_files when OAuth token is absent (e.g. client phone)
  useEffect(() => {
    let active = true;

    const applyMirroredFallback = () => {
      if (serverGalleryFiles.length > 0) {
        const mirrored = serverGalleryFiles.map((file, index) => {
          const cleanCode = file.name.replace(/\.[^/.]+$/, '') || `IMG_${index + 1}`;
          return {
            id: cleanCode,
            title: file.name,
            src: buildPublicDriveThumbnailUrl(file.id, 400),
            fullSrc: buildPublicDriveThumbnailUrl(file.id, 1200)
          };
        });
        setDrivePhotos(mirrored);
        setIsUsingLiveDriveGallery(true);
      } else {
        setDrivePhotos([]);
        setIsUsingLiveDriveGallery(false);
      }
    };

    const loadGallery = async () => {
      const targetFolder = client?.drive_jpg_folder_url || client?.drive_folder_url;
      const inGalleryStage =
        isLoggedIn &&
        client &&
        (client.status === 'file_uploaded' || client.status === 'selection_pending');

      if (!inGalleryStage) {
        setDrivePhotos([]);
        setIsUsingLiveDriveGallery(false);
        return;
      }

      if (!targetFolder) {
        applyMirroredFallback();
        return;
      }

      setIsLoadingDriveGallery(true);

      const multiSessions =
        Array.isArray(client.sessions) && client.sessions.length > 1 ? client.sessions : null;
      const sessionFolders = multiSessions
        ? multiSessions.filter(s => Boolean(s.drive_jpg_subfolder_url))
        : [];

      if (sessionFolders.length > 0) {
        const allResolved: Array<{
          id: string;
          title: string;
          src: string;
          fullSrc?: string;
          sessionNo?: number;
          sessionLabel?: string;
        }> = [];
        for (const s of sessionFolders) {
          const subListing = await listDriveFolderImages(s.drive_jpg_subfolder_url!);
          if (!active) return;
          if (subListing.ok && subListing.photos.length > 0) {
            subListing.photos.forEach((item: DriveGalleryPhoto) => {
              const fid = extractDriveFileId(item.id);
              const gridThumb = fid
                ? buildPublicDriveThumbnailUrl(fid, 400)
                : item.thumbnailLink || '';
              const fullThumb = fid
                ? buildPublicDriveThumbnailUrl(fid, 1200)
                : item.thumbnailLink || gridThumb;
              allResolved.push({
                id: item.code || item.name,
                title: item.name,
                src: gridThumb,
                fullSrc: fullThumb,
                sessionNo: s.session_no,
                sessionLabel: `Sesi ${s.session_no} · ${s.package_name}`
              });
            });
          }
        }
        if (allResolved.length > 0) {
          setDrivePhotos(allResolved);
          setIsUsingLiveDriveGallery(true);
          setIsLoadingDriveGallery(false);
          return;
        }
      }

      const listing = await listDriveFolderImages(targetFolder);
      if (!active) return;

      if (!listing.ok || listing.photos.length === 0) {
        applyMirroredFallback();
        setIsLoadingDriveGallery(false);
        return;
      }

      const resolved = listing.photos.map((item: DriveGalleryPhoto) => {
        const fid = extractDriveFileId(item.id);
        const gridThumb = fid
          ? buildPublicDriveThumbnailUrl(fid, 400)
          : item.thumbnailLink || '';
        const fullThumb = fid
          ? buildPublicDriveThumbnailUrl(fid, 1200)
          : item.thumbnailLink || gridThumb;
        return {
          id: item.code || item.name,
          title: item.name,
          src: gridThumb,
          fullSrc: fullThumb
        };
      });

      setDrivePhotos(resolved);
      setIsUsingLiveDriveGallery(true);
      setIsLoadingDriveGallery(false);
    };

    void loadGallery();

    return () => {
      active = false;
    };
  }, [
    isLoggedIn,
    client?.id,
    client?.status,
    client?.drive_jpg_folder_url,
    client?.drive_folder_url,
    client?.sessions,
    serverGalleryFiles
  ]);

  // Galeri = mirror folder JPG Google Drive klien. Jika belum ada foto yang diunggah, galeri kosong.
  const samplePhotoGallery = drivePhotos;

  const filteredPhotoGallery = useMemo(() => {
    const q = photoSearchQuery.trim().toLowerCase();
    return samplePhotoGallery.filter(photo => {
      if (activeSessionTab !== 'all' && photo.sessionNo !== activeSessionTab) return false;
      if (showOnlySelected && !selectedPhotos.includes(photo.id)) return false;
      if (q && !photo.id.toLowerCase().includes(q) && !photo.title.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [samplePhotoGallery, activeSessionTab, photoSearchQuery, showOnlySelected, selectedPhotos]);

  const visiblePhotoGallery = useMemo(
    () => filteredPhotoGallery.slice(0, visiblePhotoCount),
    [filteredPhotoGallery, visiblePhotoCount]
  );

  const galleryEmptyState = (
    <div className="col-span-full flex flex-col items-center justify-center gap-2 py-14 px-6 text-center border border-dashed border-[#292D35] rounded-2xl bg-[#171A20]/60">
      <ImageIcon className="w-8 h-8 text-[#5C606A]" />
      <p className="text-sm font-semibold text-[#F2F1ED]">
        {isLoadingDriveGallery ? 'Memuat foto dari folder JPG...' : 'Belum ada foto di folder JPG'}
      </p>
      <p className="text-xs text-[#9296A0] max-w-sm">
        {isLoadingDriveGallery
          ? 'Mohon tunggu sebentar.'
          : 'Galeri ini mengikuti isi folder JPG di Google Drive Anda. Foto akan muncul otomatis setelah diunggah.'}
      </p>
    </div>
  );

  // Calculate dynamic H-X days remaining for Editing Process (Stage 5)
  const editingDaysRemaining = useMemo(() => {
    if (!client?.editing_deadline) return 10;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const deadline = new Date(client.editing_deadline);
    deadline.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, Math.min(10, diffDays));
  }, [client?.editing_deadline]);

  // Calculate exact maximum completion date (+10 days from selection submission / deadline)
  const editingMaxDateLabel = useMemo(() => {
    if (client?.editing_deadline) {
      return formatDateIndo(client.editing_deadline);
    }
    const baseDate = client?.selection_submitted_at
      ? new Date(client.selection_submitted_at)
      : new Date();
    baseDate.setDate(baseDate.getDate() + 10);
    return formatDateIndo(baseDate.toISOString().split('T')[0]);
  }, [client?.editing_deadline, client?.selection_submitted_at]);

  // Calculate dynamic days remaining for Final Delivery 7-day link expiry (Stage 6)
  const finalAccessDaysRemaining = useMemo(() => {
    if (!client?.final_access_expires_at) return 7;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiry = new Date(client.final_access_expires_at);
    expiry.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, Math.min(7, diffDays));
  }, [client?.final_access_expires_at]);

  // Auto-close Stage 6 access & advance to Stage 7 once 7 days have passed
  useEffect(() => {
    if (
      isLoggedIn &&
      client &&
      client.status === 'final_access' &&
      client.final_access_expires_at &&
      finalAccessDaysRemaining <= 0
    ) {
      onCompleteFinalAccess(client.id);
    }
  }, [isLoggedIn, client?.id, client?.status, client?.final_access_expires_at, finalAccessDaysRemaining]);

  // Multi-device ID & PIN Authentication (Cloud Supabase + Express API + local fallback)
  // Pembatas percobaan login: 5 kali salah → dikunci 10 menit (per perangkat/browser)
  useEffect(() => {
    if (isLoggedIn) {
      try {
        localStorage.removeItem(LOGIN_GUARD_KEY);
      } catch {
        /* abaikan */
      }
    }
  }, [isLoggedIn]);

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');

    const guard = readLoginGuard();
    if (guard.lockUntil > Date.now()) {
      const mins = Math.ceil((guard.lockUntil - Date.now()) / 60000);
      setLoginError(
        `Terlalu banyak percobaan yang salah. Demi keamanan, login dikunci sementara. Coba lagi dalam ${mins} menit, atau hubungi admin bila lupa ID/PIN.`
      );
      return;
    }

    const query = inputOrderId.trim().toLowerCase();
    const pin = inputPin.trim();

    if (!query || !pin) {
      setLoginError('Masukkan ID Klien dan PIN akses terlebih dahulu.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const [apiRes, cloudRes] = await Promise.all([
        supabase
          ? Promise.resolve(null)
          : fetch('/api/portal/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ clientIdQuery: query, pin })
            }).catch(() => null),
        fetchPortalCardByCredentials(query, pin).catch(() => null)
      ]);

      let apiClient: ClientBooking | null = null;
      let apiTxs: Transaction[] | null = null;
      let apiAddons: AddOnItem[] | null = null;

      if (apiRes && apiRes.ok) {
        const data = (await apiRes.json()) as {
          ok?: boolean;
          client?: ClientBooking;
          transactions?: Transaction[];
          addons?: AddOnItem[];
        };
        if (data.ok && data.client) {
          apiClient = data.client;
          apiTxs = Array.isArray(data.transactions) ? data.transactions : null;
          apiAddons = Array.isArray(data.addons) ? data.addons : null;
        }
      }

      if (cloudRes?.card) {
        const c = cloudRes.card;
        const cloudClient: ClientBooking = {
          id: c.client_id,
          order_id: c.order_id,
          client_id_display: c.client_id_display,
          booking_year: c.booking_year,
          booking_sequence: 0,
          status: c.status,
          booking_date: '',
          photo_date: c.photo_date,
          session_time: c.session_time,
          region_id: c.region_id,
          package_id: '',
          package_name: c.package_name,
          package_price: c.package_price,
          total_price: c.total_price,
          selected_addons: c.selected_addons,
          client_name: c.client_name,
          campus: c.campus,
          photo_location: c.photo_location,
          photographer: 'Tim Bestari',
          phone: '',
          payment_status: c.payment_status,
          paid_amount: c.paid_amount,
          file_uploaded: c.status !== 'confirmed' && c.status !== 'photo_session',
          selection_submitted:
            c.status === 'selection_submitted' ||
            c.status === 'editing' ||
            c.status === 'final_access' ||
            c.status === 'completed',
          editing_finished: c.status === 'final_access' || c.status === 'completed',
          notes: '',
          drive_folder_url: c.drive_folder_url || '',
          drive_jpg_folder_url: c.drive_jpg_folder_url,
          drive_edited_folder_url: c.drive_edited_folder_url,
          drive_announcement_folder_url: (
            c as unknown as { drive_announcement_folder_url?: string }
          ).drive_announcement_folder_url,
          edit_quota: c.edit_quota,
          selected_photo_ids: c.selected_photo_ids || [],
          selection_deadline: c.selection_deadline,
          editing_deadline: c.editing_deadline,
          final_access_expires_at: c.final_access_expires_at,
          feedback_rating: c.feedback_rating,
          feedback_comment: c.feedback_comment,
          feedback_skipped: c.feedback_skipped,
          invoice_number: c.invoice_number,
          invoice_issued_at: c.invoice_issued_at,
          portal_pin_hash: '',
          portal_pin_display: pin,
          unique_token: '',
          created_at: '',
          updated_at: c.updated_at
        };

        const cloudTxs: Transaction[] = (c.portal_transactions || []).map(t => ({
          id: t.id,
          date: t.date,
          client_id: c.client_id,
          client_name: c.client_name,
          order_id: c.order_id,
          type: t.type,
          amount: t.amount,
          payment_method: t.payment_method,
          status: t.status,
          created_at: t.date
        }));

        const useCloud =
          !apiClient ||
          new Date(cloudClient.updated_at).getTime() >= new Date(apiClient.updated_at).getTime();

        const rawGallery = (c as unknown as { gallery_files?: unknown }).gallery_files;
        setServerGalleryFiles(normalizeMirroredGallery(rawGallery));
        setPortalCardHash(cloudRes.cardHash);
        const chosen = useCloud ? cloudClient : apiClient!;
        setServerClient(chosen);
        setServerTransactions(useCloud ? cloudTxs : apiTxs);
        setServerAddons(cloudRes.addons.length > 0 ? cloudRes.addons : apiAddons);
        setSelectedClientId(chosen.id);
        setIsLoggedIn(true);
        setIsPickingPhotos(false);
        return;
      }

      if (apiClient) {
        setServerGalleryFiles([]);
        setPortalCardHash(null);
        setServerClient(apiClient);
        setServerTransactions(apiTxs);
        setServerAddons(apiAddons);
        setSelectedClientId(apiClient.id);
        setIsLoggedIn(true);
        setIsPickingPhotos(false);
        return;
      }

      const found = supabase
        ? undefined
        : clients.find(c => {
            const matchesId =
              c.client_id_display.toLowerCase() === query ||
              c.order_id.toLowerCase() === query;
            const matchesPin = c.portal_pin_display === pin;
            return matchesId && matchesPin;
          });

      if (found) {
        setServerGalleryFiles([]);
        setPortalCardHash(null);
        setServerClient(found);
        setSelectedClientId(found.id);
        setIsLoggedIn(true);
        setIsPickingPhotos(false);
      } else {
        const fails = readLoginGuard().fails + 1;
        if (fails >= LOGIN_MAX_ATTEMPTS) {
          writeLoginGuard({ fails: 0, lockUntil: Date.now() + LOGIN_LOCK_MINUTES * 60000 });
          setLoginError(
            `Salah ${LOGIN_MAX_ATTEMPTS} kali. Demi keamanan, login dikunci ${LOGIN_LOCK_MINUTES} menit. Hubungi admin bila lupa ID/PIN.`
          );
        } else {
          writeLoginGuard({ fails, lockUntil: 0 });
          setLoginError(
            `ID Klien atau PIN akses tidak valid. Pastikan ID (contoh: 001 / INV001-120127) dan PIN 4-digit tanggal booking (DDMM) sudah benar. Sisa percobaan: ${LOGIN_MAX_ATTEMPTS - fails}.`
          );
        }
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Status pengiriman aksi klien (pilih foto, feedback) ke Supabase
  const [sendStatus, setSendStatus] = useState<PortalSendStatus | null>(null);

  useEffect(() => {
    if (!isLoggedIn) return;
    void flushPendingPortalActions(setSendStatus);
    const onOnline = () => void flushPendingPortalActions(setSendStatus);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [isLoggedIn]);

  useEffect(() => {
    if (sendStatus !== 'sent') return;
    const t = window.setTimeout(() => setSendStatus(null), 3500);
    return () => window.clearTimeout(t);
  }, [sendStatus]);

  const syncPortalActionToServer = async (
    action:
      | 'start_selection'
      | 'submit_selection'
      | 'complete_final'
      | 'submit_feedback'
      | 'skip_feedback'
      | 'request_edit',
    payload: Record<string, unknown> = {}
  ) => {
    if (!client) return;

    if (portalCardHash) {
      void submitPortalActionReliably(
        {
          cardHash: portalCardHash,
          clientId: client.id,
          action,
          selectedIds: Array.isArray(payload.selectedIds)
            ? (payload.selectedIds as string[])
            : undefined,
          rating: typeof payload.rating === 'number' ? payload.rating : undefined,
          comment: typeof payload.comment === 'string' ? payload.comment : undefined
        },
        setSendStatus
      );
    }

    // Perbarui state portal langsung di layar HP klien (optimistic update)
    setServerClient(prev => {
      if (!prev) return prev;
      const nowIso = new Date().toISOString();
      if (action === 'start_selection') {
        const deadline = new Date();
        deadline.setDate(deadline.getDate() + 5);
        return {
          ...prev,
          status: 'selection_pending',
          file_uploaded: true,
          selection_deadline: deadline.toISOString().split('T')[0],
          updated_at: nowIso
        };
      }
      if (action === 'submit_selection') {
        const editingDeadline = new Date();
        editingDeadline.setDate(editingDeadline.getDate() + 10);
        const ids = Array.isArray(payload.selectedIds) ? (payload.selectedIds as string[]) : [];
        return {
          ...prev,
          status: 'editing',
          selection_submitted: true,
          selected_photo_ids: ids,
          selected_photos_count: ids.length,
          selection_submitted_at: nowIso.split('T')[0],
          editing_deadline: editingDeadline.toISOString().split('T')[0],
          updated_at: nowIso
        };
      }
      if (action === 'complete_final') {
        return { ...prev, status: 'completed', updated_at: nowIso };
      }
      if (action === 'submit_feedback') {
        return {
          ...prev,
          status: 'completed',
          ...(typeof payload.rating === 'number' ? { feedback_rating: payload.rating } : {}),
          feedback_comment: typeof payload.comment === 'string' ? payload.comment : '',
          feedback_skipped: false,
          updated_at: nowIso
        };
      }
      if (action === 'skip_feedback') {
        return { ...prev, status: 'completed', feedback_skipped: true, updated_at: nowIso };
      }
      return prev;
    });

    try {
      const res = await fetch('/api/portal/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ clientId: client.id, action, ...payload })
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; client?: ClientBooking };
        if (data.ok && data.client) {
          setServerClient(data.client);
        }
      }
    } catch {
      // Cloud Supabase submission and local callback still apply cleanly
    }
  };

  const handleLogoutPortal = () => {
    setIsLoggedIn(false);
    setSelectedClientId('');
    setPortalCardHash(null);
    setServerClient(null);
    setServerTransactions(null);
    setServerAddons(null);
    setServerGalleryFiles([]);
    setInputOrderId('');
    setInputPin('');
    setLoginError('');
    setIsPickingPhotos(false);
  };

  // Toggle photo selection up to package quota
  const handleToggleSelectPhoto = (photoId: string) => {
    if (!client || (client.status !== 'selection_pending' && client.status !== 'file_uploaded')) {
      return;
    }

    if (selectedPhotos.includes(photoId)) {
      setSelectedPhotos(prev => prev.filter(id => id !== photoId));
    } else {
      if (selectedPhotos.length >= editQuota) {
        return;
      }
      setSelectedPhotos(prev => [...prev, photoId]);
    }
  };

  // Submit selected photo list -> directly moves client into Stage 5 (05 Editing Process)
  const handleSubmitPhotoList = () => {
    if (!client || (client.status !== 'selection_pending' && client.status !== 'file_uploaded')) {
      return;
    }
    if (selectedPhotos.length === 0) return;

    void syncPortalActionToServer('submit_selection', { selectedIds: selectedPhotos });
    onSubmitPhotoSelection(client.id, selectedPhotos);
    setIsPickingPhotos(false);
  };

  // Submit optional review & rating -> automatically ensures status is 07 Completed in Main Database
  const handleSaveReview = () => {
    if (!client || (client.status !== 'completed' && client.status !== 'final_access')) return;
    if (rating === 0 && !feedbackComment.trim()) return;
    const cleanComment = feedbackComment.trim();
    const validRating = rating > 0 ? rating : undefined;
    void syncPortalActionToServer('submit_feedback', { rating: validRating, comment: cleanComment });
    onSubmitFeedback(client.id, validRating, cleanComment);
    setReviewSubmitted(true);
    setReviewSkipped(false);
  };

  // Skip optional review in Stage 7
  const handleSkipReview = () => {
    if (!client || (client.status !== 'completed' && client.status !== 'final_access')) return;
    void syncPortalActionToServer('skip_feedback');
    onSkipFeedback(client.id);
    setReviewSkipped(true);
    setReviewSubmitted(false);
  };

  useEffect(() => {
    if (!client?.id) {
      setLocalChangeReq(null);
      return;
    }
    try {
      const raw = localStorage.getItem(`bestari_portal_edit_req_${client.id}`);
      if (!raw) {
        setLocalChangeReq(null);
        return;
      }
      const saved = JSON.parse(raw) as ClientChangeRequest;
      // If server data already matches all proposed values, mark as approved locally
      const p = saved.proposed || {};
      const allApplied =
        (!p.photo_date || p.photo_date === client.photo_date) &&
        (!p.session_time || p.session_time === client.session_time) &&
        (!p.campus || p.campus === client.campus) &&
        (p.photo_location === undefined || p.photo_location === (client.photo_location || '')) &&
        (!p.package_name || p.package_name === client.package_name);
      if (saved.status === 'pending' && allApplied) {
        const approvedReq: ClientChangeRequest = { ...saved, status: 'approved' };
        setLocalChangeReq(approvedReq);
        localStorage.setItem(`bestari_portal_edit_req_${client.id}`, JSON.stringify(approvedReq));
      } else {
        setLocalChangeReq(saved);
      }
    } catch {
      setLocalChangeReq(null);
    }
  }, [
    client?.id,
    client?.photo_date,
    client?.session_time,
    client?.campus,
    client?.photo_location,
    client?.package_name
  ]);

  const activeChangeRequest: ClientChangeRequest | undefined =
    client?.fg_workflow?.change_request || localChangeReq || undefined;

  const handleSubmitEditRequest = (
    proposed: ClientChangeRequestProposal,
    reason: string
  ) => {
    if (!client) return;
    const nowIso = new Date().toISOString();
    const pendingReq: ClientChangeRequest = {
      id: `creq-${Date.now()}`,
      status: 'pending',
      requested_at: nowIso,
      reason: reason || undefined,
      proposed
    };
    setLocalChangeReq(pendingReq);
    try {
      localStorage.setItem(`bestari_portal_edit_req_${client.id}`, JSON.stringify(pendingReq));
    } catch {
      // ignore storage quota
    }
    void syncPortalActionToServer('request_edit', {
      comment: JSON.stringify({ reason, proposed })
    });
    if (onRequestClientEdit) {
      onRequestClientEdit(client.id, proposed, reason);
    }
  };

  // 1. MANDATORY LOGIN SCREEN (No demo bypass, no auto-login)
  const showLoginScreen = !isLoggedIn || !client;
  useEffect(() => {
    if (!showLoginScreen) return;
    document.body.classList.add('booking-calm');
    return () => document.body.classList.remove('booking-calm');
  }, [showLoginScreen]);
  if (showLoginScreen) {
    return (
      <div className="min-h-screen bg-[#07080B] text-[#F2F1ED] flex flex-col justify-between p-4 sm:p-8 relative overflow-hidden font-['DM_Sans']">
        <div aria-hidden="true" className="fixed inset-0">
          <div className="absolute inset-y-0 left-0 right-0 md:-left-[28%]">
            <div
              className="banner-kenburns absolute inset-0 bg-cover"
              style={{
                backgroundImage: "url('/images/bestari/hero-photo.jpg')",
                backgroundPosition: '70% 30%'
              }}
            />
            <div className="hero-lightsweep absolute inset-0" />
          </div>
          <EmberSparks count={30} />
          <div className="home-veil absolute inset-0" />
        </div>

        <header className="flex items-center justify-between max-w-5xl w-full mx-auto z-10">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#171A20] border border-[#C5A572]/40 flex items-center justify-center text-[#C5A572]">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-widest uppercase font-['Plus_Jakarta_Sans'] text-[#F2F1ED]">
                Bestari Graduation
              </span>
              <span className="block text-[10px] text-[#C5A572] font-mono">CLIENT PORTAL 2027</span>
            </div>
          </div>

          <button
            onClick={onExitPortal}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#9296A0] hover:text-[#F2F1ED] bg-[#171A20] hover:bg-[#1D2027] border border-[#292D35] rounded-lg transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Admin</span>
          </button>
        </header>

        <div className="max-w-md w-full mx-auto my-12 bg-[#0B0D12]/80 backdrop-blur-xl border border-[#C5A572]/30 rounded-3xl p-7 sm:p-8 shadow-2xl relative z-10 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#C5A572]/15 text-[#D8C49D] text-xs font-semibold rounded-full border border-[#C5A572]/30">
              <Lock className="w-3.5 h-3.5 text-[#C5A572]" />
              <span>Akses Terkunci · ID & PIN Diperlukan</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#F2F1ED] tracking-tight">
              Masuk Portal Wisudawan
            </h1>
            <p className="text-xs text-[#9296A0] leading-relaxed">
              Masukkan <strong>ID Klien (3 angka awal)</strong> dan <strong>PIN 6-digit (tanggal booking DDMMYY, mis. 120127)</strong> yang dikirim oleh Admin Bestari melalui WhatsApp.
            </p>
          </div>

          <form onSubmit={handleManualLogin} className="space-y-4 text-xs">
            {loginError && (
              <div className="p-3 bg-rose-950/60 border border-rose-800 text-rose-300 rounded-xl text-xs leading-relaxed">
                {loginError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[#9296A0] font-semibold uppercase tracking-wider block">
                ID Klien (3 Angka Awal atau Order ID)
              </label>
              <input
                type="text"
                placeholder="Contoh: 001 atau INV001-120127"
                value={inputOrderId}
                onChange={e => setInputOrderId(e.target.value)}
                required
                autoComplete="off"
                className="w-full px-3.5 py-2.5 bg-[#111318] border border-[#292D35] rounded-xl text-[#F2F1ED] font-mono text-sm focus:outline-none focus:border-[#C5A572] transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[#9296A0] font-semibold uppercase tracking-wider block">
                PIN Akses 6-Digit (Tanggal Booking DDMMYY)
              </label>
              <input
                type="password"
                placeholder="Masukkan 6 digit PIN (contoh: 120127)"
                maxLength={6}
                value={inputPin}
                onChange={e => setInputPin(e.target.value)}
                required
                autoComplete="off"
                className="w-full px-3.5 py-2.5 bg-[#111318] border border-[#292D35] rounded-xl text-[#F2F1ED] font-mono text-sm tracking-widest focus:outline-none focus:border-[#C5A572] transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-4 px-4 text-sm font-extrabold uppercase tracking-widest text-[#0B0C0F] bg-[#E3C58B] hover:bg-[#F3E2BC] rounded-xl shadow-[0_0_0_1px_rgba(243,226,188,0.6),0_12px_36px_-8px_rgba(232,167,107,0.85)] transition-all active:scale-[0.98] flex items-center justify-center gap-2.5 disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              <span>{isLoggingIn ? 'Memverifikasi...' : 'Verifikasi & Masuk Portal'}</span>
            </button>
          </form>

          <div className="pt-2 border-t border-[#252A36] text-center">
            <button
              type="button"
              onClick={() => setShowLoginHelpCenter(!showLoginHelpCenter)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C5A572] hover:text-[#D8C49D] transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>
                {showLoginHelpCenter
                  ? 'Tutup Client Help Center (FAQ)'
                  : 'Butuh Bantuan? Buka Client Help Center (FAQ)'}
              </span>
            </button>
          </div>
        </div>

        {showLoginHelpCenter && (
          <div className="max-w-3xl w-full mx-auto mb-10 relative z-10 animate-in fade-in duration-200">
            <ClientHelpCenter compact />
          </div>
        )}

        <footer className="text-center text-xs text-[#666B76] z-10">
          BESTARI GRADUATION · #WhereDreamsMeetReality
        </footer>
      </div>
    );
  }

  // 2. LOGGED-IN PORTAL — STRICTLY LOCKED TO CLIENT'S CURRENT ADMIN-APPROVED STAGE
  const currentStep = getStepNumberFromStatus(client.status);
  const remainingBalance = Math.max(
    0,
    (client.total_price || client.package_price) - client.paid_amount
  );

  return (
    <div className="min-h-screen bestari-canvas-bg text-[#F2F1ED] font-['DM_Sans'] pb-24 selection:bg-[#C5A572]/20">
      {/* Top Navbar */}
      <div className="sticky top-0 z-40 bg-[#090B10]/85 backdrop-blur-xl border-b border-[#252A36] px-4 lg:px-8 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#171A20] border border-[#C5A572]/40 flex items-center justify-center text-[#C5A572]">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold tracking-widest uppercase font-['Plus_Jakarta_Sans'] text-[#F2F1ED]">
                Bestari Graduation
              </span>
              <span className="block text-[10px] text-[#C5A572] font-mono">
                {client.client_name} · ID {client.client_id_display} ({client.order_id})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                downloadInvoicePdf(
                  client,
                  serverTransactions ?? transactions,
                  serverAddons ?? addons
                );
              }}
              className="px-3 py-1.5 text-xs font-semibold text-[#D8C49D] bg-[#12151D] hover:bg-[#1D2027] border border-[#C5A572]/35 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-[#C5A572]" />
              <span className="hidden sm:inline">Invoice PDF</span>
            </button>

            <button
              type="button"
              onClick={() => {
                document
                  .getElementById('client-help-center')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="px-3 py-1.5 text-xs font-semibold text-[#D8C49D] bg-[#12151D] hover:bg-[#1D2027] border border-[#C5A572]/35 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#C5A572]" />
              <span className="hidden sm:inline">Help Center</span>
            </button>

            <button
              onClick={handleLogoutPortal}
              className="px-3 py-1.5 text-xs font-semibold text-[#F2F1ED] bg-[#171A20] hover:bg-[#1D2027] border border-[#292D35] rounded-lg transition-colors flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5 text-[#C5A572]" />
              <span>Keluar Portal</span>
            </button>

            <button
              onClick={onExitPortal}
              className="px-3 py-1.5 text-xs font-semibold text-[#0B0C0F] bg-[#C5A572] hover:bg-[#D8C49D] rounded-lg transition-colors flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kembali ke Admin</span>
            </button>
          </div>
        </div>
      </div>

      {/* NON-INTERACTIVE 7-STAGE LOCKED PROGRESS TRACKER */}
      <div className="bg-[#0D1017]/85 backdrop-blur-md border-b border-[#252A36] px-4 py-3 overflow-x-auto">
        <div className="max-w-5xl mx-auto flex items-center gap-2 text-xs">
          {PORTAL_STEPS.map(s => {
            const isCompleted = s.step < currentStep;
            const isActive = s.step === currentStep;
            const isLocked = s.step > currentStep;

            return (
              <div
                key={s.step}
                title={
                  isActive
                    ? 'Tahap aktif Anda saat ini'
                    : isCompleted
                    ? 'Tahap ini sudah selesai (tidak dapat kembali)'
                    : 'Tahap ini terkunci — menunggu persetujuan Admin'
                }
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border flex items-center gap-1.5 select-none ${
                  isActive
                    ? 'bg-[#C5A572] text-[#0B0C0F] border-[#C5A572] shadow-sm font-bold'
                    : isCompleted
                    ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/50'
                    : 'bg-[#111318] text-[#666B76] border-[#292D35]/70 opacity-65'
                }`}
              >
                {isCompleted && <Check className="w-3 h-3 shrink-0" />}
                {isLocked && <Lock className="w-3 h-3 shrink-0" />}
                <span>{s.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {/* Status Pengajuan Edit Data Klien */}
        {activeChangeRequest && (
          <div
            className={`rounded-2xl p-4 sm:p-5 border text-xs space-y-2 ${
              activeChangeRequest.status === 'pending'
                ? 'bg-amber-950/35 border-amber-500/40 text-amber-100'
                : activeChangeRequest.status === 'approved'
                ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-100'
                : 'bg-rose-950/40 border-rose-500/40 text-rose-100'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="font-bold text-sm">
                {activeChangeRequest.status === 'pending' &&
                  'Pengajuan Perubahan Data Sedang Ditinjau Admin'}
                {activeChangeRequest.status === 'approved' &&
                  'Pengajuan Perubahan Data Disetujui (ACC)'}
                {activeChangeRequest.status === 'rejected' &&
                  'Pengajuan Perubahan Data Ditolak Admin'}
              </div>
              {activeChangeRequest.status !== 'pending' && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalChangeReq(null);
                    try {
                      localStorage.removeItem(`bestari_portal_edit_req_${client.id}`);
                    } catch {
                      // ignore
                    }
                  }}
                  className="text-[11px] opacity-75 hover:opacity-100 underline cursor-pointer shrink-0"
                >
                  Tutup
                </button>
              )}
            </div>
            <p className="opacity-90 leading-relaxed">
              {activeChangeRequest.status === 'pending' &&
                'Admin Bestari sedang mengecek ketersediaan fotografer dan jadwal terbaru. Data resmi Anda akan diperbarui otomatis setelah disetujui.'}
              {activeChangeRequest.status === 'approved' &&
                'Perubahan jadwal/paket Anda sudah disetujui dan diterapkan pada data sesi foto di bawah.'}
              {activeChangeRequest.status === 'rejected' &&
                'Mohon maaf, pengajuan perubahan belum dapat disetujui sehingga jadwal/paket Anda tetap mengikuti data sebelumnya.'}
            </p>
            {activeChangeRequest.admin_note && (
              <div className="pt-1 text-[11px] font-medium">
                Catatan Admin: <span className="font-normal">{activeChangeRequest.admin_note}</span>
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
              {activeChangeRequest.proposed.photo_date && (
                <span className="px-2.5 py-1 rounded-lg bg-black/25 border border-white/10">
                  Tanggal diajukan: {formatDateIndo(activeChangeRequest.proposed.photo_date)}
                </span>
              )}
              {activeChangeRequest.proposed.session_time && (
                <span className="px-2.5 py-1 rounded-lg bg-black/25 border border-white/10">
                  Jam: {activeChangeRequest.proposed.session_time}
                </span>
              )}
              {activeChangeRequest.proposed.package_name && (
                <span className="px-2.5 py-1 rounded-lg bg-black/25 border border-white/10">
                  Paket: {activeChangeRequest.proposed.package_name}
                </span>
              )}
              {activeChangeRequest.proposed.campus && (
                <span className="px-2.5 py-1 rounded-lg bg-black/25 border border-white/10">
                  Kampus: {activeChangeRequest.proposed.campus}
                </span>
              )}
            </div>
          </div>
        )}
        {/* STAGE 1: "01 Booking Confirmed" */}
        {currentStep === 1 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="bg-[#171A20] border border-[#292D35] rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 left-0 h-1 bg-gradient-to-r from-transparent via-[#C5A572] to-transparent" />

              <div className="w-16 h-16 rounded-full bg-[#C5A572]/15 border border-[#C5A572]/40 flex items-center justify-center text-[#C5A572] mx-auto shadow-lg">
                <Calendar className="w-8 h-8" />
              </div>

              <div className="space-y-2 max-w-lg mx-auto">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#C5A572]/15 text-[#D8C49D] text-xs font-bold rounded-full border border-[#C5A572]/30">
                  <Sparkles className="w-3.5 h-3.5 text-[#C5A572]" />
                  <span>01 Booking Confirmed</span>
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F2F1ED] tracking-tight font-['Plus_Jakarta_Sans']">
                  Sesi Foto Anda Akan Dimulai Pada:
                </h1>
              </div>

              <div className="p-6 sm:p-8 bg-[#111318] border border-[#C5A572]/40 rounded-2xl max-w-md mx-auto space-y-3 shadow-inner">
                <div className="text-2xl sm:text-3xl font-extrabold text-[#C5A572] font-mono">
                  {formatDateIndo(client.photo_date)}
                </div>
                <div className="text-base sm:text-lg font-bold text-[#F2F1ED] font-mono">
                  Pukul {client.session_time} WIB
                </div>
                <div className="text-xs text-[#9296A0] pt-2 border-t border-[#292D35]/50 flex items-center justify-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#C5A572] shrink-0" />
                  <span>{client.campus}</span>
                </div>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(true)}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-full text-xs font-bold text-[#F6F1E6] bg-[#1C2230] hover:bg-[#252C3E] border border-[#C5A572]/50 hover:border-[#D8C49D] shadow-[0_10px_24px_-12px_rgba(197,165,114,0.45)] transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#C5A572]" />
                  <span>Edit Data</span>
                </button>
              </div>

              <p className="text-[11px] text-[#666B76] flex items-center justify-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#666B76]" />
                <span>Tahap selanjutnya hanya dapat dibuka oleh Admin Bestari saat sesi foto dimulai.</span>
              </p>
            </div>
          </div>
        )}

        {/* STAGE 2: "02 Photo Session" */}
        {currentStep === 2 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="bg-[#171A20] border border-[#292D35] rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-2xl relative overflow-hidden">
              <div className="w-16 h-16 rounded-full bg-blue-950/60 border border-blue-500/40 flex items-center justify-center text-blue-400 mx-auto shadow-lg">
                <Camera className="w-8 h-8" />
              </div>

              <div className="space-y-2 max-w-lg mx-auto">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-950/60 text-blue-300 text-xs font-bold rounded-full border border-blue-800/50">
                  <Camera className="w-3.5 h-3.5 text-blue-400" />
                  <span>02 Photo Session</span>
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F2F1ED] tracking-tight font-['Plus_Jakarta_Sans']">
                  Mohon Pelunasan & Persiapan Sesi Foto
                </h1>
                <p className="text-sm font-semibold text-[#D8C49D]">
                  Mohon untuk segera melakukan pelunasan sisa pembayaran paket Anda.
                </p>
                <p className="text-xs text-[#9296A0] leading-relaxed">
                  Mohon bersabar, nanti akan segera dihubungi oleh tim fotografer (FG) kami untuk koordinasi di lokasi.
                </p>
              </div>

              <div className="p-6 bg-[#111318] border border-[#292D35] rounded-2xl max-w-md mx-auto space-y-4 text-xs text-left">
                {/* Detail Klien: Nama, Kampus, Tanggal Sesi Foto */}
                <div className="space-y-2 pb-3 border-b border-[#292D35]/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#9296A0]">Nama Klien:</span>
                    <span className="text-[#F2F1ED] font-semibold text-right">
                      {client.client_name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#9296A0]">Kampus:</span>
                    <span className="text-[#F2F1ED] font-semibold text-right">
                      {client.campus}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#9296A0]">Tanggal Sesi Foto:</span>
                    <span className="text-[#F2F1ED] font-semibold text-right font-mono">
                      {formatDateIndo(client.photo_date)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pb-2 border-b border-[#292D35]/50">
                  <span className="text-[#9296A0]">Status Pembayaran:</span>
                  {client.payment_status === 'LUNAS' ? (
                    <span className="px-2.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-700/50 text-emerald-400 font-bold">
                      LUNAS
                    </span>
                  ) : (
                    <span className="font-mono text-base font-extrabold text-amber-300">
                      Sisa {formatRupiah(remainingBalance)}
                    </span>
                  )}
                </div>

                {client.payment_status !== 'LUNAS' && (
                  <div className="space-y-1">
                    <span className="text-[#666B76] block text-[10px] uppercase font-bold">
                      Rekening Resmi Pelunasan:
                    </span>
                    <div className="font-mono text-sm font-bold text-[#C5A572]">
                      SeaBank: 901507540052
                    </div>
                    <div className="text-[#F2F1ED] font-medium text-xs">
                      a/n Ivandra Bagus Pranata
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-[#292D35]/50 flex items-center justify-between text-[11px] text-[#9296A0]">
                  <span>Fotografer Bertugas:</span>
                  <span className="text-[#F2F1ED] font-semibold">
                    {client.photographer?.trim() && client.photographer !== 'Belum Ditugaskan'
                      ? client.photographer
                      : 'Menunggu penugasan tim FG'}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(true)}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl text-xs font-bold text-[#F6F1E6] bg-[#1C2230] hover:bg-[#252C3E] border border-[#C5A572]/50 hover:border-[#D8C49D] transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#C5A572]" />
                  <span>Edit Data</span>
                </button>
                <a
                  href={buildWhatsAppLink(
                    adminWaNumber,
                    `Halo Admin Bestari, saya ${client.client_name} (${client.order_id}) ingin konfirmasi pelunasan sesi foto wisuda.`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-3 text-xs font-bold text-emerald-400 bg-emerald-950/70 hover:bg-emerald-950 border border-emerald-700/60 rounded-xl transition-colors shadow-md"
                >
                  <Phone className="w-4 h-4" />
                  <span>Konfirmasi Pelunasan ke Admin (WhatsApp)</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 3: "03 Photo Gallery" */}
        {currentStep === 3 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="p-6 bg-[#171A20] border border-[#C5A572]/40 rounded-3xl space-y-4 shadow-xl">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                <div className="space-y-1.5 text-center lg:text-left">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#C5A572]/15 text-[#D8C49D] text-xs font-bold rounded-full border border-[#C5A572]/30">
                    <Sparkles className="w-3.5 h-3.5 text-[#C5A572]" />
                    <span>03 Photo Gallery</span>
                  </span>
                  <h2 className="text-xl font-bold text-[#F2F1ED]">
                    Hasil Foto Sesi Wisuda Anda Telah Diunggah!
                  </h2>
                  <p className="text-sm font-medium text-[#D8C49D] leading-relaxed max-w-xl">
                    Silakan cek Google Drive untuk melihat seluruh foto dengan kualitas penuh.
                  </p>
                  <p className="text-xs text-[#9296A0] leading-relaxed max-w-xl">
                    Mohon untuk segera memilih file editnya <strong>maksimal H+5</strong> setelah distribusi foto ini agar tim editor dapat langsung memproses foto Anda. Kuota edit Anda:{' '}
                    <strong className="text-[#C5A572]">{editQuota} foto</strong>.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void syncPortalActionToServer('start_selection');
                      onStartPhotoSelection(client.id);
                      setIsPickingPhotos(true);
                    }}
                    className="py-3 px-5 text-xs font-extrabold text-[#0B0C0F] bg-gradient-to-r from-[#C5A572] via-[#D8C49D] to-[#C5A572] hover:opacity-95 rounded-2xl transition-all shadow-lg active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Choose Photos to Edit</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <a
                    href={
                      client.drive_jpg_folder_url ||
                      client.drive_folder_url ||
                      'https://drive.google.com'
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="py-3 px-4 text-xs font-bold text-emerald-300 bg-emerald-950/60 hover:bg-emerald-950 border border-emerald-700/60 rounded-2xl transition-colors flex items-center justify-center gap-2"
                    title="Unduh seluruh foto mentah (JPG) dari Google Drive"
                  >
                    <Download className="w-4 h-4 text-emerald-400" />
                    <span>Download All</span>
                  </a>

                  <a
                    href={client.drive_folder_url || 'https://drive.google.com'}
                    target="_blank"
                    rel="noreferrer"
                    className="py-3 px-4 text-xs font-semibold text-[#F2F1ED] bg-[#111318] hover:bg-[#1D2027] border border-[#292D35] hover:border-[#C5A572]/50 rounded-2xl transition-colors flex items-center justify-center gap-2"
                    title="Buka folder Google Drive Anda di tab baru"
                  >
                    <ExternalLink className="w-4 h-4 text-[#C5A572]" />
                    <span>Buka Link Drive</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 4: "04 Photo Selection" */}
        {currentStep === 4 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {!isPickingPhotos ? (
              <div className="space-y-6">
                <div className="p-6 bg-[#171A20] border border-[#C5A572]/40 rounded-3xl space-y-4 shadow-xl">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                    <div className="space-y-1.5 text-center lg:text-left">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#C5A572]/15 text-[#D8C49D] text-xs font-bold rounded-full border border-[#C5A572]/30">
                        <Sparkles className="w-3.5 h-3.5 text-[#C5A572]" />
                        <span>04 Photo Gallery & Selection Terbuka</span>
                      </span>
                      <h2 className="text-xl font-bold text-[#F2F1ED]">
                        Hasil Foto Sesi Wisuda Anda Telah Diunggah!
                      </h2>
                      <p className="text-sm font-medium text-[#D8C49D] leading-relaxed max-w-xl">
                        Silakan cek Google Drive untuk melihat seluruh foto dengan kualitas penuh.
                      </p>
                      <p className="text-xs text-[#9296A0] leading-relaxed max-w-xl">
                        Mohon untuk segera memilih file editnya <strong>maksimal H+5</strong> setelah distribusi foto ini. Kuota edit paket Anda adalah{' '}
                        <strong className="text-[#C5A572]">{editQuota} foto</strong>.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsPickingPhotos(true)}
                        className="py-3 px-5 text-xs font-extrabold text-[#0B0C0F] bg-gradient-to-r from-[#C5A572] via-[#D8C49D] to-[#C5A572] hover:opacity-95 rounded-2xl transition-all shadow-lg active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Choose Photos to Edit</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>

                      <a
                        href={
                          client.drive_jpg_folder_url ||
                          client.drive_folder_url ||
                          'https://drive.google.com'
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="py-3 px-4 text-xs font-bold text-emerald-300 bg-emerald-950/60 hover:bg-emerald-950 border border-emerald-700/60 rounded-2xl transition-colors flex items-center justify-center gap-2"
                      >
                        <Download className="w-4 h-4 text-emerald-400" />
                        <span>Download All</span>
                      </a>

                      <a
                        href={client.drive_folder_url || 'https://drive.google.com'}
                        target="_blank"
                        rel="noreferrer"
                        className="py-3 px-4 text-xs font-semibold text-[#F2F1ED] bg-[#111318] hover:bg-[#1D2027] border border-[#292D35] hover:border-[#C5A572]/50 rounded-2xl transition-colors flex items-center justify-center gap-2"
                      >
                        <ExternalLink className="w-4 h-4 text-[#C5A572]" />
                        <span>Buka Link Drive</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="p-6 bg-[#171A20] border border-[#292D35] rounded-3xl space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#C5A572]/15 text-[#D8C49D] text-xs font-bold rounded-full border border-[#C5A572]/30">
                      <Check className="w-3.5 h-3.5 text-[#C5A572]" />
                      <span>04 Photo Selection</span>
                    </span>
                    <span className="text-xs font-mono text-[#9296A0]">
                      Maksimal Paket: {client.package_name} ({editQuota} Foto)
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-[#F2F1ED]">
                    Pilih Foto Terbaik Anda Untuk Diedit
                  </h2>
                  <p className="text-xs text-[#9296A0]">
                    Klik pada foto untuk memilih atau membatalkan pilihan. Jumlah maksimal foto edit sesuai paket Anda ({editQuota} foto). Setelah selesai, klik <strong>Kirim List Foto Edit</strong>.
                  </p>
                  <div className="text-[11px] font-mono text-[#C5A572]">
                    {isLoadingDriveGallery
                      ? 'Memuat daftar foto dari folder JPG...'
                      : isUsingLiveDriveGallery
                      ? `Galeri aktif · ${drivePhotos.length} file foto tersedia di folder JPG`
                      : 'Belum ada foto di folder JPG Google Drive'}
                  </div>
                </div>

                {/* Session Filter Tabs for Multi-Session Clients (JPG 1, JPG 2, ...) */}
                {Array.isArray(client.sessions) && client.sessions.length > 1 && samplePhotoGallery.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 bg-[#12151D]/90 border border-[#C5A572]/30 rounded-2xl p-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSessionTab('all');
                        setVisiblePhotoCount(GALLERY_PAGE_SIZE);
                      }}
                      className={`min-h-[36px] px-3.5 rounded-xl font-semibold border transition-colors cursor-pointer ${
                        activeSessionTab === 'all'
                          ? 'bg-[#C5A572] text-[#0B0C0F] border-[#C5A572]'
                          : 'bg-[#171A20] text-[#D8C49D] border-white/[0.1] hover:border-[#C5A572]/45'
                      }`}
                    >
                      Semua Sesi ({samplePhotoGallery.length})
                    </button>
                    {client.sessions.map(s => {
                      const count = samplePhotoGallery.filter(p => p.sessionNo === s.session_no).length;
                      const activeTab = activeSessionTab === s.session_no;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setActiveSessionTab(s.session_no);
                            setVisiblePhotoCount(GALLERY_PAGE_SIZE);
                          }}
                          className={`min-h-[36px] px-3.5 rounded-xl font-semibold border transition-colors cursor-pointer ${
                            activeTab
                              ? 'bg-[#C5A572] text-[#0B0C0F] border-[#C5A572]'
                              : 'bg-[#171A20] text-[#E8E5DE] border-white/[0.1] hover:border-[#C5A572]/45'
                          }`}
                        >
                          Sesi {s.session_no} · {s.package_name} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Filter & Search Bar for Large Galleries (500+ Photos) */}
                {samplePhotoGallery.length > 0 && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#12151D]/90 border border-[#292D35] rounded-2xl p-3 text-xs">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-[#9296A0] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={photoSearchQuery}
                        onChange={e => {
                          setPhotoSearchQuery(e.target.value);
                          setVisiblePhotoCount(GALLERY_PAGE_SIZE);
                        }}
                        placeholder="Cari kode foto (mis. DSC00204)..."
                        className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl bg-[#0B0D12] border border-white/[0.1] text-[#F2F1ED] placeholder:text-[#7E8596] focus:border-[#C5A572] outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowOnlySelected(prev => !prev);
                          setVisiblePhotoCount(GALLERY_PAGE_SIZE);
                        }}
                        className={`min-h-[38px] px-3.5 rounded-xl font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          showOnlySelected
                            ? 'bg-[#C5A572] text-[#0B0C0F] border-[#C5A572]'
                            : 'bg-[#171A20] text-[#D8C49D] border-[#C5A572]/35 hover:bg-[#1E222C]'
                        }`}
                      >
                        Dipilih ({selectedPhotos.length})
                      </button>
                      <span className="text-[11px] font-mono text-[#9296A0] whitespace-nowrap">
                        {visiblePhotoGallery.length}/{filteredPhotoGallery.length} foto
                      </span>
                    </div>
                  </div>
                )}

                {/* Selectable Photos Grid (40 per wave for smooth mobile performance) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4">
                  {samplePhotoGallery.length === 0 && galleryEmptyState}
                  {samplePhotoGallery.length > 0 && visiblePhotoGallery.length === 0 && (
                    <div className="col-span-2 sm:col-span-4 py-10 text-center text-xs text-[#9296A0] bg-[#171A20]/70 border border-[#292D35] rounded-2xl">
                      Tidak ada foto yang cocok dengan pencarian/filter saat ini.
                    </div>
                  )}
                  {visiblePhotoGallery.map(photo => {
                    const isSelected = selectedPhotos.includes(photo.id);
                    const isLimitReached = !isSelected && selectedPhotos.length >= editQuota;

                    return (
                      <div
                        key={photo.id}
                        onClick={() => handleToggleSelectPhoto(photo.id)}
                        className={`group relative aspect-[4/5] rounded-2xl overflow-hidden bg-[#171A20] border-2 transition-all shadow-lg ${
                          isSelected
                            ? 'border-[#C5A572] ring-2 ring-[#C5A572]/50 scale-[1.02] cursor-pointer'
                            : isLimitReached
                            ? 'border-[#292D35] opacity-45 cursor-not-allowed'
                            : 'border-[#292D35] hover:border-[#C5A572]/40 cursor-pointer'
                        }`}
                      >
                        <img
                          src={photo.src || undefined}
                          alt={photo.title}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80" />

                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            setLightboxImage(photo.fullSrc || photo.src);
                          }}
                          aria-label={`Perbesar foto ${photo.id}`}
                          title="Perbesar foto (HD)"
                          className="absolute top-3 left-3 w-7 h-7 rounded-full bg-black/60 hover:bg-black/85 border border-white/25 text-white/90 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>

                        <div className="absolute top-3 right-3">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold transition-all shadow-md ${
                              isSelected
                                ? 'bg-[#C5A572] text-[#0B0C0F] scale-110'
                                : 'bg-black/60 border border-white/40 text-transparent'
                            }`}
                          >
                            ✓
                          </div>
                        </div>

                        <div className="absolute bottom-3 left-3 right-3 text-xs">
                          <span className="font-mono text-[10px] text-[#C5A572] block">{photo.id}</span>
                          <span className="font-medium text-[#F2F1ED] truncate block">{photo.title}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Load More Bar for 500+ Photo Galleries */}
                <div className="pb-24 flex flex-col items-center gap-2">
                  {filteredPhotoGallery.length > visiblePhotoCount && (
                    <>
                      <button
                        type="button"
                        onClick={() => setVisiblePhotoCount(prev => prev + GALLERY_PAGE_SIZE)}
                        className="min-h-[44px] px-6 rounded-full text-xs font-bold text-[#F6F1E6] bg-[#1C2230] hover:bg-[#252C3E] border border-[#C5A572]/50 hover:border-[#D8C49D] shadow-lg transition-colors cursor-pointer"
                      >
                        Muat {Math.min(GALLERY_PAGE_SIZE, filteredPhotoGallery.length - visiblePhotoCount)} Foto Berikutnya (Tersisa {filteredPhotoGallery.length - visiblePhotoCount} foto)
                      </button>
                      <span className="text-[11px] text-[#8E95A7] font-mono">
                        Menampilkan {visiblePhotoGallery.length} dari {filteredPhotoGallery.length} foto · Thumbnail ringan aktif
                      </span>
                    </>
                  )}
                </div>

                {/* Fixed Bottom Selection Counter & Submit Bar */}
                <div className="fixed bottom-0 left-0 right-0 z-40 bg-[#101216]/95 backdrop-blur-md border-t border-[#292D35] p-4 shadow-2xl">
                  <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="text-xs text-[#9296A0]">Total Foto Dipilih:</div>
                      <div className="text-base sm:text-lg font-extrabold font-mono text-[#F2F1ED]">
                        <span
                          className={
                            selectedPhotos.length === editQuota ? 'text-emerald-400' : 'text-[#C5A572]'
                          }
                        >
                          {selectedPhotos.length}
                        </span>{' '}
                        / {editQuota} Foto
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleSubmitPhotoList}
                      disabled={selectedPhotos.length === 0}
                      className="py-3 px-6 text-xs sm:text-sm font-bold text-[#0B0C0F] bg-gradient-to-r from-[#C5A572] to-[#D8C49D] hover:opacity-95 rounded-xl transition-all shadow-md active:scale-95 disabled:opacity-40 flex items-center gap-2"
                    >
                      <Send className="w-4 h-4" />
                      <span>Kirim List Foto Edit</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STAGE 5: "05 Editing Process" */}
        {currentStep === 5 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="bg-[#171A20] border border-[#292D35] rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-2xl relative overflow-hidden">
              <div className="w-16 h-16 rounded-full bg-amber-950/60 border border-amber-500/40 flex items-center justify-center text-amber-400 mx-auto shadow-lg">
                <Clock className="w-8 h-8" />
              </div>

              <div className="space-y-2 max-w-lg mx-auto">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-950/60 text-amber-300 text-xs font-bold rounded-full border border-amber-800/50">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>05 Editing Process</span>
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F2F1ED] tracking-tight font-['Plus_Jakarta_Sans']">
                  Foto Sedang Dalam Proses Editing
                </h1>
                <p className="text-base font-bold text-[#C5A572]">
                  Maksimal pengerjaan edit H+10 (selesai maks tgl {editingMaxDateLabel} · Sisa H-{editingDaysRemaining} hari lagi), mohon bersabar.
                </p>
                <p className="text-xs text-[#9296A0] leading-relaxed">
                  Tim editor Bestari sedang melakukan color grading, retouching, dan finishing pada{' '}
                  <strong>{(client.selected_photo_ids || []).length || client.edit_quota} foto</strong> pilihan Anda.
                </p>
              </div>

              <div className="p-6 bg-[#111318] border border-[#292D35] rounded-2xl max-w-md mx-auto space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9296A0]">SLA Pengerjaan:</span>
                  <span className="font-mono text-[#F2F1ED] font-bold">Maksimal H+10</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9296A0]">Hitung Mundur Hari Ini:</span>
                  <span className="font-mono text-amber-400 font-extrabold text-sm">
                    H-{editingDaysRemaining}
                  </span>
                </div>
                <div className="w-full bg-[#1D2027] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-[#C5A572] to-amber-400 h-full transition-all"
                    style={{ width: `${Math.max(10, ((10 - editingDaysRemaining) / 10) * 100)}%` }}
                  />
                </div>
                <span className="text-[11px] text-[#666B76] block text-center font-mono">
                  Selesai Maksimal: {editingMaxDateLabel}
                </span>
              </div>

              {(client.drive_folder_url || client.drive_jpg_folder_url) && (
                <div className="max-w-md mx-auto space-y-2.5">
                  <a
                    href={client.drive_folder_url || client.drive_jpg_folder_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#E3C58B] hover:bg-[#F1DBAA] text-[#1A1308] text-sm font-extrabold transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Buka Folder Google Drive Anda</span>
                  </a>

                  {(client.drive_jpg_folder_url || client.drive_announcement_folder_url) && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {client.drive_jpg_folder_url && (
                        <a
                          href={client.drive_jpg_folder_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-[#111318] hover:bg-[#1D2027] border border-[#292D35] text-xs font-semibold text-[#D8C49D] inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-[#C5A572]" />
                          <span>Folder JPG</span>
                        </a>
                      )}
                      {client.drive_announcement_folder_url && (
                        <a
                          href={client.drive_announcement_folder_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-[#111318] hover:bg-[#1D2027] border border-[#292D35] text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Baca Announcement</span>
                        </a>
                      )}
                    </div>
                  )}

                  <p className="text-[11px] text-[#9296A0] leading-relaxed">
                    Di folder utama Anda tersedia subfolder <strong>JPG</strong>, <strong>Edited Files</strong>, dan <strong>Announcement</strong>. Sambil menunggu hasil edit, Anda tetap bisa melihat seluruh foto mentah serta membaca informasi pada folder Announcement.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STAGE 6: "06 Final Delivery" */}
        {currentStep === 6 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="bg-[#171A20] border border-[#C5A572]/50 rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-2xl relative overflow-hidden">
              <div className="w-16 h-16 rounded-full bg-[#C5A572]/20 border border-[#C5A572]/40 flex items-center justify-center text-[#C5A572] mx-auto shadow-lg">
                <Sparkles className="w-8 h-8" />
              </div>

              <div className="space-y-3 max-w-xl mx-auto">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#C5A572]/15 text-[#D8C49D] text-xs font-bold rounded-full border border-[#C5A572]/30">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#C5A572]" />
                  <span>06 Final Delivery</span>
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F2F1ED] tracking-tight font-['Plus_Jakarta_Sans']">
                  Foto Edit Anda Sudah Selesai!
                </h1>
                <p className="text-sm font-semibold text-[#F2F1ED] leading-relaxed">
                  Seluruh foto pada folder <strong>JPG</strong> dan <strong>Edited Files</strong> sudah tersedia di Google Drive pribadi Anda.
                </p>
                <div className="p-3.5 bg-amber-950/50 border border-amber-800/60 rounded-xl text-xs font-semibold text-amber-300 max-w-lg mx-auto flex items-center justify-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Mohon segera download & amankan file pribadi Anda — akses akan otomatis ditutup dalam{' '}
                    <strong className="font-mono">{finalAccessDaysRemaining} hari</strong> (batas 7 hari) dan otomatis lanjut ke tahap Review.
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl mx-auto pt-2">
                <a
                  href={client.drive_folder_url || 'https://drive.google.com'}
                  target="_blank"
                  rel="noreferrer"
                  className="py-3.5 px-5 bg-gradient-to-r from-[#C5A572] to-[#D8C49D] text-[#0B0C0F] font-bold text-xs rounded-xl shadow-lg hover:opacity-95 transition-all flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Download All (JPG & Edited Files)</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    void syncPortalActionToServer('complete_final');
                    onCompleteFinalAccess(client.id);
                  }}
                  className="py-3.5 px-5 bg-emerald-500 hover:bg-emerald-400 text-[#0B0C0F] font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Sudah Didownload → Isi Review</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {client.drive_jpg_folder_url && (
                  <a
                    href={client.drive_jpg_folder_url}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 px-3.5 bg-[#111318] hover:bg-[#252932] border border-[#292D35] text-[#F2F1ED] font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#C5A572]" />
                    <span>Subfolder JPG</span>
                  </a>
                )}

                {client.drive_edited_folder_url && (
                  <a
                    href={client.drive_edited_folder_url}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 px-3.5 bg-[#111318] hover:bg-[#252932] border border-[#292D35] text-[#F2F1ED] font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#C5A572]" />
                    <span>Subfolder Edited Files</span>
                  </a>
                )}

                {client.drive_announcement_folder_url && (
                  <a
                    href={client.drive_announcement_folder_url}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 px-3.5 bg-[#111318] hover:bg-[#252932] border border-[#292D35] text-[#F2F1ED] font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#C5A572]" />
                    <span>Announcement</span>
                  </a>
                )}

                <a
                  href={client.drive_folder_url || 'https://drive.google.com'}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 px-4 bg-[#111318] hover:bg-[#252932] border border-[#292D35] text-[#D8C49D] font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-2"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#C5A572]" />
                  <span>Buka Link Google Drive</span>
                </a>

                <a
                  href={buildWhatsAppLink(
                    adminWaNumber,
                    `Halo Admin Bestari, saya ${client.client_name} (${client.order_id}) sudah menerima link final delivery dan ingin konfirmasi.`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 px-4 bg-[#111318] hover:bg-[#252932] border border-[#292D35] text-[#F2F1ED] font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-2"
                >
                  <Phone className="w-3.5 h-3.5 text-[#C5A572]" />
                  <span>Hubungi Admin Bestari</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 7: "07 Finished" */}
        {currentStep === 7 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="bg-[#171A20] border border-[#292D35] rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-2xl relative overflow-hidden">
              <div className="w-16 h-16 rounded-full bg-emerald-950/60 border border-emerald-500/50 flex items-center justify-center text-emerald-400 mx-auto shadow-lg">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div className="space-y-2 max-w-lg mx-auto">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-950/60 text-emerald-300 text-xs font-bold rounded-full border border-emerald-800/50">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>07 Finished</span>
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F2F1ED] tracking-tight font-['Plus_Jakarta_Sans']">
                  Terima kasih sudah menggunakan jasa layanan Bestari!
                </h1>
                <p className="text-xs text-[#9296A0] leading-relaxed">
                  Suatu kehormatan bagi kami dapat mengabadikan momen kelulusan Anda. #WhereDreamsMeetReality
                </p>
              </div>

              <div className="p-6 sm:p-8 bg-[#111318] border border-[#292D35] rounded-2xl max-w-md mx-auto space-y-5 text-left">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#292D35]/70">
                  <div>
                    <span className="text-xs font-bold text-[#F2F1ED] block">
                      Penilaian Layanan & Fotografer
                    </span>
                    <span className="text-[11px] text-[#9296A0]">
                      Bersifat opsional — isi hanya jika berkenan
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#1D2027] text-[#D8C49D] border border-[#C5A572]/35 shrink-0">
                    Opsional
                  </span>
                </div>

                {client.photographer?.trim() && client.photographer !== 'Belum Ditugaskan' && (
                  <div className="px-3 py-2 bg-[#171A20] border border-[#292D35] rounded-xl flex items-center justify-between text-[11px]">
                    <span className="text-[#9296A0]">Fotografer yang bertugas:</span>
                    <span className="font-bold text-[#D8C49D] flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-[#C5A572]" />
                      <span>{client.photographer}</span>
                    </span>
                  </div>
                )}

                {reviewSkipped ? (
                  <div className="p-4 bg-[#171A20] border border-[#292D35] rounded-xl text-center space-y-2.5">
                    <p className="text-xs text-[#F2F1ED] font-medium">
                      Anda memilih untuk melewati pengisian rating. Terima kasih telah mempercayakan momen wisuda bersama Bestari!
                    </p>
                    <button
                      type="button"
                      onClick={() => setReviewSkipped(false)}
                      className="text-[11px] font-semibold text-[#C5A572] hover:underline cursor-pointer"
                    >
                      Ingin memberi rating sekarang?
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2 text-center">
                      <span className="text-xs font-semibold text-[#9296A0] block">
                        Pilih Bintang (1 - 5 · Opsional):
                      </span>
                      <div className="flex items-center justify-center gap-2">
                        {[1, 2, 3, 4, 5].map(star => {
                          const isFilled = (hoverRating || rating) >= star;
                          return (
                            <button
                              key={star}
                              type="button"
                              disabled={reviewSubmitted}
                              onMouseEnter={() => !reviewSubmitted && setHoverRating(star)}
                              onMouseLeave={() => setHoverRating(0)}
                              onClick={() =>
                                !reviewSubmitted && setRating(prev => (prev === star ? 0 : star))
                              }
                              className="p-1 transition-transform hover:scale-125 focus:outline-none disabled:hover:scale-100 cursor-pointer"
                              title={`Beri ${star} bintang`}
                            >
                              <Star
                                className={`w-7 h-7 transition-colors ${
                                  isFilled ? 'fill-[#C5A572] text-[#C5A572]' : 'text-[#292D35]'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                      <span className="text-[11px] font-mono font-bold text-[#C5A572] block min-h-[16px]">
                        {rating === 0 && 'Belum memilih bintang (Opsional)'}
                        {rating === 5 && '★★★★★ Sangat Memuaskan'}
                        {rating === 4 && '★★★★☆ Bagus'}
                        {rating === 3 && '★★★☆☆ Cukup Baik'}
                        {rating === 2 && '★★☆☆☆ Kurang'}
                        {rating === 1 && '★☆☆☆☆ Perlu Evaluasi'}
                      </span>
                      <p className="text-[10px] text-[#666B76] leading-relaxed">
                        Rating yang Anda berikan akan masuk ke rekapan penilaian Bestari Graduation & evaluasi performa fotografer.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[#9296A0] font-semibold text-xs uppercase tracking-wider block">
                        Komentar, Kritik & Saran (Opsional):
                      </label>
                      <textarea
                        rows={3}
                        disabled={reviewSubmitted}
                        placeholder="Tuliskan kritik, saran, atau kesan Anda menggunakan layanan Bestari..."
                        value={feedbackComment}
                        onChange={e => setFeedbackComment(e.target.value)}
                        className="w-full p-3 bg-[#171A20] border border-[#292D35] rounded-xl text-xs text-[#F2F1ED] focus:outline-none focus:border-[#C5A572] transition-colors disabled:opacity-75"
                      />
                    </div>

                    {reviewSubmitted ? (
                      <div className="p-3 bg-emerald-950/60 border border-emerald-800 text-emerald-300 text-xs font-semibold text-center rounded-xl">
                        ✓ Terima kasih! Ulasan Anda telah tersimpan ke rekapan layanan Bestari
                        {client.photographer?.trim() && client.photographer !== 'Belum Ditugaskan'
                          ? ` & performa FG ${client.photographer}.`
                          : '.'}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={handleSaveReview}
                          disabled={rating === 0 && !feedbackComment.trim()}
                          className="w-full py-3 px-4 text-xs font-bold text-[#0B0C0F] bg-gradient-to-r from-[#C5A572] to-[#D8C49D] hover:opacity-95 rounded-xl transition-all shadow-md active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Kirim Penilaian & Kritik Saran</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleSkipReview}
                          className="w-full py-2.5 px-4 text-xs font-semibold text-[#9296A0] hover:text-[#F2F1ED] bg-[#171A20] hover:bg-[#1D2027] border border-[#292D35] rounded-xl transition-colors cursor-pointer"
                        >
                          Lewati (Tidak Perlu Memberi Rating)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* CLIENT HELP CENTER (FAQ) */}
        <ClientHelpCenter clientName={client.client_name} orderId={client.order_id} />
      </div>

      {/* Status Toast */}
      {sendStatus && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xl border max-w-[90vw] text-center ${
            sendStatus === 'sent'
              ? 'bg-emerald-950/95 text-emerald-300 border-emerald-700/60'
              : sendStatus === 'queued'
              ? 'bg-red-950/95 text-red-200 border-red-700/60'
              : 'bg-[#171A20]/95 text-[#D8C49D] border-[#C5A572]/40'
          }`}
        >
          {sendStatus === 'sending' && 'Mengirim ke studio...'}
          {sendStatus === 'retrying' && 'Koneksi bermasalah, mencoba mengirim ulang...'}
          {sendStatus === 'sent' && 'Terkirim ke studio'}
          {sendStatus === 'queued' &&
            'Belum terkirim. Jangan tutup halaman ini; akan dicoba lagi otomatis saat koneksi pulih.'}
        </div>
      )}

      {/* Edit Data Request Modal */}
      <ClientEditRequestModal
        isOpen={isEditModalOpen}
        client={client}
        packages={packages}
        onClose={() => setIsEditModalOpen(false)}
        onSubmit={handleSubmitEditRequest}
      />

      {/* Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setLightboxImage(null)}
        >
          <button
            onClick={() => setLightboxImage(null)}
            className="absolute top-5 right-5 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxImage}
            alt="Preview Fullscreen"
            referrerPolicy="no-referrer"
            className="max-w-4xl max-h-[85vh] object-contain rounded-xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
