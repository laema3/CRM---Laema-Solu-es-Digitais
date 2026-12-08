import React, { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Pencil,
  Plus,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { UserRole, Sector, TeamUser } from '../types/crm';
import { getInitials } from '../utils/crmHelpers';

export const SetoresUsuariosScreen: React.FC = () => {
  const { activeCompany, updateActiveCompany, showToast, logAudit } = useCrm();

  // Sector Modal & Form State
  const [sectorModalOpen, setSectorModalOpen] = useState(false);
  const [editingSectorId, setEditingSectorId] = useState<string | null>(null);
  const [secName, setSecName] = useState('');
  const [secColor, setSecColor] = useState('#6D28D9');
  const [secDesc, setSecDesc] = useState('');
  const [secHours, setSecHours] = useState('Seg a Sex, 08:00 – 18:00');

  // User Modal & Form State
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uRole, setURole] = useState<UserRole>('usuario');
  const [uSectorId, setUSectorId] = useState(activeCompany.sectors[0]?.id || '');
  const [uPassword, setUPassword] = useState('');

  // Delete Confirmation State
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'sector' | 'user';
    id: string;
    name: string;
  } | null>(null);

  // --- Sector Handlers ---
  const handleOpenCreateSector = () => {
    setEditingSectorId(null);
    setSecName('');
    setSecColor('#6D28D9');
    setSecDesc('');
    setSecHours('Seg a Sex, 08:00 – 18:00');
    setSectorModalOpen(true);
  };

  const handleOpenEditSector = (sector: Sector) => {
    setEditingSectorId(sector.id);
    setSecName(sector.name);
    setSecColor(sector.color || '#6D28D9');
    setSecDesc(sector.description);
    setSecHours(sector.hours);
    setSectorModalOpen(true);
  };

  const handleSaveSector = (e: React.FormEvent) => {
    e.preventDefault();
    if (!secName.trim()) return;

    if (editingSectorId) {
      updateActiveCompany((comp) => ({
        ...comp,
        sectors: comp.sectors.map((s) =>
          s.id === editingSectorId
            ? {
                ...s,
                name: secName.trim(),
                color: secColor,
                description: secDesc.trim() || 'Atendimento especializado.',
                hours: secHours.trim() || 'Seg a Sex, 08:00 – 18:00',
              }
            : s
        ),
      }));
      logAudit(`Editou setor: ${secName.trim()}`, activeCompany.name);
      showToast('Setor atualizado com sucesso.', 'success');
    } else {
      updateActiveCompany((comp) => ({
        ...comp,
        sectors: [
          ...comp.sectors,
          {
            id: `sec-${Date.now()}`,
            name: secName.trim(),
            color: secColor,
            description: secDesc.trim() || 'Atendimento especializado.',
            hours: secHours.trim() || 'Seg a Sex, 08:00 – 18:00',
          },
        ],
      }));
      logAudit(`Criou setor: ${secName.trim()}`, activeCompany.name);
      showToast('Setor criado com sucesso.', 'success');
    }
    setSectorModalOpen(false);
  };

  // --- User Handlers ---
  const handleOpenCreateUser = () => {
    setEditingUserId(null);
    setUName('');
    setUEmail('');
    setUPassword('');
    setURole('usuario');
    setUSectorId(activeCompany.sectors[0]?.id || '');
    setUserModalOpen(true);
  };

  const handleOpenEditUser = (user: TeamUser) => {
    setEditingUserId(user.id);
    setUName(user.name);
    setUEmail(user.email);
    setUPassword(user.password || '');
    setURole(user.role);
    setUSectorId(user.sectorIds[0] || activeCompany.sectors[0]?.id || '');
    setUserModalOpen(true);
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uName.trim() || !uEmail.trim()) return;

    if (editingUserId) {
      updateActiveCompany((comp) => ({
        ...comp,
        users: comp.users.map((u) =>
          u.id === editingUserId
            ? {
                ...u,
                name: uName.trim(),
                email: uEmail.trim(),
                password: uPassword.trim() || u.password || '123456',
                role: uRole,
                sectorIds:
                  uRole === 'master'
                    ? comp.sectors.map((s) => s.id)
                    : uSectorId
                    ? [uSectorId]
                    : [],
                initials: getInitials(uName.trim()),
                avatarBg: uRole === 'master' ? '#6D28D9' : '#0284C7',
              }
            : u
        ),
      }));
      logAudit(`Editou usuário: ${uName.trim()}`, activeCompany.name);
      showToast('Usuário atualizado com sucesso.', 'success');
    } else {
      updateActiveCompany((comp) => ({
        ...comp,
        users: [
          ...comp.users,
          {
            id: `usr-${Date.now()}`,
            name: uName.trim(),
            email: uEmail.trim(),
            password: uPassword.trim() || '123456',
            role: uRole,
            sectorIds:
              uRole === 'master'
                ? comp.sectors.map((s) => s.id)
                : uSectorId
                ? [uSectorId]
                : [],
            status: 'online',
            initials: getInitials(uName.trim()),
            avatarBg: uRole === 'master' ? '#6D28D9' : '#0284C7',
          },
        ],
      }));
      logAudit(`Adicionou usuário: ${uName.trim()}`, activeCompany.name);
      showToast('Usuário adicionado à equipe.', 'success');
    }
    setUserModalOpen(false);
  };

  const handleToggleUserStatus = (userId: string) => {
    updateActiveCompany((comp) => ({
      ...comp,
      users: comp.users.map((u) =>
        u.id === userId
          ? { ...u, status: u.status === 'online' ? 'ausente' : 'online' }
          : u
      ),
    }));
  };

  // --- Delete Handlers ---
  const handleConfirmDelete = () => {
    if (!deleteTarget) return;

    if (deleteTarget.type === 'sector') {
      if (activeCompany.sectors.length <= 1) {
        showToast('A empresa precisa ter pelo menos um setor de atendimento.', 'warning');
        setDeleteTarget(null);
        return;
      }
      updateActiveCompany((comp) => ({
        ...comp,
        sectors: comp.sectors.filter((s) => s.id !== deleteTarget.id),
        users: comp.users.map((u) => ({
          ...u,
          sectorIds: u.sectorIds.filter((id) => id !== deleteTarget.id),
        })),
      }));
      logAudit(`Excluiu setor: ${deleteTarget.name}`, activeCompany.name);
      showToast('Setor excluído com sucesso.', 'success');
    } else {
      if (activeCompany.users.length <= 1) {
        showToast('A empresa precisa ter pelo menos um usuário.', 'warning');
        setDeleteTarget(null);
        return;
      }
      updateActiveCompany((comp) => ({
        ...comp,
        users: comp.users.filter((u) => u.id !== deleteTarget.id),
      }));
      logAudit(`Excluiu usuário: ${deleteTarget.name}`, activeCompany.name);
      showToast('Usuário removido da equipe.', 'success');
    }
    setDeleteTarget(null);
  };

  return (
    <div className="p-4 lg:p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Sectors Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Setores de atendimento
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Organize filas, horários de expediente e transferências por departamento.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCreateSector}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo setor
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {activeCompany.sectors.map((sector) => {
            const count = activeCompany.users.filter((u) =>
              u.sectorIds.includes(sector.id)
            ).length;
            return (
              <div
                key={sector.id}
                className="bg-white border border-slate-200/80 rounded-[12px] p-4 flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: sector.color }}
                      />
                      <h3 className="font-display font-bold text-sm text-slate-900 truncate">
                        {sector.name}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditSector(sector)}
                        className="p-1.5 text-slate-400 hover:text-sky-600 rounded hover:bg-slate-50 transition-colors"
                        title="Editar setor"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            type: 'sector',
                            id: sector.id,
                            name: sector.name,
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-slate-50 transition-colors"
                        title="Excluir setor"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {sector.description}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{sector.hours}</span>
                  </div>
                  <span className="font-semibold text-slate-700 tabular-nums inline-flex items-center gap-1 shrink-0 ml-2">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    {count}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Users Table */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Usuários e permissões
            </h2>
            <p className="text-xs text-slate-500">
              Alterne o usuário no menu lateral esquerdo para testar a visão Master vs. Usuário.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCreateUser}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-sm font-medium whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo usuário
          </button>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-[12px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nome</th>
                  <th className="py-3 px-4">E-mail</th>
                  <th className="py-3 px-4">Perfil</th>
                  <th className="py-3 px-4">Setores</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {activeCompany.users.map((u) => {
                  const userSectors = activeCompany.sectors.filter((s) =>
                    u.sectorIds.includes(s.id)
                  );
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-8 h-8 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: u.avatarBg }}
                          >
                            {u.initials}
                          </span>
                          <span className="font-semibold text-slate-900">{u.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{u.email}</td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={`font-semibold ${
                            u.role === 'master' ? 'text-[#6D28D9]' : 'text-slate-700'
                          }`}
                        >
                          {u.role === 'master' ? 'Master' : 'Usuário'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {userSectors.map((s) => s.name).join(' · ') || 'Nenhum'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(u.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                            u.status === 'online'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {u.status === 'online' ? 'Online' : 'Ausente'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditUser(u)}
                            className="p-1.5 text-slate-400 hover:text-sky-600 rounded hover:bg-slate-100 transition-colors"
                            title="Editar usuário"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                type: 'user',
                                id: u.id,
                                name: u.name,
                              })
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-slate-100 transition-colors"
                            title="Excluir usuário"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Role Permissions Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-[12px] p-5">
          <div className="flex items-center gap-2 mb-2.5">
            <Shield className="w-4 h-4 text-[#6D28D9]" />
            <h3 className="font-display font-bold text-sm text-slate-900">
              Perfil MASTER
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Visualiza todas as conversas da empresa, cria e edita setores, usuários e etiquetas, acessa relatórios gerenciais e cobranças, configura privacidade LGPD e conecta/desconecta o número do WhatsApp.
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-[12px] p-5">
          <div className="flex items-center gap-2 mb-2.5">
            <UserCheck className="w-4 h-4 text-sky-600" />
            <h3 className="font-display font-bold text-sm text-slate-900">
              Perfil USUÁRIO
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Visualiza somente as conversas dos setores em que está vinculado, responde clientes, transfere atendimentos, agenda follow-ups e cadastra contatos. Sem acesso às configurações, cobranças, relatórios ou conexão WhatsApp.
          </p>
        </div>
      </div>

      {/* Modal: Setor (Criar / Editar) */}
      {sectorModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-[12px] border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                {editingSectorId ? 'Editar setor' : 'Criar novo setor'}
              </h3>
              <button
                type="button"
                onClick={() => setSectorModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSector} className="p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome do setor
                  </label>
                  <input
                    type="text"
                    required
                    value={secName}
                    onChange={(e) => setSecName(e.target.value)}
                    placeholder="Ex.: Pós-venda"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cor
                  </label>
                  <input
                    type="color"
                    value={secColor}
                    onChange={(e) => setSecColor(e.target.value)}
                    className="w-11 h-9 rounded-lg border border-slate-300 cursor-pointer"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Descrição
                </label>
                <input
                  type="text"
                  value={secDesc}
                  onChange={(e) => setSecDesc(e.target.value)}
                  placeholder="Responsabilidades do departamento"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Horário de funcionamento
                </label>
                <input
                  type="text"
                  value={secHours}
                  onChange={(e) => setSecHours(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSectorModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium"
                >
                  {editingSectorId ? 'Salvar alterações' : 'Criar setor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Usuário (Adicionar / Editar) */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-[12px] border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                {editingUserId ? 'Editar usuário' : 'Adicionar usuário'}
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome completo
                </label>
                <input
                  type="text"
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  placeholder="Ex.: Rafael Santos"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  E-mail
                </label>
                <input
                  type="email"
                  required
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  placeholder="rafael@empresa.com.br"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Senha de acesso
                </label>
                <input
                  type="password"
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  placeholder="•••••• (padrão: 123456)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Perfil
                  </label>
                  <select
                    value={uRole}
                    onChange={(e) => setURole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="usuario">Usuário</option>
                    <option value="master">Master</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Setor principal
                  </label>
                  <select
                    value={uSectorId}
                    onChange={(e) => setUSectorId(e.target.value)}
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
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium"
                >
                  {editingUserId ? 'Salvar alterações' : 'Adicionar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-[12px] border border-slate-200 shadow-xl w-full max-w-sm overflow-hidden p-6 space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="font-display font-bold text-base text-slate-900">
                Confirmar exclusão
              </h3>
              <p className="text-xs text-slate-500">
                Tem certeza que deseja excluir{' '}
                <span className="font-semibold text-slate-800">
                  "{deleteTarget.name}"
                </span>
                ? Esta ação não pode ser desfeita.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex-1 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium"
              >
                Sim, excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
