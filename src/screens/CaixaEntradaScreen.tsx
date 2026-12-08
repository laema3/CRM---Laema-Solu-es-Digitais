import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Info,
  Mic,
  Paperclip,
  Pause,
  Play,
  Plus,
  Search,
  Send,
  Tag,
  X,
} from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import {
  KITCHEN_IMG_URL,
  NICHE_META,
  SERVICE_VIDEO_THUMB_URL,
} from '../data/seedData';
import { ChannelType, ChatMessage } from '../types/crm';
import {
  computeFollowUpGroup,
  downloadFile,
  formatCurrentTime,
  getInitials,
  getLocalIsoDate,
  getTimeWithOffset,
  interpolateTemplate,
  maskPhoneForRole,
} from '../utils/crmHelpers';
import { sendWhatsAppMessage } from '../services/whatsappApi';
import { sendMetaMessage } from '../services/metaApi';

const CHANNEL_BADGE_META: Record<
  ChannelType,
  { label: string; className: string }
> = {
  whatsapp: {
    label: 'WhatsApp',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  instagram: {
    label: 'Instagram',
    className: 'bg-pink-50 text-[#E1306C] border-pink-200',
  },
  facebook: {
    label: 'Facebook',
    className: 'bg-blue-50 text-[#1877F2] border-blue-200',
  },
};

export const CaixaEntradaScreen: React.FC = () => {
  const {
    activeCompany,
    activeUser,
    selectedConversationId,
    setSelectedConversationId,
    draftInboxMessage,
    setDraftInboxMessage,
    updateActiveCompany,
    addNotification,
    scheduleFollowUpOnServer,
    logAudit,
    showToast,
  } = useCrm();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterTab, setFilterTab] = useState<'todas' | 'sem_resposta' | 'minhas'>(
    'todas'
  );
  const [channelFilter, setChannelFilter] = useState<'todos' | ChannelType>(
    'todos'
  );
  const [messageInput, setMessageInput] = useState('');
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferSectorId, setTransferSectorId] = useState('');
  const [transferAssigneeId, setTransferAssigneeId] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [showMobileDetails, setShowMobileDetails] = useState(false);
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');

  // Interactive media playback states
  const [playingMediaId, setPlayingMediaId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // Follow-up modal state
  const [followupModalOpen, setFollowupModalOpen] = useState(false);
  const [fuReason, setFuReason] = useState('');
  const [fuDate, setFuDate] = useState(() => getLocalIsoDate());
  const [fuTime, setFuTime] = useState(() => getTimeWithOffset(5));
  const [fuAutoSend, setFuAutoSend] = useState(true);

  // Contact notes draft
  const [notesDraft, setNotesDraft] = useState('');
  const [tagPickerOpen, setTagPickerOpen] = useState(false);

  // Create Call modal state
  const [createCallModalOpen, setCreateCallModalOpen] = useState(false);
  const [newCallName, setNewCallName] = useState('');
  const [newCallPhone, setNewCallPhone] = useState('');
  const [newCallChannel, setNewCallChannel] = useState<ChannelType>('whatsapp');
  const [newCallSectorId, setNewCallSectorId] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const nicheMeta = NICHE_META[activeCompany.niche];

  // RBAC: Usuario only sees conversations from their sectors
  const permittedConversations = useMemo(() => {
    if (activeUser.role === 'master') return activeCompany.conversations;
    return activeCompany.conversations.filter((c) =>
      activeUser.sectorIds.includes(c.sectorId)
    );
  }, [activeCompany.conversations, activeUser]);

  const filteredConversations = useMemo(() => {
    return permittedConversations.filter((conv) => {
      const contact = activeCompany.contacts.find((c) => c.id === conv.contactId);
      if (!contact) return false;

      const convChannel: ChannelType = conv.channel || contact.channel || 'whatsapp';
      if (channelFilter !== 'todos' && convChannel !== channelFilter) {
        return false;
      }

      if (filterTab === 'sem_resposta' && (!conv.unanswered || conv.status === 'finalizada')) {
        return false;
      }
      if (filterTab === 'minhas' && conv.assigneeId !== activeUser.id) {
        return false;
      }

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const match =
          contact.name.toLowerCase().includes(q) ||
          contact.phone.toLowerCase().includes(q) ||
          conv.lastMessage.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    permittedConversations,
    activeCompany.contacts,
    channelFilter,
    filterTab,
    activeUser.id,
    searchTerm,
  ]);

  const activeConversation = useMemo(() => {
    return (
      permittedConversations.find((c) => c.id === selectedConversationId) ||
      filteredConversations[0] ||
      null
    );
  }, [permittedConversations, selectedConversationId, filteredConversations]);

  const activeContact = useMemo(() => {
    if (!activeConversation) return null;
    return (
      activeCompany.contacts.find((c) => c.id === activeConversation.contactId) || null
    );
  }, [activeConversation, activeCompany.contacts]);

  // Apply prefilled draft message from Follow-ups / Cobranças
  useEffect(() => {
    if (draftInboxMessage) {
      setMessageInput(draftInboxMessage);
      setDraftInboxMessage('');
      setMobileView('chat');
    }
  }, [draftInboxMessage, setDraftInboxMessage]);

  useEffect(() => {
    if (activeContact) {
      setNotesDraft(activeContact.notes || '');
    }
  }, [activeContact?.id]);

  const handleCreateCall = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCallName.trim() || !newCallPhone.trim()) return;

    const contactName = newCallName.trim();
    const contactPhone = newCallPhone.trim();
    const existingContact = activeCompany.contacts.find(
      (c) => c.phone.replace(/\D/g, '') === contactPhone.replace(/\D/g, '')
    );
    const contactId = existingContact ? existingContact.id : `ct-${Date.now()}`;
    const foundConv = activeCompany.conversations.find((c) => c.contactId === contactId);
    const convId = foundConv ? foundConv.id : `conv-${Date.now()}`;

    updateActiveCompany((comp) => {
      let nextContacts = [...comp.contacts];
      if (!existingContact) {
        nextContacts.unshift({
          id: contactId,
          name: contactName,
          phone: contactPhone,
          address: 'Não informado',
          nicheValue: 'Chamada manual',
          propertyType: 'Geral',
          tags: ['Orçamento'],
          assigneeId: activeUser.id,
          notes: 'Criado via CRIAR CHAMADA',
          createdAt: new Date().toLocaleDateString('pt-BR'),
          channel: newCallChannel,
        });
      }

      const existingConv = comp.conversations.find((c) => c.contactId === contactId);
      let nextConversations = [...comp.conversations];
      if (!existingConv) {
        nextConversations.unshift({
          id: convId,
          contactId,
          sectorId: newCallSectorId || comp.sectors[0]?.id || 'sec-comercial',
          assigneeId: activeUser.id,
          status: 'aberta',
          unreadCount: 0,
          unanswered: false,
          lastMessage: 'Chamada iniciada manualmente',
          lastMessageTime: 'Agora',
          startedAt: 'Hoje',
          durationMinutes: 0,
          firstResponseMinutes: 0,
          transfersCount: 0,
          channel: newCallChannel,
          messages: [
            {
              id: `m-${Date.now()}`,
              sender: 'system',
              type: 'system',
              text: `Conversa/chamada iniciada manualmente por ${activeUser.name}`,
              timestamp: 'Agora',
            },
          ],
        });
      }

      return {
        ...comp,
        contacts: nextContacts,
        conversations: nextConversations,
      };
    });

    setSelectedConversationId(convId);
    setCreateCallModalOpen(false);
    setNewCallName('');
    setNewCallPhone('');
    setMobileView('chat');
    showToast(`Chamada iniciada com ${contactName}.`, 'success');
    logAudit(`Iniciou chamada manual para ${contactName}`, activeCompany.name);
  };

  useEffect(() => {
    if (activeConversation) {
      setTransferSectorId(activeConversation.sectorId);
      setTransferAssigneeId(activeConversation.assigneeId);
    }
  }, [activeConversation?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages.length]);

  const slashSuggestions = useMemo(() => {
    if (!messageInput.startsWith('/')) return [];
    const query = messageInput.toLowerCase();
    return activeCompany.quickReplies.filter((qr) =>
      qr.shortcut.toLowerCase().startsWith(query)
    );
  }, [messageInput, activeCompany.quickReplies]);

  const handleSelectConversation = (convId: string) => {
    setSelectedConversationId(convId);
    setMobileView('chat');
    setTransferOpen(false);
    // Mark unread as read
    updateActiveCompany((comp) => ({
      ...comp,
      conversations: comp.conversations.map((c) =>
        c.id === convId ? { ...c, unreadCount: 0 } : c
      ),
    }));
  };

  const appendMessage = (msg: ChatMessage, isClient = false) => {
    if (!activeConversation) return;
    updateActiveCompany((comp) => ({
      ...comp,
      whatsapp: {
        ...comp.whatsapp,
        messagesToday: comp.whatsapp.messagesToday + 1,
      },
      conversations: comp.conversations.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              status: c.status === 'finalizada' ? 'aberta' : c.status,
              unanswered: isClient,
              unreadCount: 0,
              lastMessage: msg.text || msg.fileName || 'Mídia enviada',
              lastMessageTime: msg.timestamp,
              messages: [...c.messages, msg],
            }
          : c
      ),
    }));
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = messageInput.trim();
    if (!text || !activeConversation) return;

    // Resolve exact shortcut match automatically
    const exactShortcut = activeCompany.quickReplies.find(
      (q) => q.shortcut.toLowerCase() === text.toLowerCase()
    );
    const finalBody = exactShortcut ? exactShortcut.content : text;

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: 'agent',
      senderName: activeUser.name,
      type: 'text',
      text: finalBody,
      timestamp: formatCurrentTime(),
      read: true,
    };

    appendMessage(newMsg, false);
    setMessageInput('');

    const activeChannel: ChannelType =
      activeConversation.channel || activeContact?.channel || 'whatsapp';

    if (
      (activeChannel === 'instagram' || activeChannel === 'facebook') &&
      activeContact?.externalRecipientId
    ) {
      const metaRes = await sendMetaMessage(
        activeChannel,
        activeContact.externalRecipientId,
        finalBody
      );
      if (!metaRes.ok) {
        showToast(
          `Mensagem registrada no CRM, mas o ${
            activeChannel === 'instagram' ? 'Instagram' : 'Facebook'
          } retornou: ${metaRes.error || 'erro ao enviar'}`,
          'warning'
        );
      }
    } else if (
      activeCompany.whatsapp.status === 'conectado' &&
      activeContact?.phone
    ) {
      const result = await sendWhatsAppMessage(
        activeContact.phone,
        finalBody,
        activeContact.whatsappJid
      );
      if (result.ok && result.jid && result.jid !== activeContact.whatsappJid) {
        updateActiveCompany((comp) => ({
          ...comp,
          contacts: comp.contacts.map((c) =>
            c.id === activeContact.id
              ? {
                  ...c,
                  whatsappJid: result.jid,
                  phone: result.phone || c.phone,
                }
              : c
          ),
        }));
      } else if (!result.ok) {
        showToast(
          `Mensagem registrada no CRM, mas o WhatsApp retornou: ${
            result.error || 'erro ao enviar'
          }`,
          'warning'
        );
      }
    }
  };

  const handleSendAttachment = (kind: 'image' | 'video' | 'audio' | 'pdf') => {
    if (!activeConversation) return;
    const now = formatCurrentTime();
    let msg: ChatMessage;
    if (kind === 'image') {
      msg = {
        id: `msg-${Date.now()}`,
        sender: 'agent',
        senderName: activeUser.name,
        type: 'image',
        text: 'Foto de referência enviada para análise técnica.',
        mediaUrl: KITCHEN_IMG_URL,
        timestamp: now,
        read: true,
      };
    } else if (kind === 'video') {
      msg = {
        id: `msg-${Date.now()}`,
        sender: 'agent',
        senderName: activeUser.name,
        type: 'video',
        text: 'Vídeo explicativo do procedimento.',
        mediaUrl: SERVICE_VIDEO_THUMB_URL,
        duration: '0:38',
        timestamp: now,
        read: true,
      };
    } else if (kind === 'audio') {
      msg = {
        id: `msg-${Date.now()}`,
        sender: 'agent',
        senderName: activeUser.name,
        type: 'audio',
        text: 'Áudio gravado',
        duration: '0:19',
        timestamp: now,
        read: true,
      };
    } else {
      msg = {
        id: `msg-${Date.now()}`,
        sender: 'agent',
        senderName: activeUser.name,
        type: 'pdf',
        text: 'Proposta atualizada em PDF.',
        fileName: `Proposta_${activeCompany.name.split(' ')[0]}_${Date.now().toString().slice(-3)}.pdf`,
        fileSize: '312 KB',
        timestamp: now,
        read: true,
      };
    }
    appendMessage(msg, false);
    setAttachMenuOpen(false);
    showToast('Anexo enviado na conversa.', 'success');
  };

  const handleConfirmTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !activeContact) return;
    const targetSector = activeCompany.sectors.find((s) => s.id === transferSectorId);
    const targetAgent = activeCompany.users.find((u) => u.id === transferAssigneeId);
    const agentLabel = targetAgent ? targetAgent.name : 'Qualquer do setor';

    const sysMsg: ChatMessage = {
      id: `sys-${Date.now()}`,
      sender: 'system',
      type: 'system',
      text: `Conversa transferida por ${activeUser.name} para ${
        targetSector?.name || 'Setor'
      } (${agentLabel})${transferNote.trim() ? ` · Obs.: ${transferNote.trim()}` : ''}`,
      timestamp: formatCurrentTime(),
    };

    updateActiveCompany((comp) => ({
      ...comp,
      conversations: comp.conversations.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              sectorId: transferSectorId,
              assigneeId: transferAssigneeId,
              transfersCount: c.transfersCount + 1,
              messages: [...c.messages, sysMsg],
            }
          : c
      ),
    }));

    addNotification({
      type: 'transferencia',
      title: `Conversa transferida para ${targetSector?.name || 'setor'}`,
      description: `${activeContact.name} → ${agentLabel}${
        transferNote.trim() ? ` (${transferNote.trim()})` : ''
      }`,
      time: 'agora',
      targetSection: 'caixa',
      targetId: activeConversation.id,
    });
    logAudit(
      `Transferiu conversa para ${targetSector?.name || 'setor'} (${agentLabel})`,
      activeContact.name
    );
    setTransferNote('');
    setTransferOpen(false);
    showToast(`Conversa transferida para ${targetSector?.name}.`, 'success');
  };

  const handleToggleFinish = () => {
    if (!activeConversation) return;
    const isFinished = activeConversation.status === 'finalizada';
    const nextStatus = isFinished ? 'aberta' : 'finalizada';
    const sysMsg: ChatMessage = {
      id: `sys-${Date.now()}`,
      sender: 'system',
      type: 'system',
      text: isFinished
        ? `Conversa reaberta por ${activeUser.name}.`
        : `Atendimento finalizado por ${activeUser.name}.`,
      timestamp: formatCurrentTime(),
    };
    updateActiveCompany((comp) => ({
      ...comp,
      conversations: comp.conversations.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              status: nextStatus,
              unanswered: false,
              messages: [...c.messages, sysMsg],
            }
          : c
      ),
    }));
    showToast(
      isFinished ? 'Conversa reaberta.' : 'Atendimento finalizado com sucesso.',
      'success'
    );
  };

  const handleSaveNotes = () => {
    if (!activeContact) return;
    updateActiveCompany((comp) => ({
      ...comp,
      contacts: comp.contacts.map((c) =>
        c.id === activeContact.id ? { ...c, notes: notesDraft } : c
      ),
    }));
    showToast('Anotações internas salvas.', 'success');
  };

  const handleToggleTag = (tagName: string) => {
    if (!activeContact) return;
    const hasTag = activeContact.tags.includes(tagName);
    const updatedTags = hasTag
      ? activeContact.tags.filter((t) => t !== tagName)
      : [...activeContact.tags, tagName];
    updateActiveCompany((comp) => ({
      ...comp,
      contacts: comp.contacts.map((c) =>
        c.id === activeContact.id ? { ...c, tags: updatedTags } : c
      ),
    }));
  };

  const handleCreateFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact || !fuReason.trim()) return;
    const group = computeFollowUpGroup(fuDate, fuTime);
    const body = interpolateTemplate(activeCompany.settings.followupTemplate, {
      nome: activeContact.name.split(' ')[0],
      atendente: activeUser.name.split(' ')[0],
    });
    const newFu = {
      id: `fu-${Date.now()}`,
      contactId: activeContact.id,
      contactName: activeContact.name,
      reason: fuReason.trim(),
      assigneeId: activeUser.id,
      dueDate: fuDate,
      dueTime: fuTime,
      status: 'pendente' as const,
      group,
      autoSend: fuAutoSend,
      customMessage: body,
      autoSendStatus: fuAutoSend ? ('agendado' as const) : undefined,
    };

    updateActiveCompany((comp) => ({
      ...comp,
      followups: [newFu, ...comp.followups],
    }));
    setFuReason('');
    setFollowupModalOpen(false);

    if (fuAutoSend) {
      const res = await scheduleFollowUpOnServer(newFu);
      if (res.ok) {
        showToast(
          `Follow-up automático agendado para ${activeContact.name} às ${fuTime}.`,
          'success'
        );
      } else {
        showToast(
          res.error || 'Follow-up salvo, mas houve erro ao agendar o envio automático.',
          'warning'
        );
      }
    } else {
      showToast(`Follow-up agendado para ${activeContact.name}.`, 'success');
    }
  };

  const activeSector = activeCompany.sectors.find(
    (s) => s.id === activeConversation?.sectorId
  );
  const activeAssignee = activeCompany.users.find(
    (u) => u.id === activeConversation?.assigneeId
  );

  const sectorAgents = activeCompany.users.filter((u) =>
    u.sectorIds.includes(transferSectorId)
  );

  return (
    <div className="h-[calc(100vh-62px)] flex bg-white overflow-hidden">
      {/* COLUMN 1: Conversation List */}
      <section
        className={`${
          mobileView === 'list' ? 'flex' : 'hidden'
        } md:flex flex-col w-full md:w-[310px] lg:w-[330px] shrink-0 border-r border-slate-200 bg-white`}
      >
        <div className="p-3 border-b border-slate-100 space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar conversa, nome ou telefone..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#F4F6F8] border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setNewCallSectorId(activeCompany.sectors[0]?.id || '');
                setCreateCallModalOpen(true);
              }}
              className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
              title="Criar chamada ou iniciar nova conversa"
            >
              <Plus className="w-3.5 h-3.5" />
              CRIAR CHAMADA
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#F4F6F8] rounded-lg">
            {(
              [
                ['todas', 'Todas'],
                ['sem_resposta', 'Sem resposta'],
                ['minhas', 'Minhas'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterTab(key)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filterTab === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Omnichannel Filter */}
          <div className="flex items-center gap-1">
            {(
              [
                ['todos', 'Todos'],
                ['whatsapp', 'WhatsApp'],
                ['instagram', 'Instagram'],
                ['facebook', 'Facebook'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setChannelFilter(key)}
                className={`flex-1 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                  channelFilter === key
                    ? key === 'instagram'
                      ? 'bg-pink-50 border-pink-200 text-[#E1306C]'
                      : key === 'facebook'
                      ? 'bg-blue-50 border-blue-200 text-[#1877F2]'
                      : key === 'whatsapp'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredConversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Nenhuma conversa encontrada neste filtro.
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const contact = activeCompany.contacts.find(
                (c) => c.id === conv.contactId
              );
              if (!contact) return null;
              const isSelected = activeConversation?.id === conv.id;
              const primaryTag = contact.tags[0];
              const tagDef = activeCompany.tags.find((t) => t.name === primaryTag);
              const displayPhone = maskPhoneForRole(
                contact.phone,
                activeUser.role,
                activeCompany.settings.lgpdMaskPhone
              );

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => handleSelectConversation(conv.id)}
                  className={`w-full text-left px-3.5 py-3 flex items-start gap-3 transition-colors ${
                    isSelected
                      ? 'bg-emerald-50/70'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-slate-800 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {getInitials(contact.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {contact.name}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {conv.lastMessageTime}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {displayPhone}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <p className="text-xs text-slate-600 truncate">
                        {conv.lastMessage}
                      </p>
                      {conv.unreadCount > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                      <div className="flex items-center gap-1.5 mt-1.5 text-[11px] flex-wrap">
                        {(() => {
                          const ch: ChannelType =
                            conv.channel || contact.channel || 'whatsapp';
                          const meta = CHANNEL_BADGE_META[ch];
                          return (
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${meta.className}`}
                            >
                              {meta.label}
                            </span>
                          );
                        })()}
                        {primaryTag && (
                          <span
                            className="font-medium"
                            style={{ color: tagDef?.color || '#475569' }}
                          >
                            {primaryTag}
                          </span>
                        )}
                        {conv.status === 'finalizada' && (
                          <span className="text-slate-400">· Finalizada</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* COLUMN 2: Chat Thread (WhatsApp Web Style) */}
        <section
          className={`${
            mobileView === 'chat' ? 'flex' : 'hidden'
          } md:flex flex-col flex-1 min-w-0 bg-[#EFEAE2]`}
        >
          {!activeConversation || !activeContact ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500">
              <p className="text-sm font-medium text-slate-700">
                Selecione uma conversa à esquerda para iniciar o atendimento.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileView('list')}
                    className="md:hidden p-1.5 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100"
                    aria-label="Voltar para conversas"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="w-9 h-9 rounded-full bg-slate-800 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {getInitials(activeContact.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 truncate">
                        {activeContact.name}
                      </h2>
                      {(() => {
                        const ch: ChannelType =
                          activeConversation.channel ||
                          activeContact.channel ||
                          'whatsapp';
                        const meta = CHANNEL_BADGE_META[ch];
                        return (
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        );
                      })()}
                      {activeContact.optedOut && (
                        <span className="text-[11px] font-semibold text-red-700 bg-red-50 px-1.5 py-0.5 rounded">
                          Opt-out LGPD
                        </span>
                      )}
                    </div>
                  <div className="text-xs text-slate-500 flex items-center gap-1.5 truncate tabular-nums">
                    <span>
                      {maskPhoneForRole(
                        activeContact.phone,
                        activeUser.role,
                        activeCompany.settings.lgpdMaskPhone
                      )}
                    </span>
                    <span>·</span>
                    <span
                      className="font-medium"
                      style={{ color: activeSector?.color || '#475569' }}
                    >
                      Setor {activeSector?.name || 'Geral'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setTransferOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    transferOpen
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Transferir conversa</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleFinish}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    activeConversation.status === 'finalizada'
                      ? 'bg-slate-800 text-white hover:bg-slate-700'
                      : 'bg-[#6D28D9] text-white hover:bg-[#5B21B6]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {activeConversation.status === 'finalizada'
                      ? 'Reabrir'
                      : 'Finalizar'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMobileDetails((v) => !v)}
                  className="xl:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                  aria-label="Dados do contato"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Yellow Transfer Banner */}
            {transferOpen && (
              <form
                onSubmit={handleConfirmTransfer}
                className="bg-amber-50 border-b border-amber-200 px-4 py-3 space-y-2.5 shrink-0"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-950">
                    Transferir conversa para outro setor ou atendente
                  </span>
                  <button
                    type="button"
                    onClick={() => setTransferOpen(false)}
                    className="text-amber-800 hover:text-amber-950"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={transferSectorId}
                    onChange={(e) => {
                      setTransferSectorId(e.target.value);
                      setTransferAssigneeId('');
                    }}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none"
                  >
                    {activeCompany.sectors.map((s) => (
                      <option key={s.id} value={s.id}>
                        Setor: {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={transferAssigneeId}
                    onChange={(e) => setTransferAssigneeId(e.target.value)}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none"
                  >
                    <option value="">Qualquer do setor (fila)</option>
                    {sectorAgents.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={transferNote}
                    onChange={(e) => setTransferNote(e.target.value)}
                    placeholder="Observação interna..."
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setTransferOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-medium text-amber-950 hover:bg-amber-100/50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                  >
                    Confirmar transferência
                  </button>
                </div>
              </form>
            )}

            {/* Messages Feed (WhatsApp Beige Canvas) */}
            <div className="flex-1 overflow-y-auto whatsapp-canvas px-4 py-4 space-y-2.5">
              {activeConversation.messages.map((msg) => {
                if (msg.sender === 'system') {
                  return (
                    <div key={msg.id} className="flex justify-center my-2">
                      <div className="bg-amber-50/95 border border-amber-200/80 text-amber-900 text-[11px] px-3 py-1.5 rounded-lg max-w-lg text-center shadow-2xs">
                        {msg.text} · <span className="tabular-nums">{msg.timestamp}</span>
                      </div>
                    </div>
                  );
                }

                const isAgent = msg.sender === 'agent';
                const isPlaying = playingMediaId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`flex ${isAgent ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[70%] rounded-[12px] px-3 py-2 shadow-xs border ${
                        isAgent
                          ? 'bg-[#D9FDD3] border-[#c5f0be] text-slate-900 rounded-tr-xs'
                          : 'bg-white border-slate-200/70 text-slate-900 rounded-tl-xs'
                      }`}
                    >
                      {isAgent && msg.senderName && (
                        <div className="text-[11px] font-semibold text-emerald-800 mb-0.5">
                          {msg.senderName}
                        </div>
                      )}

                      {/* IMAGE MESSAGE */}
                      {msg.type === 'image' && msg.mediaUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(msg.mediaUrl || null)}
                          className="block mb-1.5 rounded-lg overflow-hidden border border-black/10 group relative"
                        >
                          <img
                            src={msg.mediaUrl}
                            alt="Foto enviada no WhatsApp"
                            referrerPolicy="no-referrer"
                            className="w-64 max-w-full h-44 object-cover group-hover:opacity-95 transition-opacity"
                          />
                        </button>
                      )}

                      {/* VIDEO MESSAGE */}
                      {msg.type === 'video' && msg.mediaUrl && (
                        <div className="mb-1.5 rounded-lg overflow-hidden border border-black/10 relative w-64 max-w-full">
                          <img
                            src={msg.mediaUrl}
                            alt="Miniatura do vídeo"
                            referrerPolicy="no-referrer"
                            className={`w-full h-36 object-cover transition-transform duration-300 ${
                              isPlaying ? 'scale-105 brightness-90' : ''
                            }`}
                          />
                          <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                            <button
                              type="button"
                              onClick={() =>
                                setPlayingMediaId(isPlaying ? null : msg.id)
                              }
                              className="w-11 h-11 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black/85 transition-colors"
                              aria-label={isPlaying ? 'Pausar vídeo' : 'Reproduzir vídeo'}
                            >
                              {isPlaying ? (
                                <Pause className="w-5 h-5" />
                              ) : (
                                <Play className="w-5 h-5 ml-0.5" />
                              )}
                            </button>
                          </div>
                          <div className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-medium tabular-nums flex items-center gap-1">
                            <Film className="w-3 h-3" />
                            {isPlaying ? 'Reproduzindo...' : msg.duration || '0:38'}
                          </div>
                        </div>
                      )}

                      {/* AUDIO MESSAGE */}
                      {msg.type === 'audio' && (
                        <div className="flex items-center gap-2.5 py-1 min-w-[210px]">
                          <button
                            type="button"
                            onClick={() =>
                              setPlayingMediaId(isPlaying ? null : msg.id)
                            }
                            className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 hover:bg-emerald-700"
                            aria-label={isPlaying ? 'Pausar áudio' : 'Ouvir áudio'}
                          >
                            {isPlaying ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 ml-0.5" />
                            )}
                          </button>
                          <div className="flex-1">
                            <div className="flex items-end gap-[2px] h-6">
                              {[35, 65, 90, 50, 80, 40, 75, 95, 55, 45, 85, 60, 40, 70, 50, 30].map(
                                (h, idx) => (
                                  <span
                                    key={idx}
                                    className={`w-1 rounded-full transition-colors ${
                                      isPlaying && idx < 9
                                        ? 'bg-emerald-600'
                                        : 'bg-slate-400/70'
                                    }`}
                                    style={{ height: `${h}%` }}
                                  />
                                )
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums mt-0.5">
                              {isPlaying ? '0:12 / ' : ''}
                              {msg.duration || '0:24'} · Mensagem de voz
                            </div>
                          </div>
                        </div>
                      )}

                      {/* PDF DOCUMENT */}
                      {msg.type === 'pdf' && (
                        <div className="mb-1.5 flex items-center gap-2.5 p-2.5 rounded-lg bg-black/5 border border-black/10">
                          <div className="w-9 h-9 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {msg.fileName || 'Documento.pdf'}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              PDF · {msg.fileSize || '248 KB'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              downloadFile(
                                `Documento CRM Laema: ${msg.fileName}\nCliente: ${activeContact.name}\nEmpresa: ${activeCompany.name}`,
                                (msg.fileName || 'documento.pdf').replace('.pdf', '.txt'),
                                'text/plain;charset=utf-8'
                              );
                              showToast(`Download iniciado: ${msg.fileName}`, 'info');
                            }}
                            className="p-1.5 rounded-lg hover:bg-black/10 text-slate-700"
                            title="Baixar arquivo"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      {msg.text && msg.type !== 'audio' && (
                        <p className="text-[13px] leading-relaxed whitespace-pre-wrap">
                          {msg.text}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-500 tabular-nums">
                        <span>{msg.timestamp}</span>
                        {isAgent &&
                          (msg.read ? (
                            <CheckCheck className="w-3.5 h-3.5 text-sky-600" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-slate-400" />
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Quick Replies Bar + Input Composer */}
            <div className="bg-white border-t border-slate-200 px-3 pt-2 pb-3 space-y-2 shrink-0 relative">
              {/* Slash Autocomplete Popover */}
              {slashSuggestions.length > 0 && (
                <div className="absolute bottom-full left-3 right-3 mb-1 bg-white border border-slate-200 rounded-[10px] shadow-lg overflow-hidden z-20">
                  <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                    Respostas rápidas disponíveis
                  </div>
                  {slashSuggestions.map((qr) => (
                    <button
                      key={qr.id}
                      type="button"
                      onClick={() => setMessageInput(qr.content)}
                      className="w-full text-left px-3 py-2 hover:bg-purple-50 transition-colors border-b border-slate-100 last:border-b-0"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#6D28D9]">
                          {qr.shortcut}
                        </span>
                        <span className="text-xs font-medium text-slate-700">
                          {qr.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {qr.content}
                      </p>
                    </button>
                  ))}
                </div>
              )}

              {/* Clickable Quick Reply Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="text-[11px] text-slate-400 shrink-0">Rápidas:</span>
                {activeCompany.quickReplies.map((qr) => (
                  <button
                    key={qr.id}
                    type="button"
                    onClick={() => setMessageInput(qr.content)}
                    className="px-2 py-1 text-[11px] font-medium rounded-md bg-slate-100 hover:bg-purple-50 hover:text-[#6D28D9] text-slate-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    {qr.shortcut}
                  </button>
                ))}
              </div>

              {/* Message Form */}
              <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAttachMenuOpen((v) => !v)}
                    className="p-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
                    aria-label="Anexar arquivo"
                    title="Anexar imagem, vídeo, áudio ou PDF"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  {attachMenuOpen && (
                    <div className="absolute bottom-full left-0 mb-2 w-44 bg-white border border-slate-200 rounded-[10px] shadow-lg py-1 z-30">
                      <button
                        type="button"
                        onClick={() => handleSendAttachment('image')}
                        className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <ImageIcon className="w-4 h-4 text-sky-600" />
                        Enviar imagem
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendAttachment('video')}
                        className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <Film className="w-4 h-4 text-purple-600" />
                        Enviar vídeo
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendAttachment('audio')}
                        className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <Mic className="w-4 h-4 text-emerald-600" />
                        Enviar áudio
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendAttachment('pdf')}
                        className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <FileText className="w-4 h-4 text-red-600" />
                        Documento PDF
                      </button>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder="Digite uma mensagem ou / para respostas rápidas..."
                  className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
                />

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Enviar</span>
                </button>
              </form>
            </div>
          </>
        )}
      </section>

      {/* COLUMN 3: Contact Details Sidebar */}
      {activeContact && activeConversation && (
        <aside
          className={`${
            showMobileDetails
              ? 'fixed inset-y-0 right-0 z-40 w-[320px] shadow-2xl flex'
              : 'hidden xl:flex w-[310px]'
          } flex-col shrink-0 border-l border-slate-200 bg-white overflow-y-auto`}
        >
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-slate-900">
              Dados do contato
            </h3>
            <button
              type="button"
              onClick={() => setShowMobileDetails(false)}
              className="xl:hidden p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-5 text-xs">
            {/* Contact Profile */}
            <div className="space-y-2.5">
              <div>
                <div className="text-[11px] text-slate-400">Nome</div>
                <div className="font-semibold text-slate-900 text-sm">
                  {activeContact.name}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Celular</div>
                <div className="font-medium text-slate-800 tabular-nums">
                  {maskPhoneForRole(
                    activeContact.phone,
                    activeUser.role,
                    activeCompany.settings.lgpdMaskPhone
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Endereço da visita</div>
                <div className="text-slate-700">{activeContact.address}</div>
              </div>
              <div className="grid grid-cols-1 gap-2.5 pt-1 border-t border-slate-100">
                <div>
                  <div className="text-[11px] text-slate-400">
                    {nicheMeta.propertyLabel}
                  </div>
                  <div className="font-medium text-slate-800">
                    {activeContact.propertyType}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">
                    {nicheMeta.fieldLabel}
                  </div>
                  <div className="font-medium text-slate-800">
                    {activeContact.nicheValue}
                  </div>
                </div>
              </div>
            </div>

            {/* Tags */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-slate-500">
                  Etiquetas
                </span>
                <button
                  type="button"
                  onClick={() => setTagPickerOpen((v) => !v)}
                  className="text-[11px] font-medium text-[#6D28D9] hover:underline inline-flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  Gerenciar
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeContact.tags.length === 0 ? (
                  <span className="text-slate-400">Sem etiquetas</span>
                ) : (
                  activeContact.tags.map((tagName) => {
                    const def = activeCompany.tags.find((t) => t.name === tagName);
                    return (
                      <span
                        key={tagName}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border"
                        style={{
                          color: def?.color || '#475569',
                          borderColor: `${def?.color || '#94A3B8'}40`,
                          backgroundColor: `${def?.color || '#94A3B8'}12`,
                        }}
                      >
                        <Tag className="w-2.5 h-2.5" />
                        {tagName}
                      </span>
                    );
                  })
                )}
              </div>

              {tagPickerOpen && (
                <div className="mt-2 p-2 rounded-lg bg-[#F4F6F8] border border-slate-200 space-y-1">
                  {activeCompany.tags.map((t) => {
                    const checked = activeContact.tags.includes(t.name);
                    return (
                      <label
                        key={t.id}
                        className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-0.5"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleTag(t.name)}
                          className="rounded border-slate-300 text-[#6D28D9]"
                        />
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: t.color }}
                        />
                        <span>{t.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sector & Assignee */}
            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] text-slate-400">Setor</div>
                <div
                  className="font-semibold mt-0.5"
                  style={{ color: activeSector?.color || '#334155' }}
                >
                  {activeSector?.name || 'Geral'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Responsável</div>
                <div className="font-medium text-slate-800 mt-0.5 truncate">
                  {activeAssignee?.name || 'Fila do setor'}
                </div>
              </div>
            </div>

            {/* Internal Notes */}
            <div className="pt-3 border-t border-slate-100">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                Anotações internas
              </label>
              <textarea
                rows={3}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Observações visíveis apenas para a equipe..."
                className="w-full rounded-lg border border-slate-200 bg-[#F4F6F8] focus:bg-white p-2.5 text-xs text-slate-800 focus:outline-none focus:border-[#6D28D9]"
              />
              <button
                type="button"
                onClick={handleSaveNotes}
                className="mt-1.5 w-full py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
              >
                Salvar anotações
              </button>
            </div>

            {/* Schedule Follow-up CTA */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setFuDate(getLocalIsoDate());
                  setFuTime(getTimeWithOffset(5));
                  setFuAutoSend(true);
                  setFollowupModalOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-[10px] bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs font-semibold transition-colors"
              >
                <CalendarClock className="w-4 h-4" />
                Agendar follow-up
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Lightbox for Image Messages */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-w-3xl max-h-[88vh]">
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute -top-10 right-0 text-white hover:text-slate-300"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={lightboxImage}
              alt="Visualização ampliada"
              referrerPolicy="no-referrer"
              className="max-h-[85vh] rounded-[12px] object-contain"
            />
          </div>
        </div>
      )}

      {/* Modal: Agendar Follow-up */}
      {followupModalOpen && activeContact && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-[12px] border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Agendar follow-up — {activeContact.name}
              </h3>
              <button
                type="button"
                onClick={() => setFollowupModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateFollowup(e)} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo do retorno
                </label>
                <input
                  type="text"
                  required
                  value={fuReason}
                  onChange={(e) => setFuReason(e.target.value)}
                  placeholder="Ex.: Confirmar aprovação do orçamento enviado"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#6D28D9]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data
                  </label>
                  <input
                    type="date"
                    value={fuDate}
                    onChange={(e) => setFuDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Horário
                  </label>
                  <input
                    type="time"
                    value={fuTime}
                    onChange={(e) => setFuTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
              <label className="flex items-start gap-2.5 p-3 rounded-[10px] bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fuAutoSend}
                  onChange={(e) => setFuAutoSend(e.target.checked)}
                  className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                />
                <div className="text-xs">
                  <div className="font-semibold text-emerald-900">
                    Enviar automaticamente no WhatsApp
                  </div>
                  <p className="text-[11px] text-emerald-800/80 mt-0.5">
                    Usa o modelo de follow-up configurado e dispara no horário escolhido.
                  </p>
                </div>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFollowupModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium"
                >
                  Salvar follow-up
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Criar Chamada / Nova Conversa */}
      {createCallModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-[12px] border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Criar Nova Chamada / Conversa
              </h3>
              <button
                type="button"
                onClick={() => setCreateCallModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCall} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome do cliente / contato
                </label>
                <input
                  type="text"
                  required
                  value={newCallName}
                  onChange={(e) => setNewCallName(e.target.value)}
                  placeholder="Ex.: João Silva"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Telefone / WhatsApp
                </label>
                <input
                  type="text"
                  required
                  value={newCallPhone}
                  onChange={(e) => setNewCallPhone(e.target.value)}
                  placeholder="(34) 99888-7766"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Canal
                  </label>
                  <select
                    value={newCallChannel}
                    onChange={(e) => setNewCallChannel(e.target.value as ChannelType)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="whatsapp">WhatsApp</option>
                    <option value="instagram">Instagram</option>
                    <option value="facebook">Facebook</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Setor responsável
                  </label>
                  <select
                    value={newCallSectorId}
                    onChange={(e) => setNewCallSectorId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {activeCompany.sectors.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateCallModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium"
                >
                  Iniciar Conversa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
