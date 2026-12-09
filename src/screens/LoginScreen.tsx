import React, { useState } from 'react';
import { Lock, Mail, ShieldCheck, ArrowRight, Building2 } from 'lucide-react';
import { useCrm } from '../context/CrmContext';

export const LoginScreen: React.FC = () => {
  const { activeCompany, login, showToast } = useCrm();
  const [email, setEmail] = useState('juliana@dedetimax.com.br');
  const [password, setPassword] = useState('123456');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      showToast('Preencha o e-mail e a senha para entrar.', 'warning');
      return;
    }
    const success = login(email.trim(), password);
    if (!success) {
      showToast('E-mail ou senha incorretos. Verifique os dados informados.', 'warning');
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900/40 via-slate-900 to-slate-950 pointer-events-none" />

      <div className="relative w-full max-w-md bg-white/95 backdrop-blur-md rounded-[20px] shadow-2xl border border-white/20 p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-full bg-[#6D28D9]/10 text-[#6D28D9] flex items-center justify-center mx-auto mb-3">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {activeCompany.name}
          </h1>
          <p className="text-xs text-slate-500">
            Omnichannel CRM · Faça login com suas credenciais de acesso
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              E-mail de acesso
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Mail className="w-4 h-4" />
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu.email@empresa.com.br"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#6D28D9] focus:border-transparent bg-slate-50/50"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Senha
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#6D28D9] focus:border-transparent bg-slate-50/50"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-semibold shadow-lg shadow-purple-900/20 flex items-center justify-center gap-2 transition-all transform active:scale-[0.99]"
          >
            Entrar no sistema
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100">
          <div className="text-[11px] font-semibold text-slate-500 mb-2">
            Usuários cadastrados no sistema (clique para preencher):
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {activeCompany.users.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setEmail(u.email);
                  setPassword(u.password || '123456');
                }}
                className="w-full text-left p-2 rounded-lg bg-slate-50 hover:bg-purple-50/60 border border-slate-200/80 transition-colors flex items-center justify-between text-xs"
              >
                <div className="truncate pr-2">
                  <span className="font-semibold text-slate-800">{u.name}</span>
                  <span className="text-slate-400 ml-1.5">({u.email})</span>
                </div>
                <span className="text-[10px] font-semibold text-[#6D28D9] bg-purple-100/60 px-2 py-0.5 rounded shrink-0">
                  {u.role === 'master'
                    ? 'Master'
                    : u.role === 'administrativo'
                    ? 'Administrativo'
                    : 'Atendente'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
