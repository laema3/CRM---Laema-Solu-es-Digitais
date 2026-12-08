import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  ArrowRightLeft,
  BarChart3,
  Bell,
  Bot,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  Cloud,
  CloudOff,
  CreditCard,
  Kanban,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  MessageSquareText,
  Settings,
  Share2,
  Smartphone,
  Users,
  UsersRound,
  Volume2,
  X,
} from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { NICHE_META } from '../data/seedData';
import { SectionId } from '../types/crm';

export interface NavItemDef {
  id: SectionId;
  label: string;
  color: string;
  softBg: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  masterOnly?: boolean;
}

export const NAV_ITEMS: NavItemDef[] = [
  {
    id: 'painel',
    label: 'Painel',
    color: '#6D28D9',
    softBg: '#F3E8FF',
    icon: LayoutDashboard,
  },
  {
    id: 'caixa',
    label: 'Caixa de entrada',
    color: '#059669',
    softBg: '#ECFDF5',
    icon: MessageSquare,
  },
  {
    id: 'chatbot',
    label: 'Atendimento automático',
    color: '#0284C7',
    softBg: '#E0F2FE',
    icon: Bot,
  },
  {
    id: 'followups',
    label: 'Follow-ups',
    color: '#D97706',
    softBg: '#FEF3C7',
    icon: CalendarClock,
  },
  {
    id: 'funil',
    label: 'Funil de vendas',
    color: '#7C3AED',
    softBg: '#EDE9FE',
    icon: Kanban,
  },
  {
    id: 'contatos',
    label: 'Contatos',
    color: '#0D9488',
    softBg: '#CCFBF1',
    icon: Users,
  },
  {
    id: 'cobrancas',
    label: 'Cobranças',
    color: '#DC2626',
    softBg: '#FEE2E2',
    icon: CreditCard,
    masterOnly: true,
  },
  {
    id: 'relatorios',
    label: 'Relatórios',
    color: '#2563EB',
    softBg: '#DBEAFE',
    icon: BarChart3,
    masterOnly: true,
  },
  {
    id: 'setores',
    label: 'Setores e usuários',
    color: '#4F46E5',
    softBg: '#E0E7FF',
    icon: UsersRound,
    masterOnly: true,
  },
  {
    id: 'whatsapp',
    label: 'Conexão WhatsApp',
    color: '#16A34A',
    softBg: '#DCFCE7',
    icon: Smartphone,
    masterOnly: true,
  },
  {
    id: 'redes_sociais',
    label: 'Instagram e Facebook',
    color: '#E1306C',
    softBg: '#FCE7F3',
    icon: Share2,
    masterOnly: true,
  },
  {
    id: 'configuracoes',
    label: 'Configurações',
    color: '#475569',
    softBg: '#F1F5F9',
    icon: Settings,
    masterOnly: true,
  },
];

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeCompany,
    activeUser,
    activeSection,
    setActiveSection,
    setActiveUserId,
    notifications,
    addNotification,
    markNotificationRead,
    markAllNotificationsRead,
    setSelectedConversationId,
    toast,
    firebaseUser,
    cloudSyncStatus,
    signInWithGoogle,
    signOutGoogle,
    syncActiveCompanyToCloud,
    metaStatus,
    logout,
  } = useCrm();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentNav = useMemo(
    () => NAV_ITEMS.find((item) => item.id === activeSection) || NAV_ITEMS[0],
    [activeSection]
  );

  // Compute pending counters
  const visibleConversations = useMemo(() => {
    if (activeUser.role === 'master') return activeCompany.conversations;
    return activeCompany.conversations.filter((c) =>
      activeUser.sectorIds.includes(c.sectorId)
    );
  }, [activeCompany.conversations, activeUser]);

  const unreadInboxCount = useMemo(
    () => visibleConversations.filter((c) => c.status !== 'finalizada' && c.unanswered).length,
    [visibleConversations]
  );

  const pendingFollowupsCount = useMemo(
    () =>
      activeCompany.followups.filter(
        (f) => f.status === 'pendente' && (f.group === 'atrasados' || f.group === 'hoje')
      ).length,
    [activeCompany.followups]
  );

  const overdueInvoicesCount = useMemo(
    () => activeCompany.invoices.filter((i) => i.status === 'vencido').length,
    [activeCompany.invoices]
  );

  const unreadNotifsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const getBadgeCount = (id: SectionId): number => {
    if (id === 'caixa') return unreadInboxCount;
    if (id === 'followups') return pendingFollowupsCount;
    if (id === 'cobrancas') return overdueInvoicesCount;
    return 0;
  };

  const handleSelectSection = (id: SectionId) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  const handleNotificationClick = (n: (typeof notifications)[0]) => {
    markNotificationRead(n.id);
    if (n.targetId && n.targetSection === 'caixa') {
      setSelectedConversationId(n.targetId);
    }
    setActiveSection(n.targetSection);
    setNotifOpen(false);
  };

  const handleSimulateNotification = () => {
    addNotification({
      type: 'mensagem',
      title: 'Nova mensagem no WhatsApp',
      description: 'Cliente Patrícia Almeida perguntou sobre disponibilidade amanhã às 09h.',
      time: 'agora',
      targetSection: 'caixa',
      targetId: activeCompany.conversations[0]?.id,
    });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white">
      {/* Brand Header */}
      <div className="px-4 pt-4 pb-3 border-b border-slate-100">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-[#6D28D9] text-white font-display font-bold text-lg flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
              {activeCompany.logoUrl ? (
                <img src={activeCompany.logoUrl} alt={activeCompany.name} className="w-full h-full object-cover" />
              ) : (
                <span>{activeCompany.name ? activeCompany.name.charAt(0).toUpperCase() : 'L'}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-[15px] text-slate-900 leading-tight truncate">
                {activeCompany.name}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Produtos e Serviços Digitais
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Fechar menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Company Info */}
        <div className="mt-3 px-2.5 py-2 rounded-lg bg-[#F4F6F8] border border-slate-200/70">
          <div className="text-[11px] font-medium text-slate-500 leading-none mb-1">
            Empresa conectada
          </div>
          <div className="text-[13px] font-semibold text-slate-900 truncate">
            {activeCompany.name}
          </div>
          <div className="text-[11px] text-slate-500 truncate mt-0.5">
            {NICHE_META[activeCompany.niche].label}
          </div>
        </div>

        {/* Active User Selector */}
        <div className="relative mt-2.5">
          <button
            type="button"
            onClick={() => setUserMenuOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200 hover:border-slate-300 bg-white transition-colors text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-7 h-7 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                style={{ backgroundColor: activeUser.avatarBg }}
              >
                {activeUser.initials}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800 truncate">
                  {activeUser.name}
                </div>
                <div className="text-[11px] text-slate-500 leading-tight">
                  {activeUser.role === 'master' ? 'Master' : 'Usuário'}
                </div>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                userMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {userMenuOpen && (
            <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-[10px] shadow-lg z-30 py-1">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="text-[11px] font-medium text-slate-400">Logado como</div>
                <div className="text-xs font-bold text-slate-800 truncate">{activeUser.email}</div>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-rose-600 hover:bg-rose-50 font-medium transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sair do sistema</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const badge = getBadgeCount(item.id);
          const locked = item.masterOnly && activeUser.role === 'usuario';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectSection(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] transition-colors ${
                isActive
                  ? 'font-semibold text-slate-900'
                  : locked
                  ? 'text-slate-400 hover:bg-slate-50 cursor-not-allowed'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
              }`}
              style={
                isActive
                  ? { backgroundColor: item.softBg, color: item.color }
                  : undefined
              }
            >
              <Icon
                className="w-[18px] h-[18px] shrink-0"
                style={{ color: locked ? '#94A3B8' : item.color }}
              />
              <span className="truncate flex-1 text-left">{item.label}</span>
              {locked ? (
                <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              ) : badge > 0 ? (
                <span
                  className="tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded-md text-white shrink-0 leading-none"
                  style={{ backgroundColor: item.color }}
                >
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Omnichannel Connection Footer Indicator */}
      <div className="p-3 border-t border-slate-100 space-y-1.5">
        <button
          type="button"
          onClick={() =>
            activeUser.role === 'master'
              ? handleSelectSection('whatsapp')
              : handleSelectSection('caixa')
          }
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[10px] bg-[#F4F6F8] hover:bg-slate-200/70 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                activeCompany.whatsapp.status === 'conectado'
                  ? 'bg-emerald-500'
                  : 'bg-red-500'
              }`}
            />
            <div className="min-w-0 text-left">
              <div className="text-xs font-semibold text-slate-800 truncate">
                {activeCompany.whatsapp.status === 'conectado'
                  ? 'WhatsApp conectado'
                  : 'WhatsApp desconectado'}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums truncate">
                {activeCompany.whatsapp.number}
              </div>
            </div>
          </div>
        </button>

        {activeUser.role === 'master' && (
          <button
            type="button"
            onClick={() => handleSelectSection('redes_sociais')}
            className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-[8px] hover:bg-slate-100 transition-colors text-[11px] text-slate-600"
          >
            <span className="truncate font-medium">Instagram & Facebook</span>
            <span className="flex items-center gap-1.5 shrink-0">
              <span
                title={
                  metaStatus?.instagram.connected
                    ? 'Instagram conectado'
                    : 'Instagram desconectado'
                }
                className={`w-2 h-2 rounded-full ${
                  metaStatus?.instagram.connected
                    ? 'bg-[#E1306C]'
                    : 'bg-slate-300'
                }`}
              />
              <span
                title={
                  metaStatus?.facebook.connected
                    ? 'Facebook conectado'
                    : 'Facebook desconectado'
                }
                className={`w-2 h-2 rounded-full ${
                  metaStatus?.facebook.connected
                    ? 'bg-[#1877F2]'
                    : 'bg-slate-300'
                }`}
              />
            </span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6F8] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[272px] max-w-[85vw] h-full shadow-2xl z-10">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Top Colored Section Strip */}
        <div
          className="h-1.5 w-full transition-colors duration-200 shrink-0"
          style={{ backgroundColor: currentNav.color }}
        />

        {/* Top Bar */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: currentNav.softBg }}
            >
              <currentNav.icon
                className="w-[18px] h-[18px]"
                style={{ color: currentNav.color }}
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-[15px] sm:text-base text-slate-900 truncate leading-tight">
                {currentNav.label}
              </h1>
              <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                {activeCompany.name} · {activeUser.name} (
                {activeUser.role === 'master' ? 'Master' : 'Usuário'})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Firebase Cloud Sync Control */}
            {firebaseUser ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={syncActiveCompanyToCloud}
                  disabled={cloudSyncStatus === 'syncing'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  title={`Sincronizar dados com Firebase (${firebaseUser.email})`}
                >
                  <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="hidden md:inline">
                    {cloudSyncStatus === 'syncing' ? 'Sincronizando...' : 'Salvar na nuvem'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={signOutGoogle}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                  title="Sair da conta Google"
                  aria-label="Sair da conta Google"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                title="Conectar conta Google para salvar seus dados no Firebase Firestore"
              >
                <CloudOff className="w-3.5 h-3.5 text-slate-400" />
                <span className="hidden md:inline">Sincronizar nuvem</span>
              </button>
            )}

            {/* Notification Bell + Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                aria-label="Notificações"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadNotifsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifsCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[340px] max-w-[92vw] bg-white border border-slate-200 rounded-[12px] shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Notificações
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {unreadNotifsCount} não lidas
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSimulateNotification}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6D28D9] hover:underline"
                        title="Simular som e aviso de nova mensagem"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Testar
                      </button>
                      {unreadNotifsCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Lidas
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Nenhuma notificação recente.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3 ${
                            !n.read ? 'bg-purple-50/40' : 'bg-white'
                          }`}
                        >
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                              n.type === 'mensagem'
                                ? 'bg-emerald-50 text-emerald-600'
                                : n.type === 'transferencia'
                                ? 'bg-amber-50 text-amber-600'
                                : 'bg-red-50 text-red-600'
                            }`}
                          >
                            {n.type === 'mensagem' ? (
                              <MessageSquareText className="w-4 h-4" />
                            ) : n.type === 'transferencia' ? (
                              <ArrowRightLeft className="w-4 h-4" />
                            ) : (
                              <CalendarClock className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 truncate">
                                {n.title}
                              </span>
                              <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                                {n.time}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                              {n.description}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active Screen Viewport */}
        <main className="flex-1 min-w-0">{children}</main>
      </div>

      {/* Global Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-[12px] shadow-lg border text-sm font-medium flex items-center gap-2.5 ${
            toast.tone === 'success'
              ? 'bg-slate-900 text-white border-slate-800'
              : toast.tone === 'warning'
              ? 'bg-amber-50 text-amber-900 border-amber-300'
              : 'bg-white text-slate-800 border-slate-200'
          }`}
        >
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
};
