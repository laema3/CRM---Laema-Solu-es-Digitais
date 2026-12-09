import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AuditLogItem,
  CompanyWorkspace,
  Contact,
  Conversation,
  FollowUpItem,
  FunnelDeal,
  InvoiceItem,
  NotificationItem,
  SectionId,
  TeamUser,
  ALL_MENU_SECTIONS,
  DEFAULT_MASTER_SECTIONS,
  DEFAULT_ATENDENTE_SECTIONS,
  isSectionAllowedForUser,
} from '../types/crm';
import {
  INITIAL_COMPANY,
  INITIAL_NOTIFICATIONS,
} from '../data/seedData';
import {
  evaluateBusinessHours,
  formatCurrentTime,
  formatDateTimeNow,
  interpolateTemplate,
  parseDueDateTimeMs,
  playNotificationChime,
  triggerBrowserAlert,
} from '../utils/crmHelpers';
import {
  cancelAutoFollowUp,
  getIncomingWhatsAppMessages,
  getScheduledFollowUps,
  getWhatsAppContacts,
  getWhatsAppStatus,
  scheduleAutoFollowUp,
  sendWhatsAppMessage,
  SyncedWaContact,
  syncWhatsAppContacts,
} from '../services/whatsappApi';
import {
  getIncomingMetaMessages,
  getMetaStatus,
  MetaStatusResponse,
  sendMetaMessage,
} from '../services/metaApi';

function phoneMatchKey(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length === 13 && digits[4] === '9') {
    return `${digits.slice(0, 4)}${digits.slice(5)}`;
  }
  if (digits.startsWith('55') && digits.length === 12) {
    return digits;
  }
  if (digits.length === 11 && digits[2] === '9') {
    return `55${digits.slice(0, 2)}${digits.slice(3)}`;
  }
  if (digits.length === 10) {
    return `55${digits}`;
  }
  return digits;
}

function isLikelyRawPhoneOrLid(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 8 && digits === trimmed.replace(/[\s+\-()]/g, '');
}

function mergeWhatsAppContactsIntoList(
  existing: Contact[],
  waContacts: SyncedWaContact[],
  defaultAssigneeId: string
): { contacts: Contact[]; added: number; updated: number } {
  const next = [...existing];
  let added = 0;
  let updated = 0;

  for (const wa of waContacts) {
    const waKey = phoneMatchKey(wa.phone);
    const waLidDigits = wa.lid ? wa.lid.split('@')[0].replace(/\D/g, '') : '';

    const idx = next.findIndex((c) => {
      if (c.whatsappJid && c.whatsappJid === wa.jid) return true;
      const cDigits = c.phone.replace(/\D/g, '');
      if (waLidDigits && cDigits === waLidDigits) return true;
      if (waKey && phoneMatchKey(c.phone) === waKey) return true;
      return false;
    });

    if (idx >= 0) {
      const cur = next[idx];
      const curDigits = cur.phone.replace(/\D/g, '');
      const needsPhoneRepair =
        (waLidDigits && curDigits === waLidDigits) ||
        (!curDigits.startsWith('55') && curDigits.length >= 14);
      const needsNameUpgrade =
        isLikelyRawPhoneOrLid(cur.name) && !isLikelyRawPhoneOrLid(wa.name);
      const needsJid = cur.whatsappJid !== wa.jid;

      if (needsPhoneRepair || needsNameUpgrade || needsJid) {
        next[idx] = {
          ...cur,
          phone: needsPhoneRepair ? wa.phone : cur.phone,
          name: needsNameUpgrade ? wa.name : cur.name,
          whatsappJid: wa.jid,
          source: cur.source || 'whatsapp',
        };
        updated += 1;
      }
    } else {
      next.push({
        id: `ct-wa-${wa.id}`,
        name: wa.name || wa.phone,
        phone: wa.phone,
        address: 'Sincronizado do WhatsApp',
        nicheValue: 'Contato WhatsApp',
        propertyType: 'WhatsApp',
        tags: ['WhatsApp'],
        assigneeId: defaultAssigneeId,
        notes: '',
        whatsappJid: wa.jid,
        source: 'whatsapp',
        createdAt: new Date().toLocaleDateString('pt-BR'),
      });
      added += 1;
    }
  }

  return { contacts: next, added, updated };
}

const STORAGE_KEY = 'laema_crm_individual_v1';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning';
}

interface CrmContextValue {
  activeCompany: CompanyWorkspace;
  activeUser: TeamUser;
  activeSection: SectionId;
  setActiveSection: (section: SectionId) => void;
  configInitialTab: string | null;
  openConfigTab: (tabId: string) => void;
  clearConfigInitialTab: () => void;
  setActiveUserId: (userId: string) => void;
  updateActiveCompany: (updater: (company: CompanyWorkspace) => CompanyWorkspace) => void;
  isAuthenticated: boolean;
  login: (emailOrName: string, pass: string) => boolean;
  logout: () => void;
  notifications: NotificationItem[];
  addNotification: (notif: Omit<NotificationItem, 'id' | 'read'>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  selectedConversationId: string | null;
  setSelectedConversationId: (id: string | null) => void;
  draftInboxMessage: string;
  setDraftInboxMessage: (msg: string) => void;
  openConversationForContact: (contactId: string, prefillMessage?: string) => void;
  logAudit: (action: string, target: string) => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'success' | 'info' | 'warning') => void;
  // Firebase Cloud Sync
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  cloudSyncStatus: 'local' | 'syncing' | 'synced';
  signInWithGoogle: () => Promise<void>;
  signOutGoogle: () => Promise<void>;
  syncActiveCompanyToCloud: () => Promise<void>;
  // WhatsApp Contacts Sync
  waContactsCount: number;
  syncContactsFromWhatsApp: (
    forceServerResync?: boolean
  ) => Promise<{ added: number; total: number; error?: string }>;
  // Automated Follow-ups
  scheduleFollowUpOnServer: (
    item: FollowUpItem
  ) => Promise<{ ok: boolean; error?: string }>;
  cancelFollowUpOnServer: (id: string) => Promise<void>;
  sendFollowUpNow: (
    item: FollowUpItem
  ) => Promise<{ ok: boolean; error?: string }>;
  // Meta (Instagram & Facebook)
  metaStatus: MetaStatusResponse | null;
  refreshMetaStatus: () => Promise<void>;
  // Clean Data Reset
  resetAllDataToClean: () => void;
}

const CrmContext = createContext<CrmContextValue | null>(null);

function loadInitialState(): {
  company: CompanyWorkspace;
  activeUserId: string;
  notifications: NotificationItem[];
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
        const loadedUsers = parsed.company.users || INITIAL_COMPANY.users;
        const hasLazaro = loadedUsers.some((u: TeamUser) => u.id === 'usr-lazaro' || u.name.toLowerCase().includes('lazar'));
        const finalUsers = hasLazaro ? loadedUsers : [
          {
            id: 'usr-lazaro',
            name: 'Lázaro',
            email: 'lazaro@dedetimax.com.br',
            password: 'laz.ls2028',
            role: 'master',
            sectorIds: ['sec-comercial', 'sec-tecnico', 'sec-financeiro', 'sec-suporte'],
            status: 'online',
            initials: 'LZ',
            avatarBg: '#059669',
            allowedSections: DEFAULT_MASTER_SECTIONS,
          },
          ...loadedUsers,
        ];

        return {
          company: {
            ...INITIAL_COMPANY,
            ...parsed.company,
            users: finalUsers.map((u: TeamUser) => ({
              ...u,
              allowedSections: u.role === 'master' ? DEFAULT_MASTER_SECTIONS : (u.allowedSections || DEFAULT_ATENDENTE_SECTIONS),
            })),
            businessHours:
              parsed.company.businessHours || INITIAL_COMPANY.businessHours,
          },
          activeUserId: parsed.activeUserId || finalUsers[0]?.id || '',
          notifications: parsed.notifications || INITIAL_NOTIFICATIONS,
        };
    }
  } catch {
    // Fallback to seed data
  }
  return {
    company: INITIAL_COMPANY,
    activeUserId: INITIAL_COMPANY.users[0].id,
    notifications: INITIAL_NOTIFICATIONS,
  };
}

export const CrmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = useMemo(() => loadInitialState(), []);
  const [activeCompany, setActiveCompany] = useState<CompanyWorkspace>(initial.company);
  const [activeUserId, setActiveUserIdState] = useState<string>(initial.activeUserId);
  const [activeSection, setActiveSectionState] = useState<SectionId>('painel');
  const [configInitialTab, setConfigInitialTab] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    initial.notifications
  );
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(
    initial.company.conversations[0]?.id ?? null
  );
  const [draftInboxMessage, setDraftInboxMessage] = useState<string>('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  const login = (emailOrName: string, pass: string): boolean => {
    const trimmed = emailOrName.trim().toLowerCase();
    const found = activeCompany.users.find(
      (u) =>
        u.email.toLowerCase() === trimmed ||
        u.name.toLowerCase() === trimmed
    );
    if (found) {
      const userPass = found.password || '123456';
      if (pass === userPass) {
        setActiveUserIdState(found.id);
        setIsAuthenticated(true);
        showToast(`Bem-vindo, ${found.name}!`, 'success');
        return true;
      }
    }
    return false;
  };

  const logout = () => {
    setIsAuthenticated(false);
    showToast('Sessão encerrada com sucesso.', 'info');
  };

  // Firebase Auth & Cloud Sync State
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'local' | 'syncing' | 'synced'>(
    'local'
  );
  const [waContactsCount, setWaContactsCount] = useState<number>(0);
  const [metaStatus, setMetaStatus] = useState<MetaStatusResponse | null>(null);

  // Ensure shared Firestore workspace (companies/dedetimax) exists on startup
  useEffect(() => {
    const compRef = doc(db, 'companies', 'dedetimax');
    getDoc(compRef)
      .then((snap) => {
        if (!snap.exists()) {
          setDoc(compRef, {
            companyWorkspace: JSON.stringify(INITIAL_COMPANY),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  // Real-time multi-computer sync via Firestore (companies/dedetimax)
  useEffect(() => {
    const compRef = doc(db, 'companies', 'dedetimax');
    const unsub = onSnapshot(
      compRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as any;
          if (data.companyWorkspace) {
            try {
              const remoteCompany = JSON.parse(data.companyWorkspace);
              setActiveCompany((prev) => {
                const mergedUsers = remoteCompany.users || prev.users;
                const hasLazaro = mergedUsers.some((u: any) => u.id === 'usr-lazaro' || u.name.toLowerCase().includes('lazar'));
                const finalUsers = hasLazaro ? mergedUsers : [
                  {
                    id: 'usr-lazaro',
                    name: 'Lázaro',
                    email: 'lazaro@dedetimax.com.br',
                    password: 'laz.ls2028',
                    role: 'master',
                    sectorIds: ['sec-comercial', 'sec-tecnico', 'sec-financeiro', 'sec-suporte'],
                    status: 'online',
                    initials: 'LZ',
                    avatarBg: '#059669',
                    allowedSections: DEFAULT_MASTER_SECTIONS,
                  },
                  ...mergedUsers,
                ];

                return {
                  ...INITIAL_COMPANY,
                  ...remoteCompany,
                  users: finalUsers,
                };
              });
            } catch {}
          }
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      const compRef = doc(db, 'companies', 'dedetimax');
      setDoc(
        compRef,
        {
          companyWorkspace: JSON.stringify(activeCompany),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [activeCompany]);

  const activeUser = useMemo(() => {
    return (
      activeCompany.users.find((u) => u.id === activeUserId) || activeCompany.users[0]
    );
  }, [activeCompany, activeUserId]);

  const lastIncomingTsRef = useRef<number>(Date.now());
  const lastMetaIncomingTsRef = useRef<number>(Date.now());
  const seenIncomingIdsRef = useRef<Set<string>>(new Set());
  const seenMetaIdsRef = useRef<Set<string>>(new Set());
  const seenFollowUpEventsRef = useRef<Set<string>>(new Set());
  const autoReplyCooldownRef = useRef<Map<string, number>>(new Map());
  const activeCompanyRef = useRef<CompanyWorkspace>(activeCompany);
  const lastAutoSyncedContactsCountRef = useRef<number>(-1);

  useEffect(() => {
    activeCompanyRef.current = activeCompany;
  }, [activeCompany]);

  // Persist to localStorage automatically
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          company: activeCompany,
          activeUserId,
          notifications,
        })
      );
    } catch {
      // Ignore quota exceeded
    }
  }, [activeCompany, activeUserId, notifications]);

  // Sync real Baileys connection status and incoming messages from backend
  useEffect(() => {
    let active = true;
    const syncBaileys = async () => {
      try {
        const snapshot = await getWhatsAppStatus();
        if (!active) return;

        const isConnectedNow = snapshot.status === 'connected';
        setActiveCompany((prev) => {
          const nextStatus = isConnectedNow ? 'conectado' : 'desconectado';
          const nextNumber = snapshot.phoneNumber || prev.whatsapp.number;
          const nextDevice = snapshot.deviceLabel || prev.whatsapp.device;
          const nextSync = snapshot.lastSync || prev.whatsapp.lastSync;
          if (
            prev.whatsapp.status === nextStatus &&
            prev.whatsapp.number === nextNumber &&
            prev.whatsapp.device === nextDevice &&
            prev.whatsapp.lastSync === nextSync
          ) {
            return prev;
          }
          return {
            ...prev,
            whatsapp: {
              ...prev.whatsapp,
              status: nextStatus,
              number: nextNumber,
              device: nextDevice,
              lastSync: nextSync,
            },
          };
        });

        if (!isConnectedNow) {
          setWaContactsCount(0);
          return;
        }

        const serverContactsCount = snapshot.contactsCount ?? 0;
        setWaContactsCount(serverContactsCount);

        if (
          serverContactsCount > 0 &&
          serverContactsCount !== lastAutoSyncedContactsCountRef.current
        ) {
          lastAutoSyncedContactsCountRef.current = serverContactsCount;
          const fetched = await getWhatsAppContacts('', 600);
          if (active && fetched.contacts.length > 0) {
            setActiveCompany((comp) => {
              const merged = mergeWhatsAppContactsIntoList(
                comp.contacts,
                fetched.contacts,
                comp.users[0]?.id || ''
              );
              if (merged.added === 0 && merged.updated === 0) return comp;
              return {
                ...comp,
                contacts: merged.contacts,
              };
            });
          }
        }

        const incoming = await getIncomingWhatsAppMessages(
          lastIncomingTsRef.current
        );
        if (!active || incoming.length === 0) return;

        for (const msg of incoming) {
          if (msg.timestamp > lastIncomingTsRef.current) {
            lastIncomingTsRef.current = msg.timestamp;
          }
          if (seenIncomingIdsRef.current.has(msg.id)) continue;
          seenIncomingIdsRef.current.add(msg.id);

          const normalizedIncomingKey = phoneMatchKey(msg.phone);
          const lidDigits = msg.lidJid
            ? msg.lidJid.split('@')[0].replace(/\D/g, '')
            : '';
          const replyJid = msg.replyJid || msg.remoteJid;
          const timeStr = formatCurrentTime();
          const currentComp = activeCompanyRef.current;

          setActiveCompany((comp) => {
            const existingIdx = comp.contacts.findIndex((c) => {
              if (c.whatsappJid && c.whatsappJid === replyJid) return true;
              const cDigits = c.phone.replace(/\D/g, '');
              if (lidDigits && cDigits === lidDigits) return true;
              return (
                Boolean(normalizedIncomingKey) &&
                phoneMatchKey(c.phone) === normalizedIncomingKey
              );
            });

            const nextContacts = [...comp.contacts];
            let contact: Contact;

            if (existingIdx >= 0) {
              const cur = nextContacts[existingIdx];
              const curDigits = cur.phone.replace(/\D/g, '');
              const needsPhoneRepair =
                (Boolean(lidDigits) && curDigits === lidDigits) ||
                (!curDigits.startsWith('55') && curDigits.length >= 14);
              const needsNameUpgrade =
                isLikelyRawPhoneOrLid(cur.name) &&
                Boolean(msg.pushName) &&
                !isLikelyRawPhoneOrLid(msg.pushName);

              contact = {
                ...cur,
                phone: needsPhoneRepair ? msg.phone : cur.phone,
                name: needsNameUpgrade ? msg.pushName : cur.name,
                whatsappJid: replyJid,
                source: cur.source || 'whatsapp',
              };
              nextContacts[existingIdx] = contact;
            } else {
              contact = {
                id: `ct-wa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                name: msg.pushName || msg.phone,
                phone: msg.phone,
                address: 'Contato via WhatsApp',
                nicheValue: 'Atendimento WhatsApp',
                propertyType: 'WhatsApp',
                tags: ['Novo lead'],
                assigneeId: '',
                notes: 'Contato criado automaticamente a partir de mensagem recebida no WhatsApp.',
                whatsappJid: replyJid,
                source: 'whatsapp',
                createdAt: new Date().toLocaleDateString('pt-BR'),
              };
              nextContacts.unshift(contact);
            }

            const resolvedContact: Contact = contact;
            const existingConv = comp.conversations.find(
              (c) => c.contactId === resolvedContact.id
            );
            const chatMsg = {
              id: `wa-in-${msg.id}`,
              sender: 'client' as const,
              type: (msg.type || 'text') as any,
              text: msg.text,
              timestamp: timeStr,
              mediaUrl: msg.mediaUrl,
              duration: msg.duration,
              fileName: msg.fileName,
              read: false,
            };

            let nextConversations = comp.conversations;
            if (existingConv) {
              nextConversations = comp.conversations.map((c) =>
                c.id === existingConv.id
                  ? {
                      ...c,
                      status: 'aberta' as const,
                      unanswered: true,
                      unreadCount: c.unreadCount + 1,
                      lastMessage: msg.text,
                      lastMessageTime: timeStr,
                      messages: [...c.messages, chatMsg],
                    }
                  : c
              );
            } else {
              const newConv: Conversation = {
                id: `conv-wa-${Date.now()}`,
                contactId: resolvedContact.id,
                sectorId: comp.sectors[0]?.id || '',
                assigneeId: '',
                status: 'aberta',
                unanswered: true,
                unreadCount: 1,
                lastMessage: msg.text,
                lastMessageTime: timeStr,
                startedAt: timeStr,
                durationMinutes: 0,
                firstResponseMinutes: 0,
                transfersCount: 0,
                messages: [chatMsg],
              };
              nextConversations = [newConv, ...comp.conversations];
            }

            return {
              ...comp,
              contacts: nextContacts,
              conversations: nextConversations,
              whatsapp: {
                ...comp.whatsapp,
                messagesToday: comp.whatsapp.messagesToday + 1,
              },
            };
          });

          setNotifications((prev) => [
            {
              id: `notif-wa-${msg.id}`,
              type: 'mensagem' as const,
              title: `WhatsApp de ${msg.pushName || msg.phone}`,
              description: msg.text.slice(0, 90),
              time: timeStr,
              read: false,
              targetSection: 'caixa' as const,
            },
            ...prev,
          ].slice(0, 20));

          if (currentComp.settings.notifySound) {
            playNotificationChime();
          }
          if (currentComp.settings.notifyBrowser) {
            triggerBrowserAlert(
              `WhatsApp de ${msg.pushName || msg.phone}`,
              msg.text.slice(0, 90)
            );
          }

          // Automatic out-of-hours reply when outside configured business hours (60m cooldown per number)
          const hoursEval = evaluateBusinessHours(currentComp.businessHours);
          if (
            !hoursEval.isOpen &&
            currentComp.businessHours.outOfHoursEnabled
          ) {
            const lastSentAt =
              autoReplyCooldownRef.current.get(normalizedIncomingKey) || 0;
            if (Date.now() - lastSentAt > 60 * 60 * 1000) {
              autoReplyCooldownRef.current.set(
                normalizedIncomingKey,
                Date.now()
              );
              const absenceText = interpolateTemplate(
                currentComp.businessHours.outOfHoursMessage,
                {
                  empresa: currentComp.name,
                  horario_retorno: hoursEval.nextOpeningLabel,
                }
              );
              const menuLines = currentComp.chatbot.options
                .map((o) => `*${o.number}* – ${o.label}`)
                .join('\n');
              const finalAutoReply =
                currentComp.businessHours.includeMenuOutOfHours && menuLines
                  ? `${absenceText}\n\n${menuLines}`
                  : absenceText;

              void sendWhatsAppMessage(msg.phone, finalAutoReply, replyJid);
            }
          }
        }

        // Sync automated follow-ups with backend scheduler
        const serverJobs = await getScheduledFollowUps();
        if (!active) return;

        const serverJobMap = new Map(serverJobs.map((j) => [j.id, j]));
        const latestComp = activeCompanyRef.current;

        // Ensure local pending auto-send follow-ups are registered on the server
        for (const fu of latestComp.followups) {
          if (
            fu.status === 'pendente' &&
            fu.autoSend &&
            fu.autoSendStatus !== 'enviado' &&
            fu.autoSendStatus !== 'erro' &&
            !serverJobMap.has(fu.id)
          ) {
            const contact = latestComp.contacts.find((c) => c.id === fu.contactId);
            if (!contact || contact.optedOut) continue;
            const assignee = latestComp.users.find((u) => u.id === fu.assigneeId);
            const msgText =
              fu.customMessage?.trim() ||
              interpolateTemplate(latestComp.settings.followupTemplate, {
                nome: contact.name.split(' ')[0],
                atendente: (assignee?.name || latestComp.users[0]?.name || 'Equipe').split(' ')[0],
              });
            void scheduleAutoFollowUp({
              id: fu.id,
              contactId: contact.id,
              contactName: contact.name,
              phone: contact.phone,
              jid: contact.whatsappJid,
              message: msgText,
              scheduledAt: parseDueDateTimeMs(fu.dueDate, fu.dueTime),
            });
          }
        }

        // Reconcile sent or failed server follow-ups back into CRM UI & Inbox
        for (const job of serverJobs) {
          const eventKey = `${job.id}:${job.status}:${job.updatedAt}`;
          if (seenFollowUpEventsRef.current.has(eventKey)) continue;

          const localFu = latestComp.followups.find((f) => f.id === job.id);
          if (!localFu) continue;

          if (job.status === 'sent' && localFu.autoSendStatus !== 'enviado') {
            seenFollowUpEventsRef.current.add(eventKey);
            const sentDate = new Date(job.sentAt || Date.now());
            const sentTimeStr = sentDate.toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            });

            setActiveCompany((comp) => {
              const targetContact = comp.contacts.find((c) => c.id === localFu.contactId);
              const updatedContacts =
                targetContact && job.resolvedJid && targetContact.whatsappJid !== job.resolvedJid
                  ? comp.contacts.map((c) =>
                      c.id === targetContact.id
                        ? {
                            ...c,
                            whatsappJid: job.resolvedJid,
                            phone: job.resolvedPhone || c.phone,
                          }
                        : c
                    )
                  : comp.contacts;

              const autoMsg = {
                id: `fu-auto-${job.id}-${job.sentAt || Date.now()}`,
                sender: 'agent' as const,
                senderName: 'Follow-up automático',
                type: 'text' as const,
                text: job.message,
                timestamp: sentTimeStr,
                read: true,
              };

              const existingConv = comp.conversations.find(
                (c) => c.contactId === localFu.contactId
              );
              let nextConversations = comp.conversations;
              if (existingConv) {
                nextConversations = comp.conversations.map((c) =>
                  c.id === existingConv.id
                    ? {
                        ...c,
                        status: 'aberta' as const,
                        unanswered: false,
                        lastMessage: job.message,
                        lastMessageTime: sentTimeStr,
                        messages: [...c.messages, autoMsg],
                      }
                    : c
                );
              } else if (targetContact) {
                const newConv: Conversation = {
                  id: `conv-fu-${Date.now()}`,
                  contactId: targetContact.id,
                  sectorId: comp.sectors[0]?.id || '',
                  assigneeId: localFu.assigneeId || comp.users[0]?.id || '',
                  status: 'aberta',
                  unanswered: false,
                  unreadCount: 0,
                  lastMessage: job.message,
                  lastMessageTime: sentTimeStr,
                  startedAt: sentTimeStr,
                  durationMinutes: 1,
                  firstResponseMinutes: 1,
                  transfersCount: 0,
                  messages: [autoMsg],
                };
                nextConversations = [newConv, ...comp.conversations];
              }

              return {
                ...comp,
                contacts: updatedContacts,
                conversations: nextConversations,
                followups: comp.followups.map((f) =>
                  f.id === job.id
                    ? {
                        ...f,
                        status: 'concluido' as const,
                        autoSendStatus: 'enviado' as const,
                        autoSentAt: sentTimeStr,
                        autoSendError: undefined,
                      }
                    : f
                ),
                whatsapp: {
                  ...comp.whatsapp,
                  messagesToday: comp.whatsapp.messagesToday + 1,
                },
              };
            });

            setNotifications((prev) =>
              [
                {
                  id: `notif-fu-sent-${job.id}-${Date.now()}`,
                  type: 'followup' as const,
                  title: `Follow-up enviado para ${job.contactName}`,
                  description: job.message.slice(0, 90),
                  time: sentTimeStr,
                  read: false,
                  targetSection: 'followups' as const,
                },
                ...prev,
              ].slice(0, 20)
            );

            if (latestComp.settings.notifySound) {
              playNotificationChime();
            }
          } else if (
            job.status === 'failed' &&
            (localFu.autoSendStatus !== 'erro' ||
              localFu.autoSendError !== job.lastError)
          ) {
            seenFollowUpEventsRef.current.add(eventKey);
            setActiveCompany((comp) => ({
              ...comp,
              followups: comp.followups.map((f) =>
                f.id === job.id
                  ? {
                      ...f,
                      autoSendStatus: 'erro' as const,
                      autoSendError:
                        job.lastError || 'Falha no envio automático pelo WhatsApp.',
                    }
                  : f
              ),
            }));
          }
        }
      } catch {
        // Ignore transient polling failures
      }
    };

    void syncBaileys();
    const intervalId = window.setInterval(() => {
      void syncBaileys();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  // Poll Meta (Instagram Direct & Facebook Messenger) status and incoming messages
  useEffect(() => {
    let active = true;

    const syncMeta = async () => {
      try {
        const snapshot = await getMetaStatus();
        if (!active) return;
        setMetaStatus(snapshot);

        if (!snapshot.instagram.connected && !snapshot.facebook.connected) {
          return;
        }

        const incomingMeta = await getIncomingMetaMessages(
          lastMetaIncomingTsRef.current
        );
        if (!active || incomingMeta.length === 0) return;

        for (const msg of incomingMeta) {
          if (msg.timestamp > lastMetaIncomingTsRef.current) {
            lastMetaIncomingTsRef.current = msg.timestamp;
          }
          if (seenMetaIdsRef.current.has(msg.id)) continue;
          seenMetaIdsRef.current.add(msg.id);

          const channelLabel =
            msg.channel === 'instagram' ? 'Instagram' : 'Facebook';
          const timeStr = formatCurrentTime();
          const currentComp = activeCompanyRef.current;

          setActiveCompany((comp) => {
            const existingIdx = comp.contacts.findIndex(
              (c) =>
                c.channel === msg.channel &&
                c.externalRecipientId === msg.senderId
            );
            const nextContacts = [...comp.contacts];
            let contact: Contact;

            if (existingIdx >= 0) {
              const cur = nextContacts[existingIdx];
              contact = {
                ...cur,
                name:
                  cur.name.startsWith('Instagram #') ||
                  cur.name.startsWith('Facebook #')
                    ? msg.senderName
                    : cur.name,
                channelHandle: msg.senderHandle || cur.channelHandle,
              };
              nextContacts[existingIdx] = contact;
            } else {
              contact = {
                id: `ct-${msg.channel}-${msg.senderId}`,
                name: msg.senderName,
                phone:
                  msg.senderHandle ||
                  (msg.channel === 'instagram'
                    ? 'Instagram Direct'
                    : 'Facebook Messenger'),
                address: `Contato via ${channelLabel}`,
                nicheValue: `Atendimento ${channelLabel}`,
                propertyType: channelLabel,
                tags: [channelLabel],
                assigneeId: comp.users[0]?.id || '',
                notes: `Contato criado automaticamente via ${channelLabel}.`,
                channel: msg.channel,
                channelHandle: msg.senderHandle,
                externalRecipientId: msg.senderId,
                source: msg.channel,
                createdAt: new Date().toLocaleDateString('pt-BR'),
              };
              nextContacts.unshift(contact);
            }

            const existingConv = comp.conversations.find(
              (c) => c.contactId === contact.id
            );
            const chatMsg = {
              id: `meta-in-${msg.id}`,
              sender: 'client' as const,
              type: (msg.type || 'text') as any,
              text: msg.text,
              mediaUrl: msg.mediaUrl,
              timestamp: timeStr,
              read: false,
            };

            let nextConversations = comp.conversations;
            if (existingConv) {
              nextConversations = comp.conversations.map((c) =>
                c.id === existingConv.id
                  ? {
                      ...c,
                      channel: msg.channel,
                      status: 'aberta' as const,
                      unanswered: true,
                      unreadCount: c.unreadCount + 1,
                      lastMessage: msg.text,
                      lastMessageTime: timeStr,
                      messages: [...c.messages, chatMsg],
                    }
                  : c
              );
            } else {
              const newConv: Conversation = {
                id: `conv-${msg.channel}-${Date.now()}`,
                contactId: contact.id,
                channel: msg.channel,
                sectorId: comp.sectors[0]?.id || '',
                assigneeId: contact.assigneeId || comp.users[0]?.id || '',
                status: 'aberta',
                unanswered: true,
                unreadCount: 1,
                lastMessage: msg.text,
                lastMessageTime: timeStr,
                startedAt: timeStr,
                durationMinutes: 0,
                firstResponseMinutes: 0,
                transfersCount: 0,
                messages: [chatMsg],
              };
              nextConversations = [newConv, ...comp.conversations];
            }

            return {
              ...comp,
              contacts: nextContacts,
              conversations: nextConversations,
            };
          });

          setNotifications((prev) =>
            [
              {
                id: `notif-meta-${msg.id}`,
                type: 'mensagem' as const,
                title: `${channelLabel} de ${msg.senderName}`,
                description: msg.text.slice(0, 90),
                time: timeStr,
                read: false,
                targetSection: 'caixa' as const,
              },
              ...prev,
            ].slice(0, 20)
          );

          if (currentComp.settings.notifySound) {
            playNotificationChime();
          }
          if (currentComp.settings.notifyBrowser) {
            triggerBrowserAlert(
              `${channelLabel} de ${msg.senderName}`,
              msg.text.slice(0, 90)
            );
          }

          // Automatic out-of-hours reply on Instagram / Facebook (60m cooldown per sender)
          const hoursEval = evaluateBusinessHours(currentComp.businessHours);
          if (
            !hoursEval.isOpen &&
            currentComp.businessHours.outOfHoursEnabled
          ) {
            const cooldownKey = `${msg.channel}:${msg.senderId}`;
            const lastSentAt =
              autoReplyCooldownRef.current.get(cooldownKey) || 0;
            if (Date.now() - lastSentAt > 60 * 60 * 1000) {
              autoReplyCooldownRef.current.set(cooldownKey, Date.now());
              const absenceText = interpolateTemplate(
                currentComp.businessHours.outOfHoursMessage,
                {
                  empresa: currentComp.name,
                  horario_retorno: hoursEval.nextOpeningLabel,
                }
              );
              void sendMetaMessage(msg.channel, msg.senderId, absenceText);
            }
          }
        }
      } catch {
        // Ignore transient Meta polling errors
      }
    };

    void syncMeta();
    const metaInterval = window.setInterval(() => {
      void syncMeta();
    }, 6000);
    return () => {
      active = false;
      window.clearInterval(metaInterval);
    };
  }, []);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user && user.emailVerified) {
        try {
          const userRef = doc(db, 'users', user.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: user.uid,
              displayName: (user.displayName || 'Administrador Laema').slice(0, 120),
              email: (user.email || 'usuario@laema.com.br').slice(0, 160),
              activeCompanyId: activeCompany.id,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          setCloudSyncStatus('synced');
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
        }
      } else {
        setCloudSyncStatus('local');
      }
    });
    return unsub;
  }, []);

  const showToast = (
    text: string,
    tone: 'success' | 'info' | 'warning' = 'success'
  ) => {
    const id = `toast-${Date.now()}`;
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  };

  const setActiveUserId = (userId: string) => {
    const target = activeCompany.users.find((u) => u.id === userId);
    if (!target) return;
    setActiveUserIdState(userId);

    // If current section is not allowed for the new active user, redirect to their first permitted section
    if (!isSectionAllowedForUser(target, activeSection)) {
      const firstAllowed =
        ALL_MENU_SECTIONS.find((s) => isSectionAllowedForUser(target, s.id))?.id ||
        'caixa';
      setActiveSectionState(firstAllowed);
    }

    const roleLabel = target.role === 'master' ? 'Master' : 'Atendente normal';
    showToast(`Perfil ativo: ${target.name} (${roleLabel})`, 'info');
  };

  const setActiveSection = (section: SectionId) => {
    if (!isSectionAllowedForUser(activeUser, section)) {
      const sectionDef = ALL_MENU_SECTIONS.find((s) => s.id === section);
      showToast(
        `Acesso restrito: este usuário não possui permissão para acessar "${sectionDef?.label || 'este menu'}".`,
        'warning'
      );
      return;
    }
    setActiveSectionState(section);
  };

  const openConfigTab = (tabId: string) => {
    setConfigInitialTab(tabId);
    setActiveSection('configuracoes');
  };

  const clearConfigInitialTab = () => {
    setConfigInitialTab(null);
  };

  const updateActiveCompany = (
    updater: (company: CompanyWorkspace) => CompanyWorkspace
  ) => {
    setActiveCompany((prev) => updater(prev));
  };

  const addNotification = (notif: Omit<NotificationItem, 'id' | 'read'>) => {
    const newNotif: NotificationItem = {
      ...notif,
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      read: false,
    };
    setNotifications((prev) => [newNotif, ...prev].slice(0, 20));
    if (activeCompany.settings.notifySound) {
      playNotificationChime();
    }
    if (activeCompany.settings.notifyBrowser) {
      triggerBrowserAlert(notif.title, notif.description);
    }
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const logAudit = (action: string, target: string) => {
    const entry: AuditLogItem = {
      id: `aud-${Date.now()}`,
      actorName: activeUser.name,
      action,
      target,
      timestamp: formatDateTimeNow(),
    };
    updateActiveCompany((comp) => ({
      ...comp,
      auditLogs: [entry, ...comp.auditLogs],
    }));
  };

  const openConversationForContact = (
    contactId: string,
    prefillMessage?: string
  ) => {
    const existingConv = activeCompany.conversations.find(
      (c) => c.contactId === contactId
    );
    if (existingConv) {
      setSelectedConversationId(existingConv.id);
    } else {
      const contact = activeCompany.contacts.find((c) => c.id === contactId);
      const newConvId = `conv-${Date.now()}`;
      const newConv: Conversation = {
        id: newConvId,
        contactId,
        sectorId: activeCompany.sectors[0]?.id || 'sec-comercial',
        assigneeId: activeUser.id,
        status: 'aberta',
        unreadCount: 0,
        unanswered: false,
        lastMessage: prefillMessage || 'Nova conversa iniciada',
        lastMessageTime: 'Agora',
        startedAt: formatDateTimeNow(),
        durationMinutes: 1,
        firstResponseMinutes: 1,
        transfersCount: 0,
        messages: [
          {
            id: `sys-${Date.now()}`,
            sender: 'system',
            type: 'system',
            text: `Conversa iniciada com ${contact?.name || 'contato'} por ${activeUser.name}.`,
            timestamp: 'Agora',
          },
        ],
      };
      updateActiveCompany((comp) => ({
        ...comp,
        conversations: [newConv, ...comp.conversations],
      }));
      setSelectedConversationId(newConvId);
    }
    if (prefillMessage) {
      setDraftInboxMessage(prefillMessage);
    }
    setActiveSectionState('caixa');
  };

  const syncActiveCompanyToCloud = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      showToast('Faça login com Google para sincronizar na nuvem.', 'info');
      return;
    }
    setCloudSyncStatus('syncing');
    const compId = `${firebaseUser.uid.slice(0, 8)}_${activeCompany.id}`;
    try {
      const companyRef = doc(db, 'companies', compId);
      await setDoc(
        companyRef,
        {
          ownerId: firebaseUser.uid,
          name: activeCompany.name.slice(0, 140),
          cnpj: activeCompany.cnpj.slice(0, 24),
          niche: activeCompany.niche,
          plan: 'pro',
          status: 'ativa',
          whatsappStatus: activeCompany.whatsapp.status,
          whatsappNumber: activeCompany.whatsapp.number.slice(0, 32),
          usersCount: activeCompany.users.length,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // Sync ALL team users
      for (const usr of activeCompany.users) {
        const uRef = doc(db, 'companies', compId, 'users', usr.id);
        await setDoc(
          uRef,
          {
            name: usr.name,
            email: usr.email,
            password: usr.password || '123456',
            role: usr.role,
            sectorIds: usr.sectorIds || [],
            status: usr.status,
            initials: usr.initials,
            avatarBg: usr.avatarBg,
            allowedSections: usr.allowedSections || [],
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      // Sync ALL conversations
      for (const conv of activeCompany.conversations) {
        const cRef = doc(db, 'companies', compId, 'conversations', conv.id);
        await setDoc(
          cRef,
          {
            contactId: conv.contactId,
            sectorId: conv.sectorId,
            assigneeId: conv.assigneeId || '',
            status: conv.status,
            unreadCount: conv.unreadCount,
            unanswered: Boolean(conv.unanswered),
            lastMessage: (conv.lastMessage || '').slice(0, 500),
            lastMessageTime: conv.lastMessageTime || '',
            startedAt: conv.startedAt || '',
            messages: (conv.messages || []).slice(-100),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      // Sync ALL contacts
      for (const ct of activeCompany.contacts) {
        const ctRef = doc(db, 'companies', compId, 'contacts', ct.id);
        await setDoc(
          ctRef,
          {
            name: ct.name.slice(0, 120),
            phone: ct.phone.slice(0, 32),
            address: (ct.address || '').slice(0, 240),
            nicheValue: (ct.nicheValue || '').slice(0, 120),
            propertyType: (ct.propertyType || '').slice(0, 80),
            tags: ct.tags || [],
            assigneeId: ct.assigneeId || '',
            notes: (ct.notes || '').slice(0, 1000),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      setCloudSyncStatus('synced');
      showToast('Usuários e dados sincronizados na nuvem com sucesso!', 'success');
    } catch (error) {
      setCloudSyncStatus('local');
      handleFirestoreError(error, OperationType.WRITE, `companies/${compId}`);
    }
  };

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Conta Google conectada ao Laema CRM!', 'success');
    } catch {
      showToast('Login cancelado ou bloqueado pelo navegador.', 'warning');
    }
  };

  const signOutGoogle = async () => {
    await signOut(auth);
    setCloudSyncStatus('local');
    showToast('Sessão na nuvem encerrada. Modo local ativo.', 'info');
  };

  const syncContactsFromWhatsApp = async (
    forceServerResync = true
  ): Promise<{ added: number; total: number; error?: string }> => {
    try {
      const response = forceServerResync
        ? await syncWhatsAppContacts()
        : { ok: true, ...(await getWhatsAppContacts('', 600)) };

      if (!response.ok) {
        return {
          added: 0,
          total: 0,
          error: response.error || 'Não foi possível sincronizar os contatos.',
        };
      }

      setWaContactsCount(response.total);
      lastAutoSyncedContactsCountRef.current = response.total;

      let addedCount = 0;
      setActiveCompany((comp) => {
        const merged = mergeWhatsAppContactsIntoList(
          comp.contacts,
          response.contacts,
          comp.users[0]?.id || ''
        );
        addedCount = merged.added;
        if (merged.added === 0 && merged.updated === 0) return comp;
        return {
          ...comp,
          contacts: merged.contacts,
        };
      });

      return { added: addedCount, total: response.total };
    } catch {
      return {
        added: 0,
        total: 0,
        error: 'Erro ao consultar contatos no servidor WhatsApp.',
      };
    }
  };

  const scheduleFollowUpOnServer = async (
    item: FollowUpItem
  ): Promise<{ ok: boolean; error?: string }> => {
    const comp = activeCompanyRef.current;
    const contact = comp.contacts.find((c) => c.id === item.contactId);
    if (!contact) {
      return { ok: false, error: 'Contato não encontrado.' };
    }
    if (contact.optedOut) {
      return {
        ok: false,
        error: 'Contato em opt-out LGPD — envio automático bloqueado.',
      };
    }
    const assignee = comp.users.find((u) => u.id === item.assigneeId);
    const message =
      item.customMessage?.trim() ||
      interpolateTemplate(comp.settings.followupTemplate, {
        nome: contact.name.split(' ')[0],
        atendente: (assignee?.name || activeUser.name).split(' ')[0],
      });

    const result = await scheduleAutoFollowUp({
      id: item.id,
      contactId: contact.id,
      contactName: contact.name,
      phone: contact.phone,
      jid: contact.whatsappJid,
      message,
      scheduledAt: parseDueDateTimeMs(item.dueDate, item.dueTime),
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    return { ok: true };
  };

  const cancelFollowUpOnServer = async (id: string): Promise<void> => {
    await cancelAutoFollowUp(id);
  };

  const sendFollowUpNow = async (
    item: FollowUpItem
  ): Promise<{ ok: boolean; error?: string }> => {
    const comp = activeCompanyRef.current;
    const contact = comp.contacts.find((c) => c.id === item.contactId);
    if (!contact) {
      return { ok: false, error: 'Contato não encontrado.' };
    }
    if (contact.optedOut) {
      return {
        ok: false,
        error: 'Contato em opt-out LGPD — envio bloqueado.',
      };
    }
    if (comp.whatsapp.status !== 'conectado') {
      return {
        ok: false,
        error: 'Conecte o WhatsApp primeiro na aba Conexão WhatsApp.',
      };
    }

    const assignee = comp.users.find((u) => u.id === item.assigneeId);
    const body =
      item.customMessage?.trim() ||
      interpolateTemplate(comp.settings.followupTemplate, {
        nome: contact.name.split(' ')[0],
        atendente: (assignee?.name || activeUser.name).split(' ')[0],
      });

    const sendRes = await sendWhatsAppMessage(
      contact.phone,
      body,
      contact.whatsappJid
    );

    if (!sendRes.ok) {
      updateActiveCompany((c) => ({
        ...c,
        followups: c.followups.map((f) =>
          f.id === item.id
            ? {
                ...f,
                autoSendStatus: 'erro',
                autoSendError: sendRes.error || 'Erro ao enviar via WhatsApp.',
              }
            : f
        ),
      }));
      return { ok: false, error: sendRes.error || 'Erro ao enviar via WhatsApp.' };
    }

    void cancelAutoFollowUp(item.id);
    const timeStr = formatCurrentTime();
    const sentMsg = {
      id: `fu-now-${Date.now()}`,
      sender: 'agent' as const,
      senderName: activeUser.name,
      type: 'text' as const,
      text: body,
      timestamp: timeStr,
      read: true,
    };

    updateActiveCompany((c) => {
      const existingConv = c.conversations.find((cv) => cv.contactId === contact.id);
      let nextConversations = c.conversations;
      if (existingConv) {
        nextConversations = c.conversations.map((cv) =>
          cv.id === existingConv.id
            ? {
                ...cv,
                status: 'aberta' as const,
                unanswered: false,
                lastMessage: body,
                lastMessageTime: timeStr,
                messages: [...cv.messages, sentMsg],
              }
            : cv
        );
      } else {
        const newConv: Conversation = {
          id: `conv-fu-${Date.now()}`,
          contactId: contact.id,
          sectorId: c.sectors[0]?.id || '',
          assigneeId: item.assigneeId || activeUser.id,
          status: 'aberta',
          unanswered: false,
          unreadCount: 0,
          lastMessage: body,
          lastMessageTime: timeStr,
          startedAt: timeStr,
          durationMinutes: 1,
          firstResponseMinutes: 1,
          transfersCount: 0,
          messages: [sentMsg],
        };
        nextConversations = [newConv, ...c.conversations];
      }

      return {
        ...c,
        contacts:
          sendRes.jid && sendRes.jid !== contact.whatsappJid
            ? c.contacts.map((ct) =>
                ct.id === contact.id
                  ? {
                      ...ct,
                      whatsappJid: sendRes.jid,
                      phone: sendRes.phone || ct.phone,
                    }
                  : ct
              )
            : c.contacts,
        conversations: nextConversations,
        followups: c.followups.map((f) =>
          f.id === item.id
            ? {
                ...f,
                status: 'concluido',
                autoSendStatus: 'enviado',
                autoSentAt: timeStr,
                autoSendError: undefined,
              }
            : f
        ),
        whatsapp: {
          ...c.whatsapp,
          messagesToday: c.whatsapp.messagesToday + 1,
        },
      };
    });

    logAudit('Enviou follow-up no WhatsApp', contact.name);
    return { ok: true };
  };

  const refreshMetaStatus = async (): Promise<void> => {
    try {
      const snapshot = await getMetaStatus();
      setMetaStatus(snapshot);
    } catch {
      // Ignore transient refresh failure
    }
  };

  const resetAllDataToClean = () => {
    setActiveCompany((comp) => ({
      ...comp,
      contacts: [],
      conversations: [],
      followups: [],
      invoices: [],
      deals: [],
      auditLogs: [],
      dailyAttendances: [],
    }));
    setNotifications([]);
    setSelectedConversationId(null);
    localStorage.removeItem(STORAGE_KEY);
    showToast('Todos os dados de teste foram apagados com sucesso.', 'success');
  };

  return (
    <CrmContext.Provider
      value={{
        activeCompany,
        activeUser,
        activeSection,
        setActiveSection,
        configInitialTab,
        openConfigTab,
        clearConfigInitialTab,
        setActiveUserId,
        updateActiveCompany,
        notifications,
        addNotification,
        markNotificationRead,
        markAllNotificationsRead,
        selectedConversationId,
        setSelectedConversationId,
        draftInboxMessage,
        setDraftInboxMessage,
        openConversationForContact,
        logAudit,
        toast,
        showToast,
        firebaseUser,
        authReady,
        cloudSyncStatus,
        signInWithGoogle,
        signOutGoogle,
        syncActiveCompanyToCloud,
        waContactsCount,
        syncContactsFromWhatsApp,
        scheduleFollowUpOnServer,
        cancelFollowUpOnServer,
        sendFollowUpNow,
        metaStatus,
        refreshMetaStatus,
        resetAllDataToClean,
        isAuthenticated,
        login,
        logout,
      }}
    >
      {children}
    </CrmContext.Provider>
  );
};

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error('useCrm must be used inside CrmProvider');
  return ctx;
}
