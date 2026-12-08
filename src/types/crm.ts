export type SectionId =
  | 'painel'
  | 'caixa'
  | 'chatbot'
  | 'followups'
  | 'funil'
  | 'contatos'
  | 'cobrancas'
  | 'relatorios'
  | 'setores'
  | 'whatsapp'
  | 'redes_sociais'
  | 'configuracoes';

export type ChannelType = 'whatsapp' | 'instagram' | 'facebook';

export type UserRole = 'master' | 'usuario';

export type CompanyNiche =
  | 'controle_de_pragas'
  | 'madeireira'
  | 'supermercado'
  | 'outro';

export interface TeamUser {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  sectorIds: string[];
  status: 'online' | 'ausente';
  initials: string;
  avatarBg: string;
}

export interface Sector {
  id: string;
  name: string;
  color: string;
  description: string;
  hours: string;
}

export interface TagItem {
  id: string;
  name: string;
  color: string;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  address: string;
  nicheValue: string; // e.g., Praga relatada / Tipo de madeira / Categoria de pedido
  propertyType: string; // e.g., Residencial / Comercial / Galpão / Condomínio
  tags: string[];
  assigneeId: string;
  notes: string;
  optedOut?: boolean;
  whatsappJid?: string;
  channel?: ChannelType;
  channelHandle?: string;
  externalRecipientId?: string;
  source?: 'manual' | 'whatsapp' | 'instagram' | 'facebook';
  createdAt: string;
}

export type MessageType = 'text' | 'image' | 'video' | 'audio' | 'pdf' | 'system';

export interface ChatMessage {
  id: string;
  sender: 'client' | 'agent' | 'system';
  senderName?: string;
  type: MessageType;
  text: string;
  timestamp: string;
  mediaUrl?: string;
  duration?: string;
  fileName?: string;
  fileSize?: string;
  read?: boolean;
}

export interface Conversation {
  id: string;
  contactId: string;
  channel?: ChannelType;
  sectorId: string;
  assigneeId: string; // empty string = fila / qualquer do setor
  status: 'aberta' | 'aguardando' | 'finalizada';
  unreadCount: number;
  unanswered: boolean;
  lastMessage: string;
  lastMessageTime: string;
  startedAt: string;
  durationMinutes: number;
  firstResponseMinutes: number;
  transfersCount: number;
  messages: ChatMessage[];
}

export interface ChatbotOption {
  id: string;
  number: number;
  label: string;
  replyText: string;
  action: 'enviar_setor' | 'resposta_automatica' | 'fila';
  targetSectorId?: string;
}

export interface ChatbotConfig {
  trigger: 'fora_horario' | 'sem_atendente' | 'sempre';
  welcomeMessage: string;
  options: ChatbotOption[];
  noResponseMinutes: number;
  noResponseAction: 'reenviar_e_followup' | 'encerrar' | 'deixar_fila';
}

export interface FollowUpItem {
  id: string;
  contactId: string;
  contactName: string;
  reason: string;
  assigneeId: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm
  status: 'pendente' | 'concluido';
  group: 'atrasados' | 'hoje' | 'proximos';
  autoSend?: boolean;
  customMessage?: string;
  autoSendStatus?: 'agendado' | 'enviado' | 'erro';
  autoSentAt?: string;
  autoSendError?: string;
}

export interface FollowUpRule {
  id: string;
  title: string;
  description: string;
  triggerDays: number;
  templateName: string;
  active: boolean;
}

export interface FunnelColumn {
  id: string;
  title: string;
  color: string;
}

export interface FunnelDeal {
  id: string;
  contactId: string;
  contactName: string;
  serviceTitle: string;
  value: number;
  stageId: string;
  daysInStage: number;
}

export interface InvoiceItem {
  id: string;
  contactId: string;
  clientName: string;
  amount: number;
  dueDate: string; // DD/MM/YYYY
  status: 'a_vencer' | 'vencido' | 'pago';
  boletoLink: string;
  lastReminderSentAt?: string;
}

export interface QuickReply {
  id: string;
  shortcut: string; // e.g. /orcamento
  title: string;
  content: string;
}

export interface MessageTemplate {
  id: string;
  key: 'boas_vindas' | 'orcamento_enviado' | 'confirmacao_visita' | 'lembrete_boleto' | 'retomar_contato';
  name: string;
  content: string;
}

export interface NotificationItem {
  id: string;
  type: 'mensagem' | 'transferencia' | 'followup';
  title: string;
  description: string;
  time: string;
  read: boolean;
  targetSection: SectionId;
  targetId?: string;
}

export interface AuditLogItem {
  id: string;
  actorName: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface PendingInvite {
  id: string;
  email: string;
  role: UserRole;
  sectorName: string;
  sentAt: string;
}

export interface WhatsAppConnectionInfo {
  status: 'conectado' | 'desconectado';
  number: string;
  lastSync: string;
  messagesToday: number;
  device: string;
}

export interface CompanySettingsData {
  followupStaleDays: number;
  followupAutoHours: string;
  notifySound: boolean;
  notifyBrowser: boolean;
  notifyTransfer: boolean;
  notifyDailyEmail: boolean;
  lgpdStopOnSair: boolean;
  lgpdMaskPhone: boolean;
  lgpdRetentionMonths: 12 | 24 | 60;
  boletoTemplateBefore: string;
  boletoTemplateOverdue: string;
  followupTemplate: string;
  throttledIntervalSec: number;
}

export interface BusinessDaySchedule {
  dayIndex: number; // 0 = Domingo ... 6 = Sábado
  label: string;
  enabled: boolean;
  openTime: string;
  closeTime: string;
  hasBreak: boolean;
  breakStart: string;
  breakEnd: string;
}

export interface HolidayDate {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
}

export interface BusinessHoursConfig {
  timezone: string;
  days: BusinessDaySchedule[];
  outOfHoursEnabled: boolean;
  outOfHoursMessage: string;
  includeMenuOutOfHours: boolean;
  holidays: HolidayDate[];
}

export interface CompanyWorkspace {
  id: string;
  name: string;
  cnpj: string;
  logoUrl?: string;
  niche: CompanyNiche;
  whatsapp: WhatsAppConnectionInfo;
  businessHours: BusinessHoursConfig;
  sectors: Sector[];
  users: TeamUser[];
  tags: TagItem[];
  contacts: Contact[];
  conversations: Conversation[];
  chatbot: ChatbotConfig;
  followups: FollowUpItem[];
  followupRules: FollowUpRule[];
  funnelColumns: FunnelColumn[];
  deals: FunnelDeal[];
  invoices: InvoiceItem[];
  quickReplies: QuickReply[];
  templates: MessageTemplate[];
  settings: CompanySettingsData;
  invites: PendingInvite[];
  auditLogs: AuditLogItem[];
  dailyAttendances: { day: string; total: number }[];
}
