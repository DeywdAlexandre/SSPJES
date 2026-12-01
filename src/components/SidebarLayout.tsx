import type { ReactNode } from 'react';
import { LayoutDashboard, Users, Calendar, FileText, Settings, Menu, List, ChevronRight, ChevronDown, Truck, Car, DollarSign, Map } from 'lucide-react';
import { cn } from '../lib/utils';
import { useState } from 'react';
import { exportAllScalesToExcel } from '../logic/excelExport';
import { FileSpreadsheet, File, LogOut, Shield, Trash2, Activity } from 'lucide-react';
import TabBar from './TabBar';
import { useTabs } from '../context/TabContext';
import { useAuth } from '../context/AuthContext';



export const SidebarLayout = ({
    children,
    activeTab,
    setActiveTab,
    activeFilter,
    setActiveFilter,
    pjesSubTab,
    setPjesSubTab,
    p1SubTab,
    setP1SubTab,
    ssTransSubTab,
    setSSTransSubTab,
    publicationsSubTab,
    setPublicationsSubTab,
    reportsSubTab,
    setReportsSubTab,
    shiftTypes = [],
    schedules = {},
    personnel = [],
    currentMonth = '',
    diariaData = { diariaTypes: [] },
    diariaSchedules = { diarias: {} }
}: any) => {
    const { openTab } = useTabs();
    const { user, roles, logout } = useAuth();
    const menuItems = [
        { id: 'dashboard', label: 'DASHBOARD', icon: <LayoutDashboard size={24} /> },
        { id: 'publications', label: 'PUBLICAÇÕES', icon: <FileText size={24} />, tooltip: 'Publicações e Boletins' },
        { id: 'pjes', label: 'PJES', icon: <Calendar size={24} /> },
        { id: 'personnel', label: 'P1', icon: <Users size={24} />, tooltip: 'P1 - Sessão de Pessoal' },
        { id: 'ss-trans', label: 'SS-TRANS', icon: <Truck size={24} />, tooltip: 'SS-TRANS - Sessão de Transportes' },
        { id: 'force-map', label: 'MAPA DE FORÇA', icon: <Map size={24} />, tooltip: 'Mapa de Força - Dashboard Operacional' },
        { id: 'reports', label: 'RELATÓRIOS', icon: <FileText size={24} /> },
    ];

    if (roles.is_master) {
        menuItems.push({ id: 'master', label: 'ADMIN. MASTER', icon: <Shield size={24} />, tooltip: 'Lixeira, Auditoria e Gerenciamento' });
    }

    return (
        <div className="flex h-screen w-screen overflow-hidden bg-background">
            {/* Activity Bar (Very Narrow) */}
            <div className="w-12 bg-activityBar flex flex-col items-center py-4 gap-4 border-r border-border shrink-0 no-print">
                {menuItems.map((item) => (
                    <button
                        key={item.id}
                        onClick={() => {
                            setActiveTab(item.id);
                            if (item.id === 'dashboard') {
                                openTab({
                                    id: 'dashboard',
                                    type: 'dashboard',
                                    title: 'Visão Geral'
                                });
                            }
                        }}
                        className={cn(
                            "p-2 transition-colors relative group",
                            activeTab === item.id ? "text-white" : "text-secondary hover:text-white"
                        )}
                    >
                        {item.icon}
                        {activeTab === item.id && (
                            <div className="absolute left-0 top-0 bottom-0 w-[2px] bg-primary" />
                        )}
                        <div className="absolute left-14 bg-surface text-white px-2 py-1 rounded text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 shadow-xl border border-border">
                            {item.label}
                        </div>
                    </button>
                ))}
                <div className="mt-auto flex flex-col items-center gap-4 mb-4">
                    <button
                        onClick={logout}
                        className="p-2 transition-colors relative group text-secondary hover:text-red-400"
                    >
                        <LogOut size={24} />
                        <div className="absolute left-14 bg-surface text-white px-2 py-1 rounded text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 shadow-xl border border-border">
                            SAIR (LOGOUT)
                        </div>
                    </button>
                    <button
                        onClick={() => {
                            setActiveTab('settings');
                            openTab({
                                id: 'settings',
                                type: 'settings',
                                title: 'Configurações'
                            });
                        }}
                        className={cn(
                            "p-2 transition-colors relative group",
                            activeTab === 'settings' ? "text-white" : "text-secondary hover:text-white"
                        )}
                    >
                        <Settings size={24} />
                        {activeTab === 'settings' && (
                            <div className="absolute left-0 top-0 bottom-0 w-[2px] bg-primary" />
                        )}
                        <div className="absolute left-14 bg-surface text-white px-2 py-1 rounded text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 shadow-xl border border-border">
                            CONFIGURAÇÕES
                        </div>
                    </button>
                </div>
            </div>

            {/* Sidebar (Explorer View) */}
            <aside className="w-64 bg-sidebar flex flex-col border-r border-border shrink-0 no-print">
                <div className="px-4 py-3 flex items-center justify-between border-b border-border/30">
                    <span className="text-[11px] font-bold tracking-widest text-[#bbbbbb] uppercase">
                        {activeTab === 'dashboard' ? 'EXPLORER' :
                            activeTab === 'personnel' ? 'PECÚLIO / EFETIVO' :
                                activeTab === 'pjes' ? ' GRADE PJES' :
                                    activeTab === 'publications' ? 'CENTRAL DE PUBLICAÇÕES' :
                                        activeTab === 'publications' ? 'CENTRAL DE PUBLICAÇÕES' :
                                            activeTab === 'ss-trans' ? 'SEÇÃO DE TRANSPORTES' :
                                                activeTab === 'force-map' ? 'MAPA DE FORÇA / EFETIVO' :
                                                    activeTab === 'master' ? 'PAINEL MASTER' :
                                                        activeTab === 'settings' ? 'SISTEMA / BACKUP' : 'RELATÓRIOS'}
                    </span>
                    <Menu size={16} className="text-secondary opacity-50" />
                </div>

                <div className="flex-1 overflow-auto">
                    {/* Conteúdo Contextual da Sidebar */}
                    <div className="px-2 py-4">
                        {activeTab === 'personnel' && (
                            <div className="space-y-4">
                                <div>
                                    <div className="flex items-center gap-1 text-[10px] font-bold text-secondary mb-2 px-2 uppercase tracking-tight">
                                        <Users size={12} />
                                        <span>Sessão de Pessoal (P1)</span>
                                    </div>
                                    <div className="space-y-1">
                                        <button
                                            onClick={() => openTab({
                                                id: 'p1-dashboard',
                                                type: 'p1-dashboard',
                                                title: 'P1 Dashboard'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                p1SubTab === 'dashboard' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <LayoutDashboard size={14} />
                                            <span>Dashboard</span>
                                        </button>
                                        <button
                                            onClick={() => openTab({
                                                id: 'p1-peculio',
                                                type: 'p1-peculio',
                                                title: 'Pecúlio (RH)'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                p1SubTab === 'peculio' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <Users size={14} />
                                            <span>Pecúlio (RH)</span>
                                        </button>
                                        <button
                                            onClick={() => openTab({
                                                id: 'p1-vacations',
                                                type: 'p1-vacations',
                                                title: 'Plano de Férias'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                p1SubTab === 'vacations' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <Calendar size={14} />
                                            <span>Plano de Férias</span>
                                        </button>
                                        <button
                                            onClick={() => openTab({
                                                id: 'p1-absences',
                                                type: 'p1-absences',
                                                title: 'Afastados'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                p1SubTab === 'absences' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <Users size={14} />
                                            <span>Afastados</span>
                                        </button>
                                        <button
                                            onClick={() => openTab({
                                                id: 'p1-roster',
                                                type: 'p1-roster',
                                                title: 'Escalas P1'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                p1SubTab === 'scales' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <List size={14} />
                                            <span>Escalas</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'ss-trans' && (
                            <div className="space-y-4 animate-in slide-in-from-left-2 duration-300">
                                <div>
                                    <div className="flex items-center gap-1 text-[10px] font-bold text-secondary mb-2 px-2 uppercase tracking-tight">
                                        <Truck size={12} />
                                        <span>Transportes</span>
                                    </div>
                                    <div className="space-y-1">
                                        <button
                                            onClick={() => openTab({
                                                id: 'drivers',
                                                type: 'drivers',
                                                title: 'Motoristas'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                ssTransSubTab === 'drivers' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <Users size={14} />
                                            <span>Motoristas</span>
                                        </button>
                                        <button
                                            onClick={() => openTab({
                                                id: 'fleet',
                                                type: 'fleet',
                                                title: 'Frota'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                ssTransSubTab === 'fleet' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <Car size={14} />
                                            <span>Frota</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'force-map' && (
                            <div className="space-y-4 animate-in slide-in-from-left-2 duration-300">
                                <div className="p-2 text-xs text-secondary italic">
                                    Visualize o efetivo diário e escalas unificadas neste painel.
                                </div>
                                <button
                                    onClick={() => openTab({
                                        id: 'force-map',
                                        type: 'force-map',
                                        title: 'Mapa de Força'
                                    })}
                                    className="w-full flex items-center gap-2 px-4 py-1.5 text-xs text-white bg-[#37373d] rounded transition-colors"
                                >
                                    <span>Escala Prevista</span>
                                </button>
                                <button className="w-full flex items-center gap-2 px-4 py-1.5 text-xs text-secondary hover:text-white hover:bg-surface/50 rounded transition-colors opacity-50 cursor-not-allowed">
                                    <span>Livro de Serviço (Em Breve)</span>
                                </button>
                            </div>
                        )}

                        {activeTab === 'dashboard' && (
                            <div className="space-y-4">
                                <div className="flex items-center gap-1 text-[10px] font-bold text-secondary mb-2 px-2 uppercase tracking-tight">
                                    <LayoutDashboard size={12} />
                                    <span>Navegação</span>
                                </div>
                                <button
                                    onClick={() => openTab({
                                        id: 'dashboard',
                                        type: 'dashboard',
                                        title: 'Visão Geral'
                                    })}
                                    className="w-full flex items-center gap-2 px-4 py-1.5 text-xs text-white bg-[#37373d]"
                                >
                                    <span>Visão Geral</span>
                                </button>
                                <button
                                    onClick={() => openTab({
                                        id: 'system-alerts',
                                        type: 'system-alerts',
                                        title: 'Alertas do Sistema'
                                    })}
                                    className="w-full flex items-center gap-2 px-4 py-1.5 text-xs text-secondary hover:text-white"
                                >
                                    <span>Alertas do Sistema</span>
                                </button>
                            </div>
                        )}

                        {activeTab === 'publications' && (
                            <div className="space-y-4 animate-in slide-in-from-left-2 duration-300">
                                <div>
                                    <div className="flex items-center gap-1 text-[10px] font-bold text-secondary mb-2 px-2 uppercase tracking-tight">
                                        <FileText size={12} />
                                        <span>Publicações P1</span>
                                    </div>
                                    <div className="space-y-1">
                                        <button
                                            onClick={() => openTab({
                                                id: 'p1-public-scales',
                                                type: 'p1-public-scales',
                                                title: 'Escalas Publicadas'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                publicationsSubTab === 'scales' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <Calendar size={14} />
                                            <span>Escalas</span>
                                        </button>
                                        <button
                                            onClick={() => openTab({
                                                id: 'boletim',
                                                type: 'boletim',
                                                title: 'Boletins Internos'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                publicationsSubTab === 'bulletins' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <FileText size={14} />
                                            <span>Boletins Internos</span>
                                        </button>

                                        <div className="pt-2">
                                            <button
                                                onClick={() => openTab({
                                                    id: 'report-settings',
                                                    type: 'report-settings',
                                                    title: 'Modelos / Config.'
                                                })}
                                                className={cn(
                                                    "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors border border-border/20",
                                                    publicationsSubTab === 'settings' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                                )}
                                            >
                                                <Settings size={14} />
                                                <span>Modelos / Config.</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'pjes' && (
                            <div className="space-y-4">
                                <div>
                                    <div className="flex items-center gap-1 text-[10px] font-bold text-secondary mb-2 px-2 uppercase tracking-tight">
                                        <Calendar size={12} />
                                        <span>Submenus PJES</span>
                                    </div>
                                    <div className="space-y-1">
                                        <button
                                            onClick={() => openTab({
                                                id: 'pjes-grade',
                                                type: 'pjes-grade',
                                                title: 'Grade PJES'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-4 py-1.5 text-xs transition-colors",
                                                pjesSubTab === 'grade' ? "text-white bg-[#37373d]" : "text-secondary hover:text-white"
                                            )}
                                        >
                                            <span>Grade PJES</span>
                                        </button>
                                        <button
                                            onClick={() => openTab({
                                                id: 'pjes-volunteers',
                                                type: 'pjes-volunteers',
                                                title: 'Voluntários (Aptidão)'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-4 py-1.5 text-xs transition-colors",
                                                pjesSubTab === 'volunteers' ? "text-white bg-[#37373d]" : "text-secondary hover:text-white"
                                            )}
                                        >
                                            <span>Voluntários (Aptidão)</span>
                                        </button>

                                        <button
                                            onClick={() => openTab({
                                                id: 'pjes-modalities',
                                                type: 'pjes-modalities',
                                                title: 'Modalidades (Regras)'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-4 py-1.5 text-xs transition-colors",
                                                pjesSubTab === 'modalities' ? "text-white bg-[#37373d]" : "text-secondary hover:text-white"
                                            )}
                                        >
                                            <span>Modalidades (Regras)</span>
                                        </button>

                                        <button
                                            onClick={() => openTab({
                                                id: 'pjes-rules',
                                                type: 'pjes-rules',
                                                title: 'Regras de Escalamento'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-4 py-1.5 text-xs transition-colors",
                                                pjesSubTab === 'rules' ? "text-white bg-[#37373d]" : "text-secondary hover:text-white"
                                            )}
                                        >
                                            <span>Regras de Escalamento</span>
                                        </button>

                                        <button
                                            onClick={() => openTab({
                                                id: 'pjes-compliance',
                                                type: 'pjes-compliance',
                                                title: 'Conferência de Cotas'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-4 py-1.5 text-xs transition-colors",
                                                pjesSubTab === 'compliance' ? "text-white bg-[#37373d]" : "text-secondary hover:text-white"
                                            )}
                                        >
                                            <FileText size={14} className="text-primary" />
                                            <span>Conferência de Cotas</span>
                                        </button>

                                        {/* Novo Submenu Dinâmico: Escalas */}
                                        <div className="pt-2">
                                            <button
                                                className="w-full flex items-center justify-between px-4 py-2 text-[10px] font-bold text-secondary/60 uppercase tracking-widest hover:text-secondary group transition-colors"
                                            >
                                                <span>Escalas (Relatórios)</span>
                                            </button>
                                            <div className="space-y-1 mt-1">
                                                {shiftTypes
                                                    .filter((st: any) => {
                                                        // Só mostrar shift types que têm escalas lançadas
                                                        return Object.values(schedules).some(v => v === st.abbreviation);
                                                    })
                                                    .map((st: any) => (
                                                        <button
                                                            key={st.id}
                                                            onClick={() => openTab({
                                                                id: `pjes-report-${st.id}`,
                                                                type: 'pjes-report',
                                                                title: st.name,
                                                                data: { shiftTypeId: st.id }
                                                            })}
                                                            className={cn(
                                                                "w-full flex items-center gap-2 px-6 py-1.5 text-[11px] transition-colors",
                                                                pjesSubTab === `scale-output:${st.id}` ? "text-white bg-[#1e1e1e] border-l-2 border-primary" : "text-secondary hover:text-white"
                                                            )}
                                                        >
                                                            <FileText size={12} />
                                                            <span>{st.name}</span>
                                                        </button>
                                                    ))}
                                                {shiftTypes.length > 0 && !Object.values(schedules).some(v => v !== "") && (
                                                    <p className="px-6 py-2 text-[10px] text-secondary/40 italic">Nenhuma escala lançada na grade.</p>
                                                )}
                                            </div>
                                        </div>

                                        {/* Novo Submenu Dinâmico: Diárias */}
                                        <div className="pt-2">
                                            <button
                                                className="w-full flex items-center justify-between px-4 py-2 text-[10px] font-bold text-amber-500/60 uppercase tracking-widest hover:text-amber-500 group transition-colors"
                                            >
                                                <span>Diárias (Relatórios)</span>
                                            </button>
                                            <div className="space-y-1 mt-1">
                                                {diariaData.diariaTypes
                                                    .filter((dt: any) => {
                                                        // Só mostrar diaria types que têm escalas lançadas
                                                        return Object.values(diariaSchedules.diarias).some(v => v === dt.id);
                                                    })
                                                    .map((dt: any) => (
                                                        <button
                                                            key={dt.id}
                                                            onClick={() => openTab({
                                                                id: `diaria-report-${dt.id}`,
                                                                type: 'diaria-report',
                                                                title: dt.name,
                                                                data: { diariaTypeId: dt.id }
                                                            })}
                                                            className={cn(
                                                                "w-full flex items-center gap-2 px-6 py-1.5 text-[11px] transition-colors",
                                                                pjesSubTab === `scale-output:DIARIA:${dt.id}` ? "text-white bg-[#1e1e1e] border-l-2 border-amber-500" : "text-secondary hover:text-white"
                                                            )}
                                                        >
                                                            <FileText size={12} className="text-amber-500/70" />
                                                            <span>{dt.name}</span>
                                                        </button>
                                                    ))}
                                                {diariaData.diariaTypes.length > 0 && !Object.values(diariaSchedules.diarias).some(v => v !== "") && (
                                                    <p className="px-6 py-2 text-[10px] text-secondary/40 italic">Nenhuma diária lançada na grade.</p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'master' && (
                            <div className="space-y-4 animate-in slide-in-from-left-2 duration-300">
                                <div className="p-2 text-xs text-secondary italic">
                                    Acesso restrito. Funções sensíveis de recuperação e auditoria.
                                </div>
                                <div className="space-y-1">
                                    <button
                                        onClick={() => openTab({
                                            id: 'master-trash',
                                            type: 'master-trash',
                                            title: 'Lixeira do Sistema'
                                        })}
                                        className="w-full flex items-center gap-2 px-4 py-1.5 text-xs text-secondary hover:text-white hover:bg-surface/50 rounded transition-colors"
                                    >
                                        <Trash2 size={14} className="text-red-400" />
                                        <span>Lixeira do Sistema</span>
                                    </button>
                                    <button
                                        onClick={() => openTab({
                                            id: 'master-audit',
                                            type: 'master-audit',
                                            title: 'Auditoria de Logs'
                                        })}
                                        className="w-full flex items-center gap-2 px-4 py-1.5 text-xs text-secondary hover:text-white hover:bg-surface/50 rounded transition-colors"
                                    >
                                        <Activity size={14} className="text-primary" />
                                        <span>Auditoria de Logs</span>
                                    </button>
                                    <button
                                        onClick={() => openTab({
                                            id: 'master-users',
                                            type: 'master-users',
                                            title: 'Gerenciar Usuários'
                                        })}
                                        className="w-full flex items-center gap-2 px-4 py-1.5 text-xs text-secondary hover:text-white hover:bg-surface/50 rounded transition-colors"
                                    >
                                        <Users size={14} className="text-blue-400" />
                                        <span>Gerenciar Usuários</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {activeTab === 'settings' && (
                            <div className="space-y-4">
                                <div className="flex items-center gap-1 text-[10px] font-bold text-secondary mb-2 px-2 uppercase tracking-tight">
                                    <Settings size={12} />
                                    <span>Configurações</span>
                                </div>
                                <button
                                    onClick={() => openTab({
                                        id: 'settings',
                                        type: 'settings',
                                        title: 'Configurações'
                                    })}
                                    className="w-full flex items-center gap-2 px-4 py-1.5 text-xs text-white bg-[#37373d] rounded transition-colors"
                                >
                                    <span>Backup de Dados</span>
                                </button>
                                <button className="w-full flex items-center gap-2 px-4 py-1.5 text-xs text-secondary hover:text-white hover:bg-surface/50 rounded transition-colors opacity-50 cursor-not-allowed">
                                    <span>Aparência</span>
                                </button>
                            </div>
                        )}

                        {activeTab === 'reports' && (
                            <div className="space-y-4 animate-in slide-in-from-left-2 duration-300">
                                <div>
                                    <div className="flex items-center gap-1 text-[10px] font-bold text-secondary mb-2 px-2 uppercase tracking-tight">
                                        <FileText size={12} />
                                        <span>Relatórios e Finanças</span>
                                    </div>
                                    <div className="space-y-1">
                                        <button
                                            onClick={() => openTab({
                                                id: 'general-reports',
                                                type: 'general-reports',
                                                title: 'Relatórios Gerais'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                reportsSubTab === 'general' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <FileText size={14} />
                                            <span>Relatórios Gerais</span>
                                        </button>
                                        <button
                                            onClick={() => openTab({
                                                id: 'financial',
                                                type: 'financial',
                                                title: 'Financeiro'
                                            })}
                                            className={cn(
                                                "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                                                reportsSubTab === 'financial' ? "bg-[#37373d] text-white" : "text-secondary hover:text-white hover:bg-surface/50"
                                            )}
                                        >
                                            <DollarSign size={14} />
                                            <span>Financeiro</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </aside>

            {/* Main Content (Editor Area) */}
            <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-background">
                <TabBar />
                <div className="flex-1 overflow-auto p-6">
                    {children}
                </div>
            </main>
        </div>
    );
};
