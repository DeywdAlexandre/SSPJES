import React, { useState, useEffect } from 'react';
import { Trash2, RotateCcw, ShieldAlert, Users, Truck, AlertTriangle } from 'lucide-react';
import { personnelService, vehicleService } from '../../services';
import { cn } from '../../lib/utils';
import { PageHeader } from '../ui/PageHeader';
import { confirmDialog, toast } from '../../lib/feedback';

export const MasterTrashView = () => {
    const [deletedPersonnel, setDeletedPersonnel] = useState<any[]>([]);
    const [deletedVehicles, setDeletedVehicles] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'personnel' | 'vehicles'>('personnel');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [restoring, setRestoring] = useState(false);

    const loadData = async () => {
        setLoading(true);
        try {
            const allPersonnel = await personnelService.getAll(true);
            const allVehicles = await vehicleService.getAll(true);

            setDeletedPersonnel(allPersonnel.filter(p => p.is_active === false));
            setDeletedVehicles(allVehicles.filter((v: any) => v.is_active === false));
        } catch (error) {
            console.error("Erro ao carregar lixeira", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
        setSelectedIds([]);
    }, [activeTab]);

    const handleRestorePersonnel = async (id: string) => {
        const ok = await confirmDialog({
            title: 'Restaurar Policial',
            message: 'Confirma a restauração deste Policial (voltará a aparecer nas escalas e pecúlio)?',
            confirmLabel: 'Restaurar',
        });
        if (!ok) return;
        try {
            await personnelService.update(id, { is_active: true });
            await loadData();
        } catch (error) {
            console.error('Erro ao restaurar:', error);
            toast.error('Falha ao restaurar. Verifique sua conexão.');
        }
    };

    const handleRestoreVehicle = async (id: string) => {
        const ok = await confirmDialog({
            title: 'Restaurar Viatura',
            message: 'Confirma a restauração desta Viatura (voltará para a frota da SS-TRANS)?',
            confirmLabel: 'Restaurar',
        });
        if (!ok) return;
        try {
            await vehicleService.update(id, { is_active: true });
            await loadData();
        } catch (error) {
            console.error('Erro ao restaurar:', error);
            toast.error('Falha ao restaurar a viatura.');
        }
    };

    const handleRestoreSelected = async () => {
        if (selectedIds.length === 0) return;
        const ok = await confirmDialog({
            title: 'Restauração em Massa',
            message: `Deseja restaurar os ${selectedIds.length} itens selecionados?`,
            confirmLabel: 'Restaurar Selecionados',
        });
        if (!ok) return;

        setRestoring(true);
        try {
            const service = activeTab === 'personnel' ? personnelService : vehicleService;
            for (const id of selectedIds) {
                await service.update(id, { is_active: true });
            }
            toast.success(`${selectedIds.length} itens restaurados com sucesso!`);
            setSelectedIds([]);
            await loadData();
        } catch (error) {
            console.error('Erro na restauração em massa:', error);
            toast.error('Ocorreu um erro ao restaurar alguns itens.');
        } finally {
            setRestoring(false);
        }
    };

    const toggleSelectAll = () => {
        const currentList = activeTab === 'personnel' ? deletedPersonnel : deletedVehicles;
        if (selectedIds.length === currentList.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(currentList.map(item => item.id));
        }
    };

    const toggleSelectItem = (id: string) => {
        setSelectedIds(prev => 
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in pb-10 max-w-6xl mx-auto">
            <PageHeader
                icon={<Trash2 size={22} />}
                title="Lixeira do Sistema"
                subtitle="Restaure registros que foram marcados como excluídos (Soft Delete)."
                badge="Master"
                actions={
                    <>
                        {selectedIds.length > 0 && (
                            <button
                                onClick={handleRestoreSelected}
                                disabled={restoring}
                                className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-50"
                            >
                                <RotateCcw size={16} className={restoring ? "animate-spin" : ""} />
                                <span>Restaurar Selecionados ({selectedIds.length})</span>
                            </button>
                        )}
                        <button
                            onClick={loadData}
                            className="btn-secondary"
                            title="Atualizar Lixeira"
                        >
                            <RotateCcw size={15} />
                            <span>Sincronizar</span>
                        </button>
                    </>
                }
            />

            <div className="flex gap-2 border-b border-border">
                <button
                    onClick={() => setActiveTab('personnel')}
                    className={cn(
                        "flex items-center gap-2 px-5 py-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 cursor-pointer",
                        activeTab === 'personnel'
                            ? 'border-primary text-primary bg-primary/5'
                            : 'border-transparent text-secondary hover:text-foreground hover:bg-surface-hover'
                    )}
                >
                    <Users size={16} />
                    <span>Policiais Excluídos</span>
                    <span className="bg-elevated border border-border text-foreground px-2 py-0.5 rounded-full text-[11px]">{deletedPersonnel.length}</span>
                </button>
                <button
                    onClick={() => setActiveTab('vehicles')}
                    className={cn(
                        "flex items-center gap-2 px-5 py-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 cursor-pointer",
                        activeTab === 'vehicles'
                            ? 'border-primary text-primary bg-primary/5'
                            : 'border-transparent text-secondary hover:text-foreground hover:bg-surface-hover'
                    )}
                >
                    <Truck size={16} />
                    <span>Viaturas Excluídas</span>
                    <span className="bg-elevated border border-border text-foreground px-2 py-0.5 rounded-full text-[11px]">{deletedVehicles.length}</span>
                </button>
            </div>

            <div className="card-panel overflow-hidden">
                {activeTab === 'personnel' && (
                    <div className="overflow-x-auto">
                        {deletedPersonnel.length === 0 ? (
                            <div className="p-12 text-center text-secondary">
                                <ShieldAlert size={48} className="mx-auto mb-4 opacity-20" />
                                <p>A lixeira de policiais está vazia.</p>
                            </div>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="bg-elevated/80 text-secondary uppercase text-[11px] font-bold tracking-wider border-b border-border">
                                    <tr>
                                        <th className="px-4 py-3 text-left w-10">
                                            <input 
                                                type="checkbox" 
                                                className="rounded border-border bg-surface text-primary focus:ring-primary cursor-pointer"
                                                checked={selectedIds.length > 0 && selectedIds.length === deletedPersonnel.length}
                                                onChange={toggleSelectAll}
                                            />
                                        </th>
                                        <th className="px-4 py-3 text-left">Posto/Nome</th>
                                        <th className="px-4 py-3 text-left">Matrícula</th>
                                        <th className="px-4 py-3 text-left">Função/Setor</th>
                                        <th className="px-4 py-3 text-right">Ação</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/50">
                                    {deletedPersonnel.map(person => (
                                        <tr key={person.id} className={cn("hover:bg-surface-hover transition-colors", selectedIds.includes(person.id) && "bg-primary/5")}>
                                            <td className="px-4 py-3">
                                                <input 
                                                    type="checkbox" 
                                                    className="rounded border-border bg-surface text-primary focus:ring-primary cursor-pointer"
                                                    checked={selectedIds.includes(person.id)}
                                                    onChange={() => toggleSelectItem(person.id)}
                                                />
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-bold text-foreground/70 line-through decoration-danger/60">{person.rank} {person.war_name}</div>
                                                <div className="text-[11px] text-secondary">{person.full_name}</div>
                                            </td>
                                            <td className="px-4 py-3 text-secondary">{person.id_number}</td>
                                            <td className="px-4 py-3 text-secondary">{person.role || '-'}</td>
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    onClick={() => handleRestorePersonnel(person.id)}
                                                    className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg border border-primary/30 text-xs font-semibold transition-colors cursor-pointer"
                                                >
                                                    <RotateCcw size={14} />
                                                    <span>Restaurar</span>
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                )}

                {activeTab === 'vehicles' && (
                    <div className="overflow-x-auto">
                        {deletedVehicles.length === 0 ? (
                            <div className="p-12 text-center text-secondary">
                                <Truck size={48} className="mx-auto mb-4 opacity-20" />
                                <p>A lixeira de viaturas está vazia.</p>
                            </div>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="bg-elevated/80 text-secondary uppercase text-[11px] font-bold tracking-wider border-b border-border">
                                    <tr>
                                        <th className="px-4 py-3 text-left w-10">
                                            <input 
                                                type="checkbox" 
                                                className="rounded border-border bg-surface text-primary focus:ring-primary cursor-pointer"
                                                checked={selectedIds.length > 0 && selectedIds.length === deletedVehicles.length}
                                                onChange={toggleSelectAll}
                                            />
                                        </th>
                                        <th className="px-4 py-3 text-left">Prefixo / Placa</th>
                                        <th className="px-4 py-3 text-left">Modelo / Marca</th>
                                        <th className="px-4 py-3 text-left">Situação</th>
                                        <th className="px-4 py-3 text-right">Ação</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/50">
                                    {deletedVehicles.map(vehicle => (
                                        <tr key={vehicle.id} className={cn("hover:bg-surface-hover transition-colors", selectedIds.includes(vehicle.id) && "bg-primary/5")}>
                                            <td className="px-4 py-3">
                                                <input 
                                                    type="checkbox" 
                                                    className="rounded border-border bg-surface text-primary focus:ring-primary cursor-pointer"
                                                    checked={selectedIds.includes(vehicle.id)}
                                                    onChange={() => toggleSelectItem(vehicle.id)}
                                                />
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-bold text-foreground/70 line-through decoration-danger/60">{vehicle.prefix}</div>
                                                <div className="text-[11px] text-secondary">{vehicle.plate}</div>
                                            </td>
                                            <td className="px-4 py-3 text-secondary">{vehicle.model} ({vehicle.brand})</td>
                                            <td className="px-4 py-3 text-secondary">{vehicle.status}</td>
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    onClick={() => handleRestoreVehicle(vehicle.id)}
                                                    className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg border border-primary/30 text-xs font-semibold transition-colors cursor-pointer"
                                                >
                                                    <RotateCcw size={14} />
                                                    <span>Restaurar</span>
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                )}
            </div>

            <div className="bg-amber-500/10 border border-amber-500/25 p-4 rounded-xl flex items-start gap-3.5">
                <AlertTriangle className="text-amber-500 mt-0.5 shrink-0" size={20} />
                <div className="text-sm text-amber-500 leading-relaxed">
                    <strong>Atenção:</strong> Restaurações podem causar inconsistências caso o policial restaurado esteja vinculado a escalas de meses anteriores que já foram fechadas. Utilize com cautela e revise os relatórios após a operação.
                </div>
            </div>
        </div>
    );
};
