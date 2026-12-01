import React, { useState, useEffect } from 'react';
import { Trash2, RotateCcw, ShieldAlert, Users, Truck, AlertTriangle } from 'lucide-react';
import { personnelService, vehicleService } from '../../services';
import { cn } from '../../lib/utils';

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
        if (!window.confirm('Confirma a restauração deste Policial (voltará a aparecer nas escalas e pecúlio)?')) return;
        try {
            await personnelService.update(id, { is_active: true });
            await loadData();
        } catch (error) {
            console.error('Erro ao restaurar:', error);
            alert('Falha ao restaurar. Verifique sua conexão.');
        }
    };

    const handleRestoreVehicle = async (id: string) => {
        if (!window.confirm('Confirma a restauração desta Viatura (voltará para a frota da SS-TRANS)?')) return;
        try {
            await vehicleService.update(id, { is_active: true });
            await loadData();
        } catch (error) {
            console.error('Erro ao restaurar:', error);
            alert('Falha ao restaurar a viatura.');
        }
    };

    const handleRestoreSelected = async () => {
        if (selectedIds.length === 0) return;
        if (!window.confirm(`Deseja restaurar os ${selectedIds.length} itens selecionados?`)) return;

        setRestoring(true);
        try {
            const service = activeTab === 'personnel' ? personnelService : vehicleService;
            for (const id of selectedIds) {
                await service.update(id, { is_active: true });
            }
            alert(`${selectedIds.length} itens restaurados com sucesso!`);
            setSelectedIds([]);
            await loadData();
        } catch (error) {
            console.error('Erro na restauração em massa:', error);
            alert('Ocorreu um erro ao restaurar alguns itens.');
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
        <div className="space-y-6 animate-fade-in p-2 pb-10 max-w-5xl mx-auto">
            <div className="flex items-center justify-between border-b border-border/50 pb-6">
                <div>
                    <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 bg-red-500/10 rounded-lg text-red-500">
                            <Trash2 size={24} />
                        </div>
                        <h2 className="text-2xl font-black text-foreground uppercase tracking-tight">Lixeira do Sistema</h2>
                        <span className="px-2 py-0.5 rounded bg-red-500 bg-opacity-20 text-red-400 text-[10px] font-bold uppercase tracking-widest border border-red-500/30">Master</span>
                    </div>
                    <p className="text-secondary text-sm">Restaure registros que foram marcados como excluídos (Soft Delete).</p>
                </div>
                <div className="flex items-center gap-2">
                    {selectedIds.length > 0 && (
                        <button
                            onClick={handleRestoreSelected}
                            disabled={restoring}
                            className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-bold transition-all shadow-lg animate-in fade-in zoom-in duration-200"
                        >
                            <RotateCcw size={18} className={restoring ? "animate-spin" : ""} />
                            Restaurar Selecionados ({selectedIds.length})
                        </button>
                    )}
                    <button
                        onClick={loadData}
                        className="p-2 bg-surface text-secondary hover:text-foreground rounded border border-border transition-colors uppercase text-[10px] font-bold flex items-center gap-2 px-3"
                        title="Atualizar Lixeira"
                    >
                        <RotateCcw size={14} />
                        Sincronizar
                    </button>
                </div>
            </div>

            <div className="flex gap-4 border-b border-border">
                <button
                    onClick={() => setActiveTab('personnel')}
                    className={`flex items-center gap-2 px-6 py-4 text-sm font-bold uppercase tracking-wider transition-all border-b-2 ${activeTab === 'personnel' ? 'border-primary text-primary bg-primary/5' : 'border-transparent text-secondary hover:text-foreground hover:bg-surface/50'}`}
                >
                    <Users size={16} />
                    Policiais Excluídos
                    <span className="bg-elevated text-foreground px-2 py-0.5 rounded-full text-[10px]">{deletedPersonnel.length}</span>
                </button>
                <button
                    onClick={() => setActiveTab('vehicles')}
                    className={`flex items-center gap-2 px-6 py-4 text-sm font-bold uppercase tracking-wider transition-all border-b-2 ${activeTab === 'vehicles' ? 'border-primary text-primary bg-primary/5' : 'border-transparent text-secondary hover:text-foreground hover:bg-surface/50'}`}
                >
                    <Truck size={16} />
                    Viaturas Excluídas
                    <span className="bg-elevated text-foreground px-2 py-0.5 rounded-full text-[10px]">{deletedVehicles.length}</span>
                </button>
            </div>

            <div className="bg-sidebar border border-border/50 rounded-xl overflow-hidden shadow-2xl">
                {activeTab === 'personnel' && (
                    <div>
                        {deletedPersonnel.length === 0 ? (
                            <div className="p-12 text-center text-secondary">
                                <ShieldAlert size={48} className="mx-auto mb-4 opacity-20" />
                                <p>A lixeira de policiais está vazia.</p>
                            </div>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="bg-sidebar text-secondary uppercase text-[10px] font-bold tracking-widest">
                                    <tr>
                                        <th className="px-4 py-3 text-left w-10">
                                            <input 
                                                type="checkbox" 
                                                className="rounded border-border bg-surface text-primary focus:ring-primary"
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
                                <tbody className="divide-y divide-border/20">
                                    {deletedPersonnel.map(person => (
                                        <tr key={person.id} className={cn("hover:bg-surface-hover transition-colors", selectedIds.includes(person.id) && "bg-primary/5")}>
                                            <td className="px-4 py-3">
                                                <input 
                                                    type="checkbox" 
                                                    className="rounded border-border bg-surface text-primary focus:ring-primary"
                                                    checked={selectedIds.includes(person.id)}
                                                    onChange={() => toggleSelectItem(person.id)}
                                                />
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-bold text-foreground opacity-60 line-through decoration-red-500/50">{person.rank} {person.war_name}</div>
                                                <div className="text-[10px] text-secondary">{person.full_name}</div>
                                            </td>
                                            <td className="px-4 py-3 text-secondary">{person.id_number}</td>
                                            <td className="px-4 py-3 text-secondary">{person.role || '-'}</td>
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    onClick={() => handleRestorePersonnel(person.id)}
                                                    className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded border border-primary/30 text-xs font-bold transition-colors"
                                                >
                                                    <RotateCcw size={14} />
                                                    Restaurar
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
                    <div>
                        {deletedVehicles.length === 0 ? (
                            <div className="p-12 text-center text-secondary">
                                <Truck size={48} className="mx-auto mb-4 opacity-20" />
                                <p>A lixeira de viaturas está vazia.</p>
                            </div>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="bg-sidebar text-secondary uppercase text-[10px] font-bold tracking-widest">
                                    <tr>
                                        <th className="px-4 py-3 text-left w-10">
                                            <input 
                                                type="checkbox" 
                                                className="rounded border-border bg-surface text-primary focus:ring-primary"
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
                                <tbody className="divide-y divide-border/20">
                                    {deletedVehicles.map(vehicle => (
                                        <tr key={vehicle.id} className={cn("hover:bg-surface-hover transition-colors", selectedIds.includes(vehicle.id) && "bg-primary/5")}>
                                            <td className="px-4 py-3">
                                                <input 
                                                    type="checkbox" 
                                                    className="rounded border-border bg-surface text-primary focus:ring-primary"
                                                    checked={selectedIds.includes(vehicle.id)}
                                                    onChange={() => toggleSelectItem(vehicle.id)}
                                                />
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-bold text-foreground opacity-60 line-through decoration-red-500/50">{vehicle.prefix}</div>
                                                <div className="text-[10px] text-secondary">{vehicle.plate}</div>
                                            </td>
                                            <td className="px-4 py-3 text-secondary">{vehicle.model} ({vehicle.brand})</td>
                                            <td className="px-4 py-3 text-secondary">{vehicle.status}</td>
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    onClick={() => handleRestoreVehicle(vehicle.id)}
                                                    className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded border border-primary/30 text-xs font-bold transition-colors"
                                                >
                                                    <RotateCcw size={14} />
                                                    Restaurar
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

            <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl flex items-start gap-4">
                <AlertTriangle className="text-amber-500 mt-0.5 shrink-0" size={20} />
                <div className="text-sm text-amber-500/90">
                    <strong>Atenção:</strong> Restaurações podem causar inconsistências caso o policial restaurado esteja vinculado a escalas de meses anteriores que já foram fechadas. Utilize com cautela e revise os relatórios após a operação.
                </div>
            </div>
        </div>
    );
};
