import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  GripVertical,
  Plus,
  X,
} from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { formatBRL } from '../utils/crmHelpers';

export const FunilVendasScreen: React.FC = () => {
  const { activeCompany, updateActiveCompany, showToast } = useCrm();

  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [colTitleDraft, setColTitleDraft] = useState('');

  // New Deal Modal
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [contactId, setContactId] = useState(activeCompany.contacts[0]?.id || '');
  const [serviceTitle, setServiceTitle] = useState('');
  const [dealValue, setDealValue] = useState('450');
  const [stageId, setStageId] = useState(
    activeCompany.funnelColumns[0]?.id || 'novo_lead'
  );

  // Add Column Modal
  const [addingCol, setAddingCol] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');

  const moveDealToStage = (dealId: string, targetStageId: string) => {
    updateActiveCompany((comp) => ({
      ...comp,
      deals: comp.deals.map((d) =>
        d.id === dealId ? { ...d, stageId: targetStageId, daysInStage: 0 } : d
      ),
    }));
    const col = activeCompany.funnelColumns.find((c) => c.id === targetStageId);
    showToast(`Negócio movido para "${col?.title || targetStageId}".`, 'info');
  };

  const handleStepDeal = (dealId: string, currentStageId: string, dir: -1 | 1) => {
    const idx = activeCompany.funnelColumns.findIndex((c) => c.id === currentStageId);
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= activeCompany.funnelColumns.length) return;
    moveDealToStage(dealId, activeCompany.funnelColumns[nextIdx].id);
  };

  const handleRenameColumn = (colId: string) => {
    if (!colTitleDraft.trim()) {
      setEditingColId(null);
      return;
    }
    updateActiveCompany((comp) => ({
      ...comp,
      funnelColumns: comp.funnelColumns.map((c) =>
        c.id === colId ? { ...c, title: colTitleDraft.trim() } : c
      ),
    }));
    setEditingColId(null);
    showToast('Nome da etapa atualizado.', 'success');
  };

  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColTitle.trim()) return;
    const id = `col_${Date.now()}`;
    updateActiveCompany((comp) => ({
      ...comp,
      funnelColumns: [
        ...comp.funnelColumns,
        { id, title: newColTitle.trim(), color: '#6D28D9' },
      ],
    }));
    setNewColTitle('');
    setAddingCol(false);
    showToast('Nova coluna adicionada ao funil.', 'success');
  };

  const handleCreateDeal = (e: React.FormEvent) => {
    e.preventDefault();
    const contact = activeCompany.contacts.find((c) => c.id === contactId);
    if (!contact || !serviceTitle.trim()) return;
    updateActiveCompany((comp) => ({
      ...comp,
      deals: [
        {
          id: `deal-${Date.now()}`,
          contactId: contact.id,
          contactName: contact.name,
          serviceTitle: serviceTitle.trim(),
          value: Number(dealValue) || 0,
          stageId,
          daysInStage: 0,
        },
        ...comp.deals,
      ],
    }));
    setServiceTitle('');
    setDealValue('450');
    setDealModalOpen(false);
    showToast('Oportunidade adicionada ao funil de vendas.', 'success');
  };

  const totalPipelineValue = activeCompany.deals
    .filter((d) => d.stageId !== 'perdido')
    .reduce((acc, d) => acc + d.value, 0);

  return (
    <div className="p-4 lg:p-6 max-w-[1600px] mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Funil de vendas (Kanban)
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Arraste os cards entre etapas. Cards com borda laranja estão parados há mais de{' '}
            <span className="font-semibold text-orange-700 tabular-nums">
              {activeCompany.settings.followupStaleDays} dias
            </span>
            . Valor ativo:{' '}
            <span className="font-semibold text-slate-800 tabular-nums">
              {formatBRL(totalPipelineValue)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setAddingCol((v) => !v)}
            className="px-3.5 py-2 rounded-[10px] border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
          >
            + Nova etapa
          </button>
          <button
            type="button"
            onClick={() => setDealModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Novo negócio
          </button>
        </div>
      </div>

      {/* Inline Add Column Form */}
      {addingCol && (
        <form
          onSubmit={handleAddColumn}
          className="bg-white border border-slate-200 rounded-[12px] p-3.5 flex flex-wrap items-center gap-2.5"
        >
          <input
            type="text"
            value={newColTitle}
            onChange={(e) => setNewColTitle(e.target.value)}
            placeholder="Nome da nova etapa (ex.: Visita agendada)"
            className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            autoFocus
          />
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg bg-[#6D28D9] text-white text-xs font-semibold"
          >
            Adicionar
          </button>
          <button
            type="button"
            onClick={() => setAddingCol(false)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-600"
          >
            Cancelar
          </button>
        </form>
      )}

      {/* Kanban Board */}
      <div className="flex gap-4 overflow-x-auto pb-4 items-start">
        {activeCompany.funnelColumns.map((col, colIndex) => {
          const colDeals = activeCompany.deals.filter((d) => d.stageId === col.id);
          const colTotal = colDeals.reduce((s, d) => s + d.value, 0);
          const isDropTarget = dragOverColId === col.id;

          return (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverColId(col.id);
              }}
              onDragLeave={() => setDragOverColId(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverColId(null);
                if (draggedDealId) {
                  moveDealToStage(draggedDealId, col.id);
                  setDraggedDealId(null);
                }
              }}
              className={`w-[285px] shrink-0 rounded-[12px] border transition-colors flex flex-col ${
                isDropTarget
                  ? 'bg-purple-50/70 border-[#6D28D9]'
                  : 'bg-slate-100/80 border-slate-200/80'
              }`}
            >
              {/* Column Top Bar */}
              <div
                className="h-1 rounded-t-[12px]"
                style={{ backgroundColor: col.color }}
              />
              <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                {editingColId === col.id ? (
                  <input
                    type="text"
                    value={colTitleDraft}
                    onChange={(e) => setColTitleDraft(e.target.value)}
                    onBlur={() => handleRenameColumn(col.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRenameColumn(col.id);
                    }}
                    className="w-full rounded border border-[#6D28D9] px-2 py-0.5 text-xs font-bold bg-white"
                    autoFocus
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingColId(col.id);
                      setColTitleDraft(col.title);
                    }}
                    className="group flex items-center gap-1.5 text-left min-w-0"
                    title="Clique para editar nome da etapa"
                  >
                    <span className="font-display font-bold text-sm text-slate-900 truncate">
                      {col.title}
                    </span>
                    <Edit3 className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  </button>
                )}

                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 tabular-nums shrink-0">
                  {colDeals.length}
                </span>
              </div>

              <div className="px-3.5 pb-2 text-[11px] font-medium text-slate-500 tabular-nums">
                {formatBRL(colTotal)}
              </div>

              {/* Cards */}
              <div className="px-2.5 pb-3 space-y-2.5 min-h-[240px]">
                {colDeals.map((deal) => {
                  const isStalled =
                    deal.daysInStage > activeCompany.settings.followupStaleDays &&
                    col.id !== 'fechado' &&
                    col.id !== 'perdido';

                  return (
                    <div
                      key={deal.id}
                      draggable
                      onDragStart={() => setDraggedDealId(deal.id)}
                      onDragEnd={() => {
                        setDraggedDealId(null);
                        setDragOverColId(null);
                      }}
                      className={`bg-white rounded-[10px] p-3.5 cursor-grab active:cursor-grabbing transition-all shadow-2xs ${
                        isStalled
                          ? 'border-2 border-orange-400'
                          : 'border border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-sm text-slate-900 leading-snug">
                          {deal.contactName}
                        </div>
                        <GripVertical className="w-4 h-4 text-slate-300 shrink-0" />
                      </div>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                        {deal.serviceTitle}
                      </p>

                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm text-slate-900 tabular-nums">
                          {formatBRL(deal.value)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${
                            isStalled ? 'text-orange-700 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          {isStalled ? (
                            <AlertTriangle className="w-3 h-3 text-orange-500" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {deal.daysInStage === 0
                            ? 'Hoje'
                            : `há ${deal.daysInStage} ${
                                deal.daysInStage === 1 ? 'dia' : 'dias'
                              }`}
                        </span>
                      </div>

                      {/* Accessible Quick Move Controls */}
                      <div className="mt-2.5 flex items-center justify-between gap-1">
                        <button
                          type="button"
                          disabled={colIndex === 0}
                          onClick={() => handleStepDeal(deal.id, col.id, -1)}
                          className="p-1 rounded border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                          title="Mover para etapa anterior"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        {isStalled && (
                          <span className="text-[10px] font-semibold text-orange-700">
                            Parado &gt; {activeCompany.settings.followupStaleDays}d
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={colIndex === activeCompany.funnelColumns.length - 1}
                          onClick={() => handleStepDeal(deal.id, col.id, 1)}
                          className="p-1 rounded border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                          title="Avançar para próxima etapa"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Novo negócio */}
      {dealModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-[12px] border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Novo negócio no funil
              </h3>
              <button
                type="button"
                onClick={() => setDealModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateDeal} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cliente
                </label>
                <select
                  value={contactId}
                  onChange={(e) => setContactId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {activeCompany.contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Serviço / Produto
                </label>
                <input
                  type="text"
                  required
                  value={serviceTitle}
                  onChange={(e) => setServiceTitle(e.target.value)}
                  placeholder="Ex.: Descupinização residencial completa"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Valor estimado (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={dealValue}
                    onChange={(e) => setDealValue(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Etapa inicial
                  </label>
                  <select
                    value={stageId}
                    onChange={(e) => setStageId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {activeCompany.funnelColumns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDealModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-medium"
                >
                  Criar negócio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
