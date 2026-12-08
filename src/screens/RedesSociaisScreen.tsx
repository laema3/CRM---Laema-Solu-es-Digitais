import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Facebook,
  Instagram,
  Link2,
  Loader2,
  MessageSquare,
  Power,
  RefreshCw,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import {
  disconnectMeta,
  getMetaOAuthUrl,
  getMetaStatus,
  MetaStatusResponse,
} from '../services/metaApi';

export const RedesSociaisScreen: React.FC = () => {
  const { metaStatus, refreshMetaStatus, setActiveSection, logAudit, showToast } =
    useCrm();

  const [status, setStatus] = useState<MetaStatusResponse | null>(metaStatus);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (metaStatus) setStatus(metaStatus);
  }, [metaStatus]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const snap = await getMetaStatus();
        if (active) setStatus(snap);
      } catch {
        // Ignore transient status fetch error
      }
    };
    void load();

    const handlePopupMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      if (
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost') &&
        !origin.includes('127.0.0.1')
      ) {
        return;
      }
      if (event.data?.type === 'META_OAUTH_SUCCESS') {
        showToast('Instagram e Facebook conectados com sucesso!', 'success');
        logAudit('Conectou canais Meta (Instagram/Facebook)', 'Meta Graph API');
        void refreshMetaStatus();
        void load();
      } else if (event.data?.type === 'META_OAUTH_ERROR') {
        showToast(
          typeof event.data?.error === 'string'
            ? event.data.error
            : 'Não foi possível concluir a autenticação com a Meta.',
          'warning'
        );
        void load();
      }
    };

    window.addEventListener('message', handlePopupMessage);
    return () => {
      active = false;
      window.removeEventListener('message', handlePopupMessage);
    };
  }, [logAudit, refreshMetaStatus, showToast]);

  const handleConnectMeta = async () => {
    setLoading(true);
    const res = await getMetaOAuthUrl();
    setLoading(false);

    if (!res.ok || !res.url) {
      showToast(
        res.error ||
          'Configure META_APP_ID e META_APP_SECRET nos Segredos para iniciar a conexão.',
        'warning'
      );
      return;
    }

    const popup = window.open(
      res.url,
      'laema_meta_oauth',
      'width=620,height=720,noopener=no'
    );
    if (!popup) {
      showToast(
        'Pop-up bloqueado pelo navegador. Libere pop-ups para este site e clique novamente.',
        'warning'
      );
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    try {
      const updated = await disconnectMeta();
      setStatus(updated);
      await refreshMetaStatus();
      logAudit('Desconectou canais Meta (Instagram/Facebook)', 'Meta Graph API');
      showToast('Instagram e Facebook desconectados.', 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao desconectar Meta.',
        'warning'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      showToast('URL copiada para a área de transferência.', 'success');
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const fbConnected = Boolean(status?.facebook.connected);
  const igConnected = Boolean(status?.instagram.connected);
  const anyConnected = fbConnected || igConnected;

  const fallbackOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';
  const webhookUrl =
    status?.webhookUrl || `${fallbackOrigin}/api/meta/webhook`;
  const oauthCallbackUrl =
    status?.oauthCallbackUrl || `${fallbackOrigin}/api/meta/oauth/callback`;

  return (
    <div className="p-4 lg:p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Instagram e Facebook (Meta)
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Integre Instagram Direct e Facebook Messenger à mesma Caixa de entrada do WhatsApp via API oficial da Meta.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {anyConnected && (
            <button
              type="button"
              onClick={() => setActiveSection('caixa')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium whitespace-nowrap"
            >
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              Abrir Caixa de entrada
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleConnectMeta()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-60 text-white text-sm font-medium whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Link2 className="w-4 h-4" />
            )}
            {anyConnected
              ? 'Reconectar conta Meta'
              : 'Conectar Instagram e Facebook'}
          </button>
          {anyConnected && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] border border-slate-300 bg-white text-red-700 hover:bg-red-50 disabled:opacity-60 text-sm font-medium whitespace-nowrap"
            >
              <Power className="w-4 h-4" />
              Desconectar
            </button>
          )}
        </div>
      </div>

      {status?.lastError && (
        <div className="bg-red-50 border border-red-200 rounded-[12px] p-4 flex items-start gap-3 text-red-900 text-xs">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{status.lastError}</span>
        </div>
      )}

      {/* Channel Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Instagram Direct Card */}
        <div className="bg-white border border-slate-200/80 rounded-[12px] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-[12px] bg-pink-50 text-[#E1306C] flex items-center justify-center shrink-0">
                <Instagram className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base text-slate-900">
                  Instagram Direct
                </h3>
                <p className="text-xs text-slate-500">
                  Mensagens diretas e respostas de Stories
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold ${
                igConnected
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  igConnected ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {igConnected ? 'Conectado' : 'Aguardando conexão'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
            <div>
              <div className="text-slate-500">Conta vinculada</div>
              <div className="font-semibold text-slate-900 mt-0.5 truncate">
                {igConnected
                  ? status?.instagram.username
                    ? `@${status.instagram.username}`
                    : status?.instagram.name || 'Instagram Profissional'
                  : 'Nenhuma conta'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Mensagens hoje</div>
              <div className="font-display font-bold text-base text-slate-900 mt-0.5 tabular-nums">
                {status?.instagram.messagesToday ?? 0}
              </div>
            </div>
          </div>
        </div>

        {/* Facebook Messenger Card */}
        <div className="bg-white border border-slate-200/80 rounded-[12px] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-[12px] bg-blue-50 text-[#1877F2] flex items-center justify-center shrink-0">
                <Facebook className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base text-slate-900">
                  Facebook Messenger
                </h3>
                <p className="text-xs text-slate-500">
                  Mensagens da Página comercial no Facebook
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold ${
                fbConnected
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  fbConnected ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {fbConnected ? 'Conectado' : 'Aguardando conexão'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
            <div>
              <div className="text-slate-500">Página vinculada</div>
              <div className="font-semibold text-slate-900 mt-0.5 truncate">
                {fbConnected
                  ? status?.facebook.pageName || `Página #${status?.facebook.pageId}`
                  : 'Nenhuma página'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Mensagens hoje</div>
              <div className="font-display font-bold text-base text-slate-900 mt-0.5 tabular-nums">
                {status?.facebook.messagesToday ?? 0}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Meta Developer Setup Guide & Webhook URLs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-[12px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Webhook className="w-4 h-4 text-[#6D28D9]" />
              <h3 className="font-display font-bold text-base text-slate-900">
                URLs para cadastrar no Meta for Developers
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void refreshMetaStatus()}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Atualizar status
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                1. URI de redirecionamento OAuth (Login do Facebook)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={oauthCallbackUrl}
                  className="flex-1 rounded-lg border border-slate-200 bg-[#F4F6F8] px-3 py-2 text-xs text-slate-800 font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy('oauth', oauthCallbackUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 shrink-0"
                >
                  {copiedKey === 'oauth' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copiar
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                2. URL de retorno de chamada do Webhook (Messenger e Instagram)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={webhookUrl}
                  className="flex-1 rounded-lg border border-slate-200 bg-[#F4F6F8] px-3 py-2 text-xs text-slate-800 font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy('webhook', webhookUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 shrink-0"
                >
                  {copiedKey === 'webhook' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copiar
                </button>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
            <div className="font-semibold text-slate-800">
              Passo a passo rápido na Meta:
            </div>
            <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
              <li>
                Vincule sua conta <strong>Instagram Profissional</strong> a uma{' '}
                <strong>Página do Facebook</strong> no Meta Business Suite.
              </li>
              <li>
                Crie um app do tipo <strong>Empresa</strong> em{' '}
                <a
                  href="https://developers.facebook.com/apps"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#6D28D9] font-medium hover:underline inline-flex items-center gap-0.5"
                >
                  Meta for Developers
                  <ExternalLink className="w-3 h-3" />
                </a>{' '}
                e adicione os produtos <strong>Login do Facebook</strong>,{' '}
                <strong>Messenger</strong> e <strong>Instagram</strong>.
              </li>
              <li>
                Cole as duas URLs acima nas configurações de OAuth e Webhook (inscreva o campo{' '}
                <code className="bg-slate-100 px-1 py-0.5 rounded">messages</code>).
              </li>
              <li>
                Cadastre as chaves no painel de <strong>Segredos</strong> do ambiente e clique em{' '}
                <strong>Conectar Instagram e Facebook</strong> no topo desta página.
              </li>
            </ol>
          </div>
        </div>

        {/* Server Environment Checklist (No secret inputs in UI) */}
        <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-[12px] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h3 className="font-display font-bold text-base text-slate-900">
              Credenciais no servidor (Segredos)
            </h3>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Por segurança, as chaves da Meta ficam apenas nos Segredos do servidor e nunca são digitadas ou expostas no navegador.
          </p>

          <div className="space-y-2.5 text-xs">
            <div className="p-3 rounded-[10px] bg-[#F4F6F8] border border-slate-200/70 flex items-center justify-between gap-2">
              <div>
                <div className="font-mono font-semibold text-slate-900">
                  META_APP_ID / META_APP_SECRET
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Login OAuth e assinatura HMAC do Webhook
                </div>
              </div>
              {status?.oauthConfigured ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                  OK
                </span>
              ) : (
                <span className="text-amber-700 font-semibold shrink-0">
                  Pendente
                </span>
              )}
            </div>

            <div className="p-3 rounded-[10px] bg-[#F4F6F8] border border-slate-200/70 flex items-center justify-between gap-2">
              <div>
                <div className="font-mono font-semibold text-slate-900">
                  META_WEBHOOK_VERIFY_TOKEN
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Token secreto para validar o Webhook na Meta
                </div>
              </div>
              {status?.verifyTokenConfigured ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                  OK
                </span>
              ) : (
                <span className="text-amber-700 font-semibold shrink-0">
                  Pendente
                </span>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
            <strong>Alternativa sem OAuth:</strong> você também pode definir{' '}
            <code className="bg-slate-100 px-1 rounded">META_PAGE_ACCESS_TOKEN</code>,{' '}
            <code className="bg-slate-100 px-1 rounded">META_PAGE_ID</code> e{' '}
            <code className="bg-slate-100 px-1 rounded">META_IG_ACCOUNT_ID</code> nos Segredos para conectar diretamente com um System User Token.
          </div>
        </div>
      </div>
    </div>
  );
};
