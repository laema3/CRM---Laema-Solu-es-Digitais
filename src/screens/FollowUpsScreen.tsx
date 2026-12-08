import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  Save,
  Search,
  Send,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { FollowUpItem } from '../types/crm';
import {
  computeFollowUpGroup,
  getLocalIsoDate,
  getTimeWithOffset,
  interpolateTemplate,
} from '../utils/crmHelpers';

export const FollowUpsScreen: React.FC = () => {
  const {
    activeCompany,
    activeUser,
    updateActiveCompany,
    openConversationForContact,
    scheduleFollowUpOnServer,
    cancelFollowUpOnServer,
    sendFollowUpNow,
    showToast,
  } = useCrm();

  const [showCompleted, setShowCompleted] = useState(false);
  const [templateDraft, setTemplateDraft] = useState(
    activeCompany.settings.followupTemplate
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [contactId, setContactId] = useState(activeCompany.contacts[0]?.id || '');
  const [reason, setReason] = useState('');
  const [dueDate, setDueDate] = useState(() => getLocalIsoDate());
  const [dueTime, setDueTime] = useState(() => getTimeWithOffset(5));
  const [assigneeId, setAssigneeId] = useState(activeUser.id);
  const [autoSend, setAutoSend] = useState(true);
  const [customMessage, setCustomMessage] = useState('');
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [togglingAutoId, setTogglingAutoId] = useState<string | null>(null);

  const isWhatsAppConnected = activeCompany.whatsapp.status === 'conectado';

  const visibleItems = activeCompany.followups.filter((f) =>
    showCompleted ? true : f.status === 'pendente'
  );

  const filteredModalContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return activeCompany.contacts.slice(0, 120);
    return activeCompany.contacts
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [activeCompany.contacts, contactSearch]);

  const buildDefaultMessage = (targetContactId: string, targetAssigneeId: string) => {
    const ct = activeCompany.contacts.find((c) => c.id === targetContactId);
    const asg = activeCompany.users.find((u) => u.id === targetAssigneeId);
    return interpolateTemplate(templateDraft, {
      nome: (ct?.name || 'Cliente').split(' ')[0],
      atendente: (asg?.name || activeUser.name).split(' ')[0],
    });
  };

  const openNewModal = () => {
    const defaultContactId = activeCompany.contacts[0]?.id || '';
    setContactSearch('');
    setContactId(defaultContactId);
    setReason('');
    setDueDate(getLocalIsoDate());
    setDueTime(getTimeWithOffset(5));
    setAssigneeId(activeUser.id);
    setAutoSend(true);
    setCustomMessage(buildDefaultMessage(defaultContactId, activeUser.id));
    setModalOpen(true);
  };

  const groups: {
    key: FollowUpItem['group'];
    title: string;
    subtitle: string;
    accentClass: string;
    badgeClass: string;
  }[] = [
    {
      key: 'atrasados',
      title: 'Atrasados',
      subtitle: 'Requerem contato prioritário',
      accentClass: 'text-red-700',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
    },
    {
      key: 'hoje',
      title: 'Hoje',
      subtitle: 'Previstos para hoje',
      accentClass: 'text-amber-700',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
      key: 'proximos',
      title: 'Próximos',
      subtitle: 'Agendados para os próximos dias',
      accentClass: 'text-slate-700',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    },
  ];

  const handleToggleRule = (ruleId: string) => {
    updateActiveCompany((comp) => ({
      ...comp,
      followupRules: comp.followupRules.map((r) =>
        r.id === ruleId ? { ...r, active: !r.active } : r
      ),
    }));
    showToast('Regra automática atualizada.', 'info');
  };

  const handleApplyActiveRules = async () => {
    const activeRules = activeCompany.followupRules.filter((r) => r.active);
    if (activeRules.length === 0) {
      showToast('Ative pelo menos uma regra automática primeiro.', 'warning');
      return;
    }

    const candidates = activeCompany.conversations.filter((conv) => {
      if (conv.status === 'finalizada') return false;
      const contact = activeCompany.contacts.find((c) => c.id === conv.contactId);
      if (!contact || contact.optedOut) return false;
      const alreadyPending = activeCompany.followups.some(
        (f) => f.contactId === contact.id && f.status === 'pendente'
      );
      return !alreadyPending && conv.unanswered;
    });

    if (candidates.length === 0) {
      showToast(
        'Todas as conversas abertas sem resposta já possuem follow-up pendente.',
        'info'
      );
      return;
    }

    const primaryRule = activeRules[0];
    const nowDate = getLocalIsoDate();
    const sendTime = getTimeWithOffset(1);
    const createdItems: FollowUpItem[] = [];

    for (const conv of candidates.slice(0, 10)) {
      const contact = activeCompany.contacts.find((c) => c.id === conv.contactId);
      if (!contact) continue;
      const assignee = activeCompany.users.find((u) => u.id === conv.assigneeId);
      const body = interpolateTemplate(templateDraft, {
        nome: contact.name.split(' ')[0],
        atendente: (assignee?.name || activeUser.name).split(' ')[0],
      });
      const newFu: FollowUpItem = {
        id: `fu-rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        contactId: contact.id,
        contactName: contact.name,
        reason: `Regra automática: ${primaryRule.title}`,
        assigneeId: conv.assigneeId || activeUser.id,
        dueDate: nowDate,
        dueTime: sendTime,
        status: 'pendente',
        group: 'hoje',
        autoSend: true,
        customMessage: body,
        autoSendStatus: 'agendado',
      };
      createdItems.push(newFu);
    }

    updateActiveCompany((comp) => ({
      ...comp,
      followups: [...createdItems, ...comp.followups],
    }));

    let scheduledCount = 0;
    for (const item of createdItems) {
      const res = await scheduleFollowUpOnServer(item);
      if (res.ok) scheduledCount += 1;
    }

    showToast(
      `${createdItems.length} follow-up(s) criado(s) e ${scheduledCount} agendado(s) para envio automático às ${sendTime}.`,
      'success'
    );
  };

  const handleToggleAutoSend = async (item: FollowUpItem) => {
    if (item.status === 'concluido') return;
    setTogglingAutoId(item.id);
    const nextAuto = !item.autoSend;

    if (nextAuto) {
      const updatedItem: FollowUpItem = {
        ...item,
        autoSend: true,
        autoSendStatus: 'agendado',
        autoSendError: undefined,
      };
      const res = await scheduleFollowUpOnServer(updatedItem);
      setTogglingAutoId(null);
      if (!res.ok) {
        showToast(res.error || 'Não foi possível ativar o envio automático.', 'warning');
        return;
      }
      updateActiveCompany((comp) => ({
        ...comp,
        followups: comp.followups.map((f) =>
          f.id === item.id ? updatedItem : f
        ),
      }));
      showToast(
        `Envio automático ativado para ${item.contactName} (${item.dueDate
          .split('-')
          .reverse()
          .join('/')} às ${item.dueTime}).`,
        'success'
      );
    } else {
      await cancelFollowUpOnServer(item.id);
      setTogglingAutoId(null);
      updateActiveCompany((comp) => ({
        ...comp,
        followups: comp.followups.map((f) =>
          f.id === item.id
            ? {
                ...f,
                autoSend: false,
                autoSendStatus: undefined,
                autoSendError: undefined,
              }
            : f
        ),
      }));
      showToast('Envio automático desativado para este follow-up.', 'info');
    }
  };

  const handleComplete = async (item: FollowUpItem) => {
    const nextStatus = item.status === 'pendente' ? 'concluido' : 'pendente';
    if (nextStatus === 'concluido') {
      await cancelFollowUpOnServer(item.id);
    }
    updateActiveCompany((comp) => ({
      ...comp,
      followups: comp.followups.map((f) =>
        f.id === item.id ? { ...f, status: nextStatus } : f
      ),
    }));
    showToast('Status do follow-up atualizado.', 'success');
  };

  const handleSendNow = async (item: FollowUpItem) => {
    setSendingId(item.id);
    const res = await sendFollowUpNow(item);
    setSendingId(null);
    if (res.ok) {
      showToast(`Follow-up enviado para ${item.contactName} via WhatsApp!`, 'success');
    } else {
      showToast(res.error || 'Não foi possível enviar agora.', 'warning');
    }
  };

  const handleOpenInInbox = (item: FollowUpItem) => {
    const assignee = activeCompany.users.find((u) => u.id === item.assigneeId);
    const body =
      item.customMessage?.trim() ||
      interpolateTemplate(templateDraft, {
        nome: item.contactName.split(' ')[0],
        atendente: (assignee?.name || activeUser.name).split(' ')[0],
      });
    openConversationForContact(item.contactId, body);
  };

  const handleSaveTemplate = () => {
    updateActiveCompany((comp) => ({
      ...comp,
      settings: {
        ...comp.settings,
        followupTemplate: templateDraft,
      },
    }));
    showToast('Modelo de mensagem de follow-up salvo.', 'success');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const contact = activeCompany.contacts.find((c) => c.id === contactId);
    if (!contact || !reason.trim()) return;

    const group = computeFollowUpGroup(dueDate, dueTime);
    const finalMessage =
      customMessage.trim() || buildDefaultMessage(contact.id, assigneeId);

    const newItem: FollowUpItem = {
      id: `fu-${Date.now()}`,
      contactId: contact.id,
      contactName: contact.name,
      reason: reason.trim(),
      assigneeId,
      dueDate,
      dueTime,
      status: 'pendente',
      group,
      autoSend,
      customMessage: finalMessage,
      autoSendStatus: autoSend ? 'agendado' : undefined,
    };

    updateActiveCompany((comp) => ({
      ...comp,
      followups: [newItem, ...comp.followups],
    }));

    setReason('');
    setModalOpen(false);

    if (autoSend) {
      const res = await scheduleFollowUpOnServer(newItem);
      if (res.ok) {
        showToast(
          `Follow-up automático agendado para ${contact.name} em ${dueDate
            .split('-')
            .reverse()
            .join('/')} às ${dueTime}.`,
          'success'
        );
      } else {
        updateActiveCompany((comp) => ({
          ...comp,
          followups: comp.followups.map((f) =>
            f.id === newItem.id
              ? { ...f, autoSendStatus: 'erro', autoSendError: res.error }
              : f
          ),
        }));
        showToast(
          res.error || 'Follow-up salvo, mas houve erro ao agendar o envio automático.',
          'warning'
        );
      }
    } else {
      showToast('Follow-up manual agendado com sucesso.', 'success');
    }
  };

  const insertVar = (v: string) => {
    setTemplateDraft((prev) => `${prev}${prev.endsWith(' ') ? '' : ' '}${v}`);
  };

  const autoScheduledCount = activeCompany.followups.filter(
    (f) => f.status === 'pendente' && f.autoSend && f.autoSendStatus !== 'erro'
  ).length;

  return (
    <div className="p-4 lg:p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Follow-ups e retornos programados
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {autoScheduledCount > 0
              ? `${autoScheduledCount} envio(s) automático(s) programado(s) no servidor`
              : 'Agende mensagens com envio automático no WhatsApp na data e horário definidos.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            className="px-3.5 py-2 rounded-[10px] border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
          >
            {showCompleted ? 'Ocultar concluídos' : 'Mostrar concluídos'}
          </button>
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Novo follow-up
          </button>
        </div>
      </div>

      {!isWhatsAppConnected && (
        <div className="bg-amber-50 border border-amber-200 rounded-[12px] px-4 py-3 flex items-center gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Conecte o WhatsApp na aba <strong>Conexão WhatsApp</strong> para que os follow-ups automáticos sejam disparados no horário programado.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Grouped Follow-ups */}
        <div className="xl:col-span-8 space-y-5">
          {groups.map((grp) => {
            const items = visibleItems.filter(
              (f) => computeFollowUpGroup(f.dueDate, f.dueTime) === grp.key
            );
            return (
              <div
                key={grp.key}
                className="bg-white border border-slate-200/80 rounded-[12px] overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    {grp.key === 'atrasados' ? (
                      <AlertCircle className="w-4 h-4 text-red-600" />
                    ) : (
                      <CalendarClock className="w-4 h-4 text-amber-600" />
                    )}
                    <h3 className={`font-display font-bold text-sm ${grp.accentClass}`}>
                      {grp.title}
                    </h3>
                    <span className="text-xs text-slate-400 hidden sm:inline">
                      · {grp.subtitle}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-md border tabular-nums ${grp.badgeClass}`}
                  >
                    {items.length}
                  </span>
                </div>

                {items.length === 0 ? (
                  <div className="px-5 py-6 text-xs text-slate-500">
                    Nenhum item em {grp.title.toLowerCase()}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {items.map((item) => {
                      const assignee = activeCompany.users.find(
                        (u) => u.id === item.assigneeId
                      );
                      const isDone = item.status === 'concluido';
                      const isSending = sendingId === item.id;
                      const isToggling = togglingAutoId === item.id;

                      return (
                        <div
                          key={item.id}
                          className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isDone ? 'opacity-65 bg-slate-50/60' : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`text-sm font-semibold text-slate-900 ${
                                  isDone ? 'line-through' : ''
                                }`}
                              >
                                {item.contactName}
                              </span>
                              {grp.key === 'atrasados' && !isDone && (
                                <span className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                                  Atrasado
                                </span>
                              )}
                              {!isDone && item.autoSend && item.autoSendStatus !== 'erro' && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                  <Zap className="w-3 h-3" />
                                  Envio automático ativo
                                </span>
                              )}
                              {item.autoSendStatus === 'enviado' && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Enviado{item.autoSentAt ? ` às ${item.autoSentAt}` : ''}
                                </span>
                              )}
                              {!isDone && item.autoSendStatus === 'erro' && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                                  <AlertCircle className="w-3 h-3" />
                                  Erro no envio automático
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {item.reason}
                            </p>
                            {!isDone && item.autoSendError && (
                              <p className="text-[11px] text-red-600 mt-1">
                                {item.autoSendError}
                              </p>
                            )}
                            <div className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-500 tabular-nums flex-wrap">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {item.dueDate.split('-').reverse().join('/')} às{' '}
                                {item.dueTime}
                              </span>
                              <span>·</span>
                              <span>Responsável: {assignee?.name || 'Equipe'}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 flex-wrap">
                            {!isDone && (
                              <button
                                type="button"
                                disabled={isToggling}
                                onClick={() => void handleToggleAutoSend(item)}
                                title={
                                  item.autoSend
                                    ? 'Desativar envio automático'
                                    : 'Ativar envio automático no horário agendado'
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
                                  item.autoSend
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <Zap className="w-3.5 h-3.5" />
                                {isToggling
                                  ? '...'
                                  : item.autoSend
                                  ? 'Auto: ON'
                                  : 'Auto: OFF'}
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isSending}
                              onClick={() => void handleSendNow(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap"
                            >
                              {isSending ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              {isSending ? 'Enviando...' : 'Enviar agora'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenInInbox(item)}
                              title="Abrir conversa na Caixa de entrada"
                              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleComplete(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-medium whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              {isDone ? 'Reabrir' : 'Concluir'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: Automatic Rules + Message Template */}
        <div className="xl:col-span-4 space-y-5">
          {/* Automatic Rules */}
          <div className="bg-white border border-slate-200/80 rounded-[12px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <h3 className="font-display font-bold text-sm text-slate-900">
                  Regras automáticas
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void handleApplyActiveRules()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9] hover:underline"
              >
                <Play className="w-3 h-3" />
                Executar agora
              </button>
            </div>

            <div className="space-y-3">
              {activeCompany.followupRules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3.5 rounded-[10px] bg-[#F4F6F8] border border-slate-200/70 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">
                      {rule.title}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                      {rule.description}
                    </p>
                    <div className="text-[11px] text-slate-500 mt-1.5">
                      Modelo:{' '}
                      <span className="font-medium text-slate-700">
                        {rule.templateName}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.active}
                    onClick={() => handleToggleRule(rule.id)}
                    className={`w-10 h-6 rounded-full transition-colors relative shrink-0 ${
                      rule.active ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                        rule.active ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Message Template with {nome} and {atendente} */}
          <div className="bg-white border border-slate-200/80 rounded-[12px] p-5 space-y-3">
            <h3 className="font-display font-bold text-sm text-slate-900">
              Modelo de mensagem de follow-up
            </h3>
            <p className="text-xs text-slate-500">
              Usado automaticamente nos disparos agendados e ao clicar em &ldquo;Enviar agora&rdquo;. Insira variáveis:
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => insertVar('{nome}')}
                className="px-2 py-1 rounded-md bg-purple-50 text-[#6D28D9] text-xs font-semibold hover:bg-purple-100"
              >
                + {'{nome}'}
              </button>
              <button
                type="button"
                onClick={() => insertVar('{atendente}')}
                className="px-2 py-1 rounded-md bg-purple-50 text-[#6D28D9] text-xs font-semibold hover:bg-purple-100"
              >
                + {'{atendente}'}
              </button>
            </div>
            <textarea
              rows={4}
              value={templateDraft}
              onChange={(e) => setTemplateDraft(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#6D28D9]"
            />
            <div className="p-3 rounded-lg bg-[#EFEAE2] border border-slate-200 text-xs text-slate-800">
              <div className="text-[10px] font-semibold text-slate-500 mb-1">
                Prévia preenchida
              </div>
              {interpolateTemplate(templateDraft, {
                nome: 'Marina',
                atendente: activeUser.name.split(' ')[0],
              })}
            </div>
            <button
              type="button"
              onClick={handleSaveTemplate}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs font-semibold"
            >
              <Save className="w-3.5 h-3.5" />
              Salvar modelo
            </button>
          </div>
        </div>
      </div>

      {/* Modal: Novo Follow-up */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-[12px] border border-slate-200 shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Agendar novo follow-up
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreate(e)} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contato
                </label>
                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                    placeholder="Filtrar contato por nome ou número..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-[#6D28D9]"
                  />
                </div>
                <select
                  value={contactId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setContactId(nextId);
                    setCustomMessage(buildDefaultMessage(nextId, assigneeId));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {filteredModalContacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.phone}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo / Ação
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex.: Retomar orçamento enviado há 3 dias"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Horário
                  </label>
                  <input
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Responsável
                </label>
                <select
                  value={assigneeId}
                  onChange={(e) => {
                    const nextAsg = e.target.value;
                    setAssigneeId(nextAsg);
                    setCustomMessage(buildDefaultMessage(contactId, nextAsg));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {activeCompany.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mensagem a ser enviada no WhatsApp
                </label>
                <textarea
                  rows={3}
                  value={customMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#6D28D9]"
                />
              </div>
              <label className="flex items-start gap-2.5 p-3 rounded-[10px] bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSend}
                  onChange={(e) => setAutoSend(e.target.checked)}
                  className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                />
                <div className="text-xs">
                  <div className="font-semibold text-emerald-900">
                    Enviar automaticamente no WhatsApp na data e horário agendados
                  </div>
                  <p className="text-[11px] text-emerald-800/80 mt-0.5">
                    O servidor dispara a mensagem automaticamente no horário definido, mesmo que você saia desta tela.
                  </p>
                </div>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium"
                >
                  {autoSend ? 'Agendar envio automático' : 'Agendar lembrete'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
