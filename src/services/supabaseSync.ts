import type { User, RealtimeChannel } from '@supabase/supabase-js';
import { isTransactionOfClient } from '../utils/transactions';
import { ADMIN_EMAIL, sha256Hex, supabase } from '../lib/supabase';
import { GOOGLE_OAUTH_SCOPES, getDriveAccessToken, listDriveFolderImages } from './googleDriveAuth';
import type {
  ActivityLogItem,
  AddOnItem,
  BookingRequest,
  ClientBooking,
  DriveConfigSettings,
  MessageTemplates,
  PackagePlan,
  PhotographerProfiles,
  RawUploadState,
  SystemNotification,
  Transaction
} from '../types';

export interface MirroredGalleryFile {
  id: string;
  name: string;
}

export interface BestariSnapshotPayload {
  clients: ClientBooking[];
  requests: BookingRequest[];
  transactions: Transaction[];
  packages: PackagePlan[];
  addons: AddOnItem[];
  logs: ActivityLogItem[];
  notifications: SystemNotification[];
  selectedYear: number;
  photographers: string[];
  photographerProfiles: PhotographerProfiles;
  messageTemplates: MessageTemplates;
  driveConfig: DriveConfigSettings;
}

export interface PortalSubmissionDoc {
  id: string;
  card_hash: string;
  client_id: string;
  action:
    | 'start_selection'
    | 'submit_selection'
    | 'complete_final'
    | 'submit_feedback'
    | 'skip_feedback'
    | 'request_edit';
  selected_ids?: string[];
  rating?: number;
  comment?: string;
  created_at: string;
}

export interface FgFieldUpdateDoc {
  id: string;
  board_hash: string;
  client_id: string;
  action: FgFieldAction;
  fg_name: string;
  created_at: string;
}

export type FgFieldAction = 'mark_photo_session' | 'mark_jpg_uploaded' | 'mark_raw_uploaded';

/** Detail lengkap klien untuk Portal Tim FG (kolom jsonb fg_detail di tabel fg_sessions). */
export interface FgSessionDetail {
  phone?: string;
  instagram?: string;
  addons?: string[];
  drive_raw_folder_url?: string;
  selection_submitted_at?: string;
  selected_photos_count?: number;
  raw?: RawUploadState;
}

export interface PortalCardDoc {
  card_hash?: string;
  client_id: string;
  order_id: string;
  client_id_display: string;
  booking_year: number;
  client_name: string;
  campus: string;
  region_id: 'malang' | 'surabaya';
  photo_location: string;
  photo_date: string;
  session_time: string;
  package_name: string;
  package_price: number;
  total_price: number;
  selected_addons: string[];
  payment_status: ClientBooking['payment_status'];
  paid_amount: number;
  status: ClientBooking['status'];
  edit_quota: number;
  selected_photo_ids: string[];
  selection_deadline?: string;
  editing_deadline?: string;
  final_access_expires_at?: string;
  drive_folder_url?: string;
  drive_jpg_folder_url?: string;
  drive_edited_folder_url?: string;
  gallery_files?: MirroredGalleryFile[];
  feedback_rating?: number;
  feedback_comment?: string;
  feedback_skipped?: boolean;
  invoice_number?: string;
  invoice_issued_at?: string;
  updated_at: string;
  portal_transactions: Array<{
    id: string;
    date: string;
    type: Transaction['type'];
    amount: number;
    payment_method: string;
    status: Transaction['status'];
  }>;
}

export interface FgSessionCardDoc {
  id: string;
  board_hash?: string;
  order_id: string;
  client_name: string;
  booking_year: number;
  region_id: 'malang' | 'surabaya';
  campus: string;
  photo_location: string;
  photo_date: string;
  session_time: string;
  package_name: string;
  edit_quota: number;
  photographer: string;
  status: ClientBooking['status'];
  notes?: string;
  drive_folder_url?: string;
  drive_jpg_folder_url?: string;
  drive_edited_folder_url?: string;
  selected_photo_ids: string[];
  editing_deadline?: string;
  fg_detail?: FgSessionDetail;
}

// Cache in-memory agar pemindaian folder Drive tidak berulang terlalu sering
const GALLERY_CACHE_TTL_MS = 2 * 60 * 1000;
const galleryMirrorCache = new Map<string, { fetchedAt: number; files: MirroredGalleryFile[] }>();
const knownGalleryByClientId = new Map<string, MirroredGalleryFile[]>();

async function resolveGalleryFilesForPortal(c: ClientBooking): Promise<MirroredGalleryFile[]> {
  const existing = knownGalleryByClientId.get(c.id) || [];
  const inGalleryStage = c.status === 'file_uploaded' || c.status === 'selection_pending';
  const targetFolder = (c.drive_jpg_folder_url || c.drive_folder_url || '').trim();

  if (!inGalleryStage || !targetFolder || !getDriveAccessToken()) {
    return existing;
  }

  const cached = galleryMirrorCache.get(targetFolder);
  if (cached && cached.files.length > 0 && Date.now() - cached.fetchedAt < GALLERY_CACHE_TTL_MS) {
    knownGalleryByClientId.set(c.id, cached.files);
    return cached.files;
  }

  try {
    const listing = await listDriveFolderImages(targetFolder);
    if (listing.ok && listing.photos.length > 0) {
      const mirrored = listing.photos.slice(0, 1500).map(p => ({
        id: p.id,
        name: p.name
      }));
      galleryMirrorCache.set(targetFolder, { fetchedAt: Date.now(), files: mirrored });
      knownGalleryByClientId.set(c.id, mirrored);
      return mirrored;
    }
  } catch {
    // Gunakan data gallery_files sebelumnya jika gagal membaca Drive
  }

  return existing;
}

export function isSupabaseAdminUser(user: User | null | undefined): boolean {
  if (!user || !user.email) return false;
  return user.email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function sanitizeForDb<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter(item => item !== undefined)
      .map(item => sanitizeForDb(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeForDb(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function signInAdminWithGoogleSupabase(): Promise<void> {
  if (!supabase) throw new Error('Konfigurasi Supabase belum terpasang.');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      scopes: GOOGLE_OAUTH_SCOPES.join(' '),
      queryParams: {
        access_type: 'offline',
        prompt: 'consent'
      }
    }
  });
  if (error) throw error;
}

/**
 * Kunci papan Portal FG (hash kode akses tim yang diatur di server).
 * Mengembalikan '' bila server menolak: jangan pernah menebak kode bawaan, karena data jadwal
 * akan masuk ke papan yang tidak dibuka FG (Portal FG tampak kosong).
 */
export async function getFgBoardHashFromServer(): Promise<string> {
  try {
    const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
    const accessToken = data.session?.access_token;
    const res = await fetch('/api/fg/board-key', {
      credentials: 'include',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined
    });
    if (res.ok) {
      const body = (await res.json()) as { boardHash?: string };
      if (body.boardHash && /^[a-f0-9]{64}$/.test(body.boardHash)) {
        return body.boardHash;
      }
    }
  } catch {
    // jaringan bermasalah: dicoba lagi pada sinkronisasi berikutnya
  }
  return '';
}

function buildPortalCardPayload(
  c: ClientBooking,
  transactions: Transaction[],
  galleryFiles: MirroredGalleryFile[]
): PortalCardDoc {
  const clientTxs = transactions
    .filter(t => isTransactionOfClient(t, c))
    .slice(0, 20)
    .map(t => ({
      id: t.id,
      date: t.date,
      type: t.type,
      amount: Number(t.amount || 0),
      payment_method: t.payment_method || 'Transfer Bank',
      status: t.status
    }));

  return sanitizeForDb({
    client_id: c.id,
    order_id: c.order_id,
    client_id_display: c.client_id_display,
    booking_year: Math.round(Number(c.booking_year || 2027)),
    client_name: c.client_name,
    campus: c.campus,
    region_id: c.region_id === 'surabaya' ? 'surabaya' : 'malang',
    photo_location: c.photo_location || '',
    photo_date: c.photo_date || '',
    session_time: c.session_time || '',
    package_name: c.package_name,
    package_price: Number(c.package_price || 0),
    total_price: Number(c.total_price || c.package_price || 0),
    selected_addons: Array.isArray(c.selected_addons) ? c.selected_addons.slice(0, 30) : [],
    payment_status: c.payment_status,
    paid_amount: Number(c.paid_amount || 0),
    status: c.status,
    edit_quota: Math.max(0, Math.round(Number(c.edit_quota || 0))),
    selected_photo_ids: Array.isArray(c.selected_photo_ids)
      ? c.selected_photo_ids.slice(0, 200)
      : [],
    selection_deadline: c.selection_deadline,
    editing_deadline: c.editing_deadline,
    final_access_expires_at: c.final_access_expires_at,
    drive_folder_url: c.drive_folder_url,
    drive_jpg_folder_url: c.drive_jpg_folder_url,
    drive_edited_folder_url: c.drive_edited_folder_url,
    gallery_files: galleryFiles.slice(0, 1500),
    feedback_rating: c.feedback_rating,
    feedback_comment: c.feedback_comment,
    feedback_skipped: c.feedback_skipped,
    invoice_number: c.invoice_number,
    invoice_issued_at: c.invoice_issued_at,
    updated_at: c.updated_at || new Date().toISOString(),
    portal_transactions: clientTxs
  });
}

function findPhotographerEmail(
  name: string,
  profiles?: PhotographerProfiles
): string {
  if (!profiles) return '';
  const direct = profiles[name]?.email?.trim();
  if (direct) return direct;
  const target = name.trim().toLowerCase();
  if (!target) return '';
  for (const [k, v] of Object.entries(profiles)) {
    if (k.trim().toLowerCase() === target && v?.email?.trim()) {
      return v.email.trim();
    }
  }
  return '';
}

function buildFgSessionPayloads(
  c: ClientBooking,
  boardHash: string,
  addons: AddOnItem[]
): FgSessionCardDoc[] {
  const resolveAddonNames = (ids?: string[]) =>
    (Array.isArray(ids) ? ids : [])
      .map(id => addons.find(a => a.id === id)?.name || id)
      .filter(Boolean)
      .slice(0, 30);

  const sessions = Array.isArray(c.sessions) && c.sessions.length > 1 ? c.sessions : null;
  if (sessions) {
    const allSelectedCodes = Array.isArray(c.selected_photo_ids) ? c.selected_photo_ids : [];
    const photoSessionMap = c.fg_workflow?.selected_photo_sessions || {};
    const hasSessionMap = Object.keys(photoSessionMap).length > 0;

    return sessions.map(sess => {
      const sessionCodes = hasSessionMap
        ? allSelectedCodes.filter(code => photoSessionMap[code] === sess.session_no)
        : allSelectedCodes;
      const sessionRawState =
        c.fg_workflow?.raw_sessions?.[sess.id] ||
        (sessionCodes.length > 0 ? c.fg_workflow?.raw : undefined);
      const combinedNotes = [sess.notes, c.notes]
        .map(n => (n || '').trim())
        .filter(Boolean)
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
        .join(' · ');

      return sanitizeForDb({
        id: `${c.id}::${sess.id}`,
        board_hash: boardHash,
        order_id: c.order_id,
        client_name: c.client_name,
        booking_year: Math.round(Number(c.booking_year || 2027)),
        region_id: c.region_id === 'surabaya' ? 'surabaya' : 'malang',
        campus: c.campus,
        photo_location: sess.photo_location || c.photo_location || '',
        photo_date: c.photo_date || '',
        session_time: sess.session_time || c.session_time || '',
        package_name: `${sess.package_name} (Sesi ${sess.session_no}/${sessions.length})`,
        edit_quota: Math.max(0, Math.round(Number(sess.edit_quota || 0))),
        photographer: (sess.photographer || '').trim() || 'Belum Ditugaskan',
        status: c.status,
        notes: combinedNotes || undefined,
        drive_folder_url: c.drive_folder_url,
        drive_jpg_folder_url: sess.drive_jpg_subfolder_url || c.drive_jpg_folder_url,
        drive_edited_folder_url: c.drive_edited_folder_url,
        selected_photo_ids: sessionCodes.slice(0, 200),
        editing_deadline: c.editing_deadline,
        fg_detail: {
          phone: c.phone || undefined,
          instagram: c.instagram || undefined,
          addons: resolveAddonNames(
            Array.isArray(sess.selected_addons) && sess.selected_addons.length > 0
              ? sess.selected_addons
              : c.selected_addons
          ),
          drive_raw_folder_url: sess.drive_raw_subfolder_url || c.drive_raw_folder_url || undefined,
          selection_submitted_at: c.selection_submitted_at || undefined,
          selected_photos_count: sessionCodes.length,
          raw: sessionRawState
            ? { ...sessionRawState, missing: sessionRawState.missing.slice(0, 100) }
            : undefined
        }
      });
    });
  }

  const rawPhotographer = (c.photographer || '').trim();
  const splitCombinedFgs =
    rawPhotographer && /[&+]/.test(rawPhotographer)
      ? rawPhotographer
          .split(/\s*[&+]\s*/)
          .map(n => n.trim())
          .filter(Boolean)
      : [];

  if (splitCombinedFgs.length > 1) {
    return splitCombinedFgs.map((fgName, idx) =>
      sanitizeForDb({
        id: `${c.id}::fg${idx + 1}`,
        board_hash: boardHash,
        order_id: c.order_id,
        client_name: c.client_name,
        booking_year: Math.round(Number(c.booking_year || 2027)),
        region_id: c.region_id === 'surabaya' ? 'surabaya' : 'malang',
        campus: c.campus,
        photo_location: c.photo_location || '',
        photo_date: c.photo_date || '',
        session_time: c.session_time || '',
        package_name: c.package_name,
        edit_quota: Math.max(0, Math.round(Number(c.edit_quota || 0))),
        photographer: fgName,
        status: c.status,
        notes: c.notes,
        drive_folder_url: c.drive_folder_url,
        drive_jpg_folder_url: c.drive_jpg_folder_url,
        drive_edited_folder_url: c.drive_edited_folder_url,
        selected_photo_ids: Array.isArray(c.selected_photo_ids)
          ? c.selected_photo_ids.slice(0, 200)
          : [],
        editing_deadline: c.editing_deadline,
        fg_detail: {
          phone: c.phone || undefined,
          instagram: c.instagram || undefined,
          addons: resolveAddonNames(c.selected_addons),
          drive_raw_folder_url: c.drive_raw_folder_url || undefined,
          selection_submitted_at: c.selection_submitted_at || undefined,
          selected_photos_count: c.selected_photos_count,
          raw: c.fg_workflow?.raw
            ? { ...c.fg_workflow.raw, missing: c.fg_workflow.raw.missing.slice(0, 100) }
            : undefined
        }
      })
    );
  }

  return [
    sanitizeForDb({
      id: c.id,
      board_hash: boardHash,
      order_id: c.order_id,
      client_name: c.client_name,
      booking_year: Math.round(Number(c.booking_year || 2027)),
      region_id: c.region_id === 'surabaya' ? 'surabaya' : 'malang',
      campus: c.campus,
      photo_location: c.photo_location || '',
      photo_date: c.photo_date || '',
      session_time: c.session_time || '',
      package_name: c.package_name,
      edit_quota: Math.max(0, Math.round(Number(c.edit_quota || 0))),
      photographer: rawPhotographer || 'Belum Ditugaskan',
      status: c.status,
      notes: c.notes,
      drive_folder_url: c.drive_folder_url,
      drive_jpg_folder_url: c.drive_jpg_folder_url,
      drive_edited_folder_url: c.drive_edited_folder_url,
      selected_photo_ids: Array.isArray(c.selected_photo_ids)
        ? c.selected_photo_ids.slice(0, 200)
        : [],
      editing_deadline: c.editing_deadline,
      fg_detail: {
        phone: c.phone || undefined,
        instagram: c.instagram || undefined,
        addons: resolveAddonNames(c.selected_addons),
        drive_raw_folder_url: c.drive_raw_folder_url || undefined,
        selection_submitted_at: c.selection_submitted_at || undefined,
        selected_photos_count: c.selected_photos_count,
        raw: c.fg_workflow?.raw
          ? { ...c.fg_workflow.raw, missing: c.fg_workflow.raw.missing.slice(0, 100) }
          : undefined
      }
    })
  ];
}

export interface KnownSupabaseIds {
  clients: Map<string, string>;
  requests: Map<string, string>;
  transactions: Map<string, string>;
  packages: Map<string, string>;
  addons: Map<string, string>;
  logs: Map<string, string>;
  notifications: Map<string, string>;
  portalCards: Map<string, string>;
  fgSessions: Map<string, string>;
  settingsSig: string;
  fgBoardSig: string;
}

export function createEmptyKnownIds(): KnownSupabaseIds {
  return {
    clients: new Map(),
    requests: new Map(),
    transactions: new Map(),
    packages: new Map(),
    addons: new Map(),
    logs: new Map(),
    notifications: new Map(),
    portalCards: new Map(),
    fgSessions: new Map(),
    settingsSig: '',
    fgBoardSig: ''
  };
}

const KNOWN_MAP_KEYS = [
  'clients',
  'requests',
  'transactions',
  'packages',
  'addons',
  'logs',
  'notifications',
  'portalCards',
  'fgSessions'
] as const;

async function upsertAndPruneTable<T extends Record<string, unknown>>(
  tableName: string,
  pkColumn: string,
  items: T[],
  knownMap: Map<string, string>
): Promise<void> {
  if (!supabase) return;
  const activeIds = new Set<string>();
  const dedupedByPk = new Map<string, T>();

  for (const item of items) {
    const rawPk = item[pkColumn];
    if (rawPk === undefined || rawPk === null || String(rawPk).trim() === '') continue;
    const id = String(rawPk);
    activeIds.add(id);
    dedupedByPk.set(id, item);
  }

  const toUpsert: T[] = [];
  for (const [id, item] of dedupedByPk.entries()) {
    const sig = JSON.stringify(item);
    if (knownMap.get(id) !== sig) {
      knownMap.set(id, sig);
      toUpsert.push(item);
    }
  }

  const toDelete: string[] = [];
  for (const oldId of Array.from(knownMap.keys())) {
    if (!activeIds.has(oldId)) {
      knownMap.delete(oldId);
      toDelete.push(oldId);
    }
  }

  if (toUpsert.length > 0) {
    const { error } = await supabase
      .from(tableName)
      .upsert(toUpsert as any, { onConflict: pkColumn });
    if (error) throw new Error(`[${tableName}] ${error.message}`);
  }

  if (toDelete.length > 0) {
    const { error } = await supabase
      .from(tableName)
      .delete()
      .in(pkColumn, toDelete);
    if (error) throw new Error(`[${tableName} delete] ${error.message}`);
  }
}

export async function syncSnapshotToSupabase(
  snapshot: BestariSnapshotPayload,
  known: KnownSupabaseIds,
  fgBoardHash: string
): Promise<void> {
  if (!supabase) return;
  const { data: sessionData } = await supabase.auth.getSession();
  if (!isSupabaseAdminUser(sessionData.session?.user)) return;

  const backup = {
    maps: KNOWN_MAP_KEYS.map(k => new Map(known[k])),
    settingsSig: known.settingsSig,
    fgBoardSig: known.fgBoardSig
  };

  try {
    const cleanClients: ClientBooking[] = [];
    const portalCardsByHash = new Map<string, PortalCardDoc>();
    const fgSessionsList: FgSessionCardDoc[] = [];

    for (const c of snapshot.clients) {
      const { sessions: clientSessions, ...restClient } = c;
      const mergedWorkflow =
        Array.isArray(clientSessions) && clientSessions.length > 0
          ? { ...(c.fg_workflow || {}), _sessions: clientSessions }
          : c.fg_workflow;
      const cleanClient = sanitizeForDb({
        ...restClient,
        fg_workflow: mergedWorkflow,
        booking_year: Math.round(Number(c.booking_year || 2027)),
        booking_sequence: Math.round(Number(c.booking_sequence || 0)),
        package_price: Number(c.package_price || 0),
        total_price: Number(c.total_price || c.package_price || 0),
        paid_amount: Number(c.paid_amount || 0),
        edit_quota: Math.max(0, Math.round(Number(c.edit_quota || 0))),
        selected_addons: Array.isArray(c.selected_addons) ? c.selected_addons.slice(0, 30) : [],
        selected_photo_ids: Array.isArray(c.selected_photo_ids)
          ? c.selected_photo_ids.slice(0, 200)
          : []
      }) as ClientBooking;
      cleanClients.push(cleanClient);

      const pin = (c.portal_pin_display || '').trim();
      if (pin && c.status !== 'cancelled') {
        const galleryFiles = await resolveGalleryFilesForPortal(c);
        const cardData = buildPortalCardPayload(c, snapshot.transactions, galleryFiles);
        const rawCandidates = [
          `${(c.client_id_display || '').trim().toLowerCase()}:${pin}`,
          `${(c.order_id || '').trim().toLowerCase()}:${pin}`
        ].filter(k => !k.startsWith(':') && !k.endsWith(':'));

        for (const rawKey of Array.from(new Set(rawCandidates))) {
          const cardHash = await sha256Hex(rawKey);
          if (cardHash) {
            portalCardsByHash.set(cardHash, { ...cardData, card_hash: cardHash });
          }
        }
      }

      if (c.status !== 'cancelled' && fgBoardHash) {
        fgSessionsList.push(...buildFgSessionPayloads(c, fgBoardHash, snapshot.addons));
      }
    }

    const portalCardsList = Array.from(portalCardsByHash.values());

    await Promise.all([
      upsertAndPruneTable('clients', 'id', cleanClients as unknown as Record<string, unknown>[], known.clients),
      upsertAndPruneTable('portal_cards', 'card_hash', portalCardsList as unknown as Record<string, unknown>[], known.portalCards),
      // Tanpa kunci papan yang valid, jadwal FG tidak dikirim (data lama di Portal FG dibiarkan apa adanya)
      fgBoardHash
        ? upsertAndPruneTable('fg_sessions', 'id', fgSessionsList as unknown as Record<string, unknown>[], known.fgSessions)
        : Promise.resolve(),
      upsertAndPruneTable(
        'booking_requests',
        'id',
        snapshot.requests.map(r => {
          const { group_id: _g, session_no: _sn, session_total: _st, ...restReq } = r;
          return sanitizeForDb({
            ...restReq,
            package_price: Number(r.package_price || 0),
            total_price: Number(r.total_price || r.package_price || 0),
            selected_addons: Array.isArray(r.selected_addons) ? r.selected_addons.slice(0, 20) : [],
            dp_verified: Boolean(r.dp_verified)
          });
        }) as unknown as Record<string, unknown>[],
        known.requests
      ),
      upsertAndPruneTable(
        'transactions',
        'id',
        snapshot.transactions.map(tx =>
          sanitizeForDb({ ...tx, amount: Number(tx.amount || 0) })
        ) as unknown as Record<string, unknown>[],
        known.transactions
      ),
      upsertAndPruneTable(
        'packages',
        'id',
        snapshot.packages.map((pkg, idx) =>
          sanitizeForDb({
            ...pkg,
            description: encodePackageOrderInDesc(pkg.description || '', idx),
            price: Number(pkg.price || 0),
            edit_quota: Math.max(0, Math.round(Number(pkg.edit_quota || 0))),
            is_active: Boolean(pkg.is_active)
          })
        ) as unknown as Record<string, unknown>[],
        known.packages
      ),
      upsertAndPruneTable(
        'addons',
        'id',
        snapshot.addons.map(addon =>
          sanitizeForDb({
            ...addon,
            price: Number(addon.price || 0),
            edit_quota_addition: Math.max(0, Math.round(Number(addon.edit_quota_addition || 0)))
          })
        ) as unknown as Record<string, unknown>[],
        known.addons
      ),
      upsertAndPruneTable(
        'activity_logs',
        'id',
        snapshot.logs.slice(0, 200).map(l => sanitizeForDb(l)) as unknown as Record<string, unknown>[],
        known.logs
      ),
      upsertAndPruneTable(
        'notifications',
        'id',
        snapshot.notifications.slice(0, 80).map(n => sanitizeForDb(n)) as unknown as Record<string, unknown>[],
        known.notifications
      )
    ]);

    const settingsRow = sanitizeForDb({
      id: 'studio',
      selected_year: Math.round(Number(snapshot.selectedYear || 2027)),
      photographers: snapshot.photographers.slice(0, 100),
      photographer_profiles: snapshot.photographerProfiles || {},
      message_templates: snapshot.messageTemplates,
      drive_config: snapshot.driveConfig,
      updated_at: new Date().toISOString()
    });
    const settingsSig = JSON.stringify({
      selected_year: settingsRow.selected_year,
      photographers: settingsRow.photographers,
      photographer_profiles: settingsRow.photographer_profiles,
      message_templates: settingsRow.message_templates,
      drive_config: settingsRow.drive_config
    });
    if (known.settingsSig !== settingsSig) {
      known.settingsSig = settingsSig;
      const { error } = await supabase.from('studio_settings').upsert(settingsRow, { onConflict: 'id' });
      if (error) throw new Error(`[studio_settings] ${error.message}`);
    }

    const photographersWithEmail = snapshot.photographers.slice(0, 100).map(fg => {
      const email = findPhotographerEmail(fg, snapshot.photographerProfiles);
      return email ? `${fg} (${email})` : fg;
    });
    const fgBoardRow = sanitizeForDb({
      board_hash: fgBoardHash,
      selected_year: Math.round(Number(snapshot.selectedYear || 2027)),
      photographers: photographersWithEmail,
      updated_at: new Date().toISOString()
    });
    const fgBoardSig = JSON.stringify({
      board_hash: fgBoardHash,
      selected_year: fgBoardRow.selected_year,
      photographers: fgBoardRow.photographers
    });
    if (fgBoardHash && known.fgBoardSig !== fgBoardSig) {
      known.fgBoardSig = fgBoardSig;
      const { error } = await supabase.from('fg_boards').upsert(fgBoardRow, { onConflict: 'board_hash' });
      if (error) throw new Error(`[fg_boards] ${error.message}`);
    }
  } catch (err) {
    KNOWN_MAP_KEYS.forEach((k, i) => {
      known[k].clear();
      backup.maps[i].forEach((v, id) => known[k].set(id, v));
    });
    known.settingsSig = backup.settingsSig;
    known.fgBoardSig = backup.fgBoardSig;
    throw err;
  }
}

export async function loadInitialSupabaseState(
  known: KnownSupabaseIds,
  fgBoardHash: string
): Promise<{ hasCloudData: boolean; partial: Partial<BestariSnapshotPayload> }> {
  if (!supabase) return { hasCloudData: false, partial: {} };
  const { data: sessionData } = await supabase.auth.getSession();
  if (!isSupabaseAdminUser(sessionData.session?.user)) {
    return { hasCloudData: false, partial: {} };
  }

  const [
    clientsRes,
    reqRes,
    txRes,
    pkgRes,
    addonRes,
    logRes,
    notifRes,
    settingsRes,
    portalRes,
    fgSessionsRes
  ] = await Promise.all([
    supabase.from('clients').select('*'),
    supabase.from('booking_requests').select('*'),
    supabase.from('transactions').select('*'),
    supabase.from('packages').select('*'),
    supabase.from('addons').select('*'),
    supabase.from('activity_logs').select('*'),
    supabase.from('notifications').select('*'),
    supabase.from('studio_settings').select('*').eq('id', 'studio').maybeSingle(),
    supabase.from('portal_cards').select('*'),
    fgBoardHash
      ? supabase.from('fg_sessions').select('*').eq('board_hash', fgBoardHash)
      : Promise.resolve({ data: [] as FgSessionCardDoc[] })
  ]);

  const rawClients = (clientsRes.data || []) as ClientBooking[];
  rawClients.forEach(c => known.clients.set(c.id, JSON.stringify(sanitizeForDb(c))));
  const clients = rawClients.map(c =>
    !c.sessions && Array.isArray(c.fg_workflow?._sessions) && c.fg_workflow._sessions.length > 0
      ? { ...c, sessions: c.fg_workflow._sessions }
      : c
  );

  const requests = ((reqRes.data || []) as BookingRequest[]).sort((a, b) =>
    (b.created_at || '').localeCompare(a.created_at || '')
  );
  requests.forEach(r => known.requests.set(r.id, JSON.stringify(sanitizeForDb(r))));

  const transactions = ((txRes.data || []) as Transaction[]).sort((a, b) =>
    (b.created_at || b.date || '').localeCompare(a.created_at || a.date || '')
  );
  transactions.forEach(t => known.transactions.set(t.id, JSON.stringify(sanitizeForDb(t))));

  const rawPackages = (pkgRes.data || []) as PackagePlan[];
  rawPackages.forEach(p => known.packages.set(p.id, JSON.stringify(sanitizeForDb(p))));
  const packages = sortAndCleanPackages(rawPackages);

  const addons = (addonRes.data || []) as AddOnItem[];
  addons.forEach(a => known.addons.set(a.id, JSON.stringify(sanitizeForDb(a))));

  const logs = ((logRes.data || []) as ActivityLogItem[]).sort((a, b) =>
    (b.timestamp || '').localeCompare(a.timestamp || '')
  );
  logs.forEach(l => known.logs.set(l.id, JSON.stringify(sanitizeForDb(l))));

  const notifications = ((notifRes.data || []) as SystemNotification[]).sort((a, b) =>
    (b.timestamp || '').localeCompare(a.timestamp || '')
  );
  notifications.forEach(n => known.notifications.set(n.id, JSON.stringify(sanitizeForDb(n))));

  (portalRes.data || []).forEach((pc: PortalCardDoc) => {
    if (pc.card_hash) known.portalCards.set(pc.card_hash, JSON.stringify(sanitizeForDb(pc)));
    if (pc.client_id && Array.isArray(pc.gallery_files) && pc.gallery_files.length > 0) {
      knownGalleryByClientId.set(pc.client_id, pc.gallery_files);
    }
  });

  (fgSessionsRes.data || []).forEach((fs: FgSessionCardDoc) => {
    known.fgSessions.set(fs.id, JSON.stringify(sanitizeForDb(fs)));
  });

  const partial: Partial<BestariSnapshotPayload> = {};
  if (clients.length > 0) partial.clients = clients;
  if (requests.length > 0 || clients.length > 0) partial.requests = requests;
  if (transactions.length > 0 || clients.length > 0) partial.transactions = transactions;
  if (packages.length > 0) partial.packages = packages;
  if (addons.length > 0) partial.addons = addons;
  if (logs.length > 0) partial.logs = logs;
  if (notifications.length > 0) partial.notifications = notifications;

  if (settingsRes.data) {
    const sData = settingsRes.data;
    known.settingsSig = JSON.stringify({
      selected_year: sData.selected_year,
      photographers: sData.photographers,
      photographer_profiles: sData.photographer_profiles || {},
      message_templates: sData.message_templates,
      drive_config: sData.drive_config
    });
    if (typeof sData.selected_year === 'number') partial.selectedYear = sData.selected_year;
    if (Array.isArray(sData.photographers)) partial.photographers = sData.photographers;
    if (sData.photographer_profiles && typeof sData.photographer_profiles === 'object') {
      partial.photographerProfiles = sData.photographer_profiles as PhotographerProfiles;
    }
    if (sData.message_templates) partial.messageTemplates = sData.message_templates;
    if (sData.drive_config) partial.driveConfig = sData.drive_config;
  }

  const hasCloudData =
    clients.length > 0 || packages.length > 0 || Boolean(settingsRes.data) || requests.length > 0;

  return { hasCloudData, partial };
}

export function subscribeAdminLiveQueues(callbacks: {
  onNewPublicRequest: (reqs: BookingRequest[]) => void;
  onPortalSubmissions: (items: PortalSubmissionDoc[]) => void;
  onFgUpdates: (items: FgFieldUpdateDoc[]) => void;
}): () => void {
  if (!supabase) return () => {};

  const fetchQueues = async () => {
    if (!supabase) return;
    const [reqRes, subRes, fgRes] = await Promise.all([
      supabase.from('booking_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('portal_submissions').select('*').order('created_at', { ascending: true }),
      supabase.from('fg_updates').select('*').order('created_at', { ascending: true })
    ]);
    if (reqRes.data) callbacks.onNewPublicRequest(reqRes.data as BookingRequest[]);
    if (subRes.data && subRes.data.length > 0) {
      callbacks.onPortalSubmissions(subRes.data as PortalSubmissionDoc[]);
    }
    if (fgRes.data && fgRes.data.length > 0) {
      callbacks.onFgUpdates(fgRes.data as FgFieldUpdateDoc[]);
    }
  };

  void fetchQueues();

  const channel: RealtimeChannel = supabase
    .channel('bestari-admin-queues')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'booking_requests' }, () => {
      void fetchQueues();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'portal_submissions' }, () => {
      void fetchQueues();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'fg_updates' }, () => {
      void fetchQueues();
    })
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}

export async function deleteProcessedQueueDocs(
  tableName: 'portal_submissions' | 'fg_updates',
  ids: string[]
): Promise<void> {
  if (!supabase || ids.length === 0) return;
  await supabase.from(tableName).delete().in('id', ids);
}

const PKG_ORD_MARK = '\u2063';

function decodePackageOrderFromDesc(desc?: string): { text: string; order: number | null } {
  const raw = desc || '';
  const m = raw.match(/\u2063([\u200B\u200C]{8})\u2063$/);
  if (!m) return { text: raw, order: null };
  const bin = m[1].replace(/\u200B/g, '0').replace(/\u200C/g, '1');
  const order = parseInt(bin, 2);
  return { text: raw.slice(0, m.index), order: Number.isFinite(order) ? order : null };
}

function encodePackageOrderInDesc(desc: string, index: number): string {
  const clean = decodePackageOrderFromDesc(desc).text;
  const n = Math.max(0, Math.min(255, Math.floor(index)));
  const bits = n
    .toString(2)
    .padStart(8, '0')
    .replace(/0/g, '\u200B')
    .replace(/1/g, '\u200C');
  return `${clean}${PKG_ORD_MARK}${bits}${PKG_ORD_MARK}`;
}

function sortAndCleanPackages(rawList: PackagePlan[]): PackagePlan[] {
  return rawList
    .map((pkg, idx) => {
      const { text, order } = decodePackageOrderFromDesc(pkg.description);
      return {
        pkg: { ...pkg, description: text },
        order: order ?? 1000 + idx
      };
    })
    .sort((a, b) => a.order - b.order)
    .map(item => item.pkg);
}

export async function fetchPublicCatalogFromSupabase(): Promise<{
  packages: PackagePlan[];
  addons: AddOnItem[];
} | null> {
  if (!supabase) return null;
  try {
    const [pkgRes, addonRes] = await Promise.all([
      supabase.from('packages').select('*').eq('is_active', true),
      supabase.from('addons').select('*').gte('price', 0)
    ]);
    const packages = sortAndCleanPackages((pkgRes.data || []) as PackagePlan[]);
    const addons = (addonRes.data || []) as AddOnItem[];
    if (packages.length === 0) return null;
    return { packages, addons };
  } catch {
    return null;
  }
}

export async function submitPublicBookingToSupabase(reqData: BookingRequest): Promise<void> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const cleanPayload = sanitizeForDb({
    id: reqData.id,
    client_name: reqData.client_name.slice(0, 120),
    phone: reqData.phone.slice(0, 32),
    instagram: reqData.instagram ? reqData.instagram.slice(0, 80) : undefined,
    campus: reqData.campus.slice(0, 120),
    region: reqData.region,
    package_id: reqData.package_id.slice(0, 64),
    package_name: reqData.package_name.slice(0, 120),
    package_price: Number(reqData.package_price || 0),
    total_price: Number(reqData.total_price || reqData.package_price || 0),
    selected_addons: Array.isArray(reqData.selected_addons) ? reqData.selected_addons.slice(0, 20) : [],
    photo_date: reqData.photo_date ? reqData.photo_date.slice(0, 32) : undefined,
    session_time: reqData.session_time ? reqData.session_time.slice(0, 64) : undefined,
    photo_location: reqData.photo_location ? reqData.photo_location.slice(0, 160) : undefined,
    notes: reqData.notes ? reqData.notes.slice(0, 500) : undefined,
    status: 'new',
    created_at: reqData.created_at,
    expires_at: reqData.expires_at,
    dp_verified: false,
    warning_duplicate: Boolean(reqData.warning_duplicate),
    group_id: reqData.group_id,
    session_no: reqData.session_no,
    session_total: reqData.session_total
  });

  const { error } = await supabase.from('booking_requests').insert(cleanPayload);
  if (error) {
    if (/column|schema cache|group_id|session_no|session_total/i.test(error.message)) {
      const { group_id: _g, session_no: _sn, session_total: _st, ...fallbackPayload } = cleanPayload;
      const retry = await supabase.from('booking_requests').insert(fallbackPayload);
      if (retry.error) throw new Error(retry.error.message);
      return;
    }
    throw new Error(error.message);
  }
}

export async function fetchPortalCardByCredentials(
  clientIdQuery: string,
  pin: string
): Promise<{
  cardHash: string;
  card: PortalCardDoc;
  addons: AddOnItem[];
} | null> {
  if (!supabase) return null;
  const normalizedQuery = clientIdQuery.trim().toLowerCase();
  const normalizedPin = pin.trim();
  if (!normalizedQuery || !normalizedPin) return null;

  const cardHash = await sha256Hex(`${normalizedQuery}:${normalizedPin}`);
  try {
    const { data: cardData, error } = await supabase
      .from('portal_cards')
      .select('*')
      .eq('card_hash', cardHash)
      .maybeSingle();

    if (error || !cardData) return null;

    const { data: addonData } = await supabase.from('addons').select('*').gte('price', 0);
    return {
      cardHash,
      card: cardData as PortalCardDoc,
      addons: (addonData || []) as AddOnItem[]
    };
  } catch {
    return null;
  }
}

export async function submitPortalActionToSupabase(params: {
  id?: string;
  cardHash: string;
  clientId: string;
  action: PortalSubmissionDoc['action'];
  selectedIds?: string[];
  rating?: number;
  comment?: string;
}): Promise<void> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const id = params.id || `psub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const payload = sanitizeForDb({
    id,
    card_hash: params.cardHash,
    client_id: params.clientId,
    action: params.action,
    selected_ids: params.selectedIds ? params.selectedIds.slice(0, 200) : undefined,
    rating:
      typeof params.rating === 'number' && params.rating >= 1 && params.rating <= 5
        ? Math.round(params.rating)
        : undefined,
    comment: params.comment ? params.comment.slice(0, 2000) : undefined,
    created_at: new Date().toISOString()
  });

  const { error } = await supabase.from('portal_submissions').insert(payload);
  if (error) throw new Error(error.message);
}

export type PortalActionParams = Parameters<typeof submitPortalActionToSupabase>[0];
export type PortalSendStatus = 'sending' | 'retrying' | 'sent' | 'queued';

const PORTAL_PENDING_KEY = 'bestari_portal_pending_v1';
const PORTAL_RETRY_DELAYS_MS = [2000, 5000, 10000];
const PORTAL_ATTEMPT_TIMEOUT_MS = 15000;

function readPortalPending(): PortalActionParams[] {
  try {
    const raw = localStorage.getItem(PORTAL_PENDING_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writePortalPending(list: PortalActionParams[]): void {
  try {
    localStorage.setItem(PORTAL_PENDING_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function removePortalPending(id: string): void {
  writePortalPending(readPortalPending().filter(item => item.id !== id));
}

async function attemptPortalSend(params: PortalActionParams): Promise<boolean> {
  try {
    await Promise.race([
      submitPortalActionToSupabase(params),
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error('timeout')), PORTAL_ATTEMPT_TIMEOUT_MS)
      )
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function submitPortalActionReliably(
  params: Omit<PortalActionParams, 'id'>,
  onStatus?: (status: PortalSendStatus) => void
): Promise<boolean> {
  const full: PortalActionParams = {
    ...params,
    id: `psub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  };
  writePortalPending([...readPortalPending(), full]);
  onStatus?.('sending');

  for (let attempt = 0; attempt <= PORTAL_RETRY_DELAYS_MS.length; attempt++) {
    if (await attemptPortalSend(full)) {
      removePortalPending(full.id as string);
      onStatus?.('sent');
      return true;
    }
    if (attempt < PORTAL_RETRY_DELAYS_MS.length) {
      onStatus?.('retrying');
      await new Promise(resolve => window.setTimeout(resolve, PORTAL_RETRY_DELAYS_MS[attempt]));
    }
  }
  onStatus?.('queued');
  return false;
}

export async function flushPendingPortalActions(
  onStatus?: (status: PortalSendStatus) => void
): Promise<void> {
  const pending = readPortalPending();
  if (pending.length === 0) return;
  onStatus?.('sending');
  let allSent = true;
  for (const item of pending) {
    if (await attemptPortalSend(item)) {
      removePortalPending(item.id as string);
    } else {
      allSent = false;
    }
  }
  onStatus?.(allSent ? 'sent' : 'queued');
}

export async function fetchFgBoardByPin(pin: string): Promise<{
  boardHash: string;
  selectedYear: number;
  photographers: string[];
  sessions: FgSessionCardDoc[];
} | null> {
  if (!supabase) return null;
  const cleanPin = pin.trim();
  if (!cleanPin) return null;
  return fetchFgBoardByHash(await sha256Hex(`fg:${cleanPin}`));
}

/** Muat papan FG dari hash kode akses yang tersimpan di perangkat FG (tanpa menyimpan kodenya). */
export async function fetchFgBoardByHash(boardHash: string): Promise<{
  boardHash: string;
  selectedYear: number;
  photographers: string[];
  sessions: FgSessionCardDoc[];
} | null> {
  if (!supabase || !/^[a-f0-9]{64}$/.test(boardHash)) return null;
  try {
    const [boardRes, sessionsRes] = await Promise.all([
      supabase.from('fg_boards').select('*').eq('board_hash', boardHash).maybeSingle(),
      supabase.from('fg_sessions').select('*').eq('board_hash', boardHash)
    ]);

    if (boardRes.error || !boardRes.data) return null;

    return {
      boardHash,
      selectedYear:
        typeof boardRes.data.selected_year === 'number' ? boardRes.data.selected_year : 2027,
      photographers: Array.isArray(boardRes.data.photographers) ? boardRes.data.photographers : [],
      sessions: (sessionsRes.data || []) as FgSessionCardDoc[]
    };
  } catch {
    return null;
  }
}

export async function submitFgUpdateToSupabase(params: {
  boardHash: string;
  clientId: string;
  action: FgFieldAction;
  fgName: string;
}): Promise<void> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const id = `fgu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const { error } = await supabase.from('fg_updates').insert({
    id,
    board_hash: params.boardHash,
    client_id: params.clientId,
    action: params.action,
    fg_name: (params.fgName || 'Tim FG').slice(0, 120),
    created_at: new Date().toISOString()
  });
  if (error) throw new Error(error.message);
}

// ============================================================================
// ALIAS KOMPATIBILITAS (Untuk PublicBookingForm, ClientPortal, & FG Portal)
// ============================================================================
export type KnownFirestoreIds = KnownSupabaseIds;
export const isFirebaseAdminUser = isSupabaseAdminUser;
export const sanitizeForFirestore = sanitizeForDb;
export const syncSnapshotToFirestore = syncSnapshotToSupabase;
export const loadInitialFirestoreState = loadInitialSupabaseState;
export const fetchPublicCatalogFromFirestore = fetchPublicCatalogFromSupabase;
export const submitPublicBookingToFirestore = submitPublicBookingToSupabase;
export const submitPortalActionToFirestore = submitPortalActionToSupabase;
export const submitFgUpdateToFirestore = submitFgUpdateToSupabase;