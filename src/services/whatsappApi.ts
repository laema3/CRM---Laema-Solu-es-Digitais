export type BaileysConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'qr'
  | 'connected'
  | 'error';

export interface BaileysStatusResponse {
  status: BaileysConnectionStatus;
  qrDataUrl: string | null;
  qrUpdatedAt: number | null;
  phoneNumber: string | null;
  pushName: string | null;
  deviceLabel: string;
  lastSync: string | null;
  messagesToday: number;
  contactsCount?: number;
  lastError: string | null;
}

export interface IncomingBaileysMessage {
  id: string;
  remoteJid: string;
  replyJid?: string;
  lidJid?: string;
  phone: string;
  pushName: string;
  text: string;
  type?: 'text' | 'image' | 'video' | 'audio' | 'pdf';
  mediaUrl?: string;
  duration?: string;
  fileName?: string;
  timestamp: number;
}

export interface SyncedWaContact {
  id: string;
  jid: string;
  lid?: string;
  phone: string;
  name: string;
  notify?: string;
  avatarUrl?: string;
  source: 'agenda' | 'mensagem' | 'chat';
  updatedAt: number;
}

const POST_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'LaemaCRM',
};

export async function getWhatsAppStatus(): Promise<BaileysStatusResponse> {
  const res = await fetch('/api/whatsapp/status', {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Servidor Baileys indisponível.');
  }
  return (await res.json()) as BaileysStatusResponse;
}

export async function connectWhatsApp(
  forceFresh = false
): Promise<BaileysStatusResponse> {
  const res = await fetch('/api/whatsapp/connect', {
    method: 'POST',
    headers: POST_HEADERS,
    body: JSON.stringify({ forceFresh }),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Falha ao iniciar conexão Baileys.');
  }
  return (await res.json()) as BaileysStatusResponse;
}

export async function disconnectWhatsApp(): Promise<BaileysStatusResponse> {
  const res = await fetch('/api/whatsapp/disconnect', {
    method: 'POST',
    headers: POST_HEADERS,
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Falha ao desconectar sessão.');
  }
  return (await res.json()) as BaileysStatusResponse;
}

export async function sendWhatsAppMessage(
  phone: string,
  text: string,
  jid?: string,
  dedupeKey?: string
): Promise<{ ok: boolean; jid?: string; phone?: string; error?: string }> {
  const res = await fetch('/api/whatsapp/send', {
    method: 'POST',
    headers: POST_HEADERS,
    body: JSON.stringify({ phone, text, jid, dedupeKey }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    jid?: string;
    phone?: string;
    error?: string;
  };
  if (!res.ok) {
    return { ok: false, error: data.error || 'Erro ao enviar mensagem.' };
  }
  return { ok: true, jid: data.jid, phone: data.phone };
}

export async function getIncomingWhatsAppMessages(
  since: number
): Promise<IncomingBaileysMessage[]> {
  const res = await fetch(`/api/whatsapp/incoming?since=${since}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { messages?: IncomingBaileysMessage[] };
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function getWhatsAppContacts(
  query = '',
  limit = 600
): Promise<{ contacts: SyncedWaContact[]; total: number }> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  params.set('limit', String(limit));
  const res = await fetch(`/api/whatsapp/contacts?${params.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    return { contacts: [], total: 0 };
  }
  const data = (await res.json()) as {
    contacts?: SyncedWaContact[];
    total?: number;
  };
  return {
    contacts: Array.isArray(data.contacts) ? data.contacts : [],
    total: typeof data.total === 'number' ? data.total : 0,
  };
}

export async function syncWhatsAppContacts(resetFirst = false): Promise<{
  ok: boolean;
  contacts: SyncedWaContact[];
  total: number;
  error?: string;
}> {
  const res = await fetch('/api/whatsapp/sync-contacts', {
    method: 'POST',
    headers: POST_HEADERS,
    body: JSON.stringify({ resetFirst }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    contacts?: SyncedWaContact[];
    total?: number;
    error?: string;
  };
  if (!res.ok) {
    return {
      ok: false,
      contacts: [],
      total: 0,
      error: data.error || 'Não foi possível sincronizar os contatos.',
    };
  }
  return {
    ok: true,
    contacts: Array.isArray(data.contacts) ? data.contacts : [],
    total: typeof data.total === 'number' ? data.total : 0,
  };
}

export async function clearAndResyncWhatsAppContacts(): Promise<{
  ok: boolean;
  contacts: SyncedWaContact[];
  total: number;
  resynced: boolean;
  error?: string;
}> {
  const res = await fetch('/api/whatsapp/clear-contacts', {
    method: 'POST',
    headers: POST_HEADERS,
    body: JSON.stringify({}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    contacts?: SyncedWaContact[];
    total?: number;
    resynced?: boolean;
    error?: string;
  };
  if (!res.ok) {
    return {
      ok: false,
      contacts: [],
      total: 0,
      resynced: false,
      error: data.error || 'Não foi possível zerar os contatos.',
    };
  }
  return {
    ok: true,
    contacts: Array.isArray(data.contacts) ? data.contacts : [],
    total: typeof data.total === 'number' ? data.total : 0,
    resynced: Boolean(data.resynced),
  };
}

export interface ScheduledFollowUpJob {
  id: string;
  contactId: string;
  contactName: string;
  phone: string;
  jid?: string;
  message: string;
  scheduledAt: number;
  status: 'pending' | 'sent' | 'failed';
  sentAt?: number;
  resolvedJid?: string;
  resolvedPhone?: string;
  lastError?: string;
  updatedAt: number;
}

export async function getScheduledFollowUps(): Promise<ScheduledFollowUpJob[]> {
  const res = await fetch('/api/whatsapp/followups', {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const data = (await res.json().catch(() => ({}))) as {
    jobs?: ScheduledFollowUpJob[];
  };
  return Array.isArray(data.jobs) ? data.jobs : [];
}

export async function scheduleAutoFollowUp(payload: {
  id: string;
  contactId: string;
  contactName: string;
  phone: string;
  jid?: string;
  message: string;
  scheduledAt: number;
}): Promise<{ ok: boolean; job?: ScheduledFollowUpJob; error?: string }> {
  const res = await fetch('/api/whatsapp/followups/schedule', {
    method: 'POST',
    headers: POST_HEADERS,
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    job?: ScheduledFollowUpJob;
    error?: string;
  };
  if (!res.ok) {
    return {
      ok: false,
      error: data.error || 'Não foi possível agendar o follow-up automático.',
    };
  }
  return { ok: true, job: data.job };
}

export async function cancelAutoFollowUp(id: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/whatsapp/followups/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: POST_HEADERS,
  });
  return { ok: res.ok };
}

export async function syncOldWhatsAppChats(): Promise<{
  ok: boolean;
  totalContacts?: number;
  message?: string;
  error?: string;
}> {
  const res = await fetch('/api/whatsapp/sync-chats', {
    method: 'POST',
    headers: POST_HEADERS,
    body: JSON.stringify({}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    totalContacts?: number;
    message?: string;
    error?: string;
  };
  if (!res.ok) {
    return {
      ok: false,
      error: data.error || 'Não foi possível sincronizar as conversas antigas.',
    };
  }
  return {
    ok: true,
    totalContacts: data.totalContacts,
    message: data.message || 'Conversas sincronizadas com sucesso!',
  };
}

export async function restartWhatsAppSession(): Promise<BaileysStatusResponse> {
  const res = await fetch('/api/whatsapp/restart', {
    method: 'POST',
    headers: POST_HEADERS,
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Falha ao reiniciar sessão.');
  }
  return (await res.json()) as BaileysStatusResponse;
}
