import React, { useState, useMemo, useEffect } from 'react';
import { Person, ShiftType, MonthlyRoster, DiariaType } from '../../types'; // Correct import path assuming index.ts in types/
import { Calendar, Users, Briefcase, ChevronLeft, ChevronRight, Shield, ShieldAlert, Car, MapPin } from 'lucide-react';
import { cn } from '../../lib/utils'; // Assuming this utility exists based on other files

interface ForceMapViewProps {
    personnel: Person[];
    schedules: Record<string, string>; // PJES Schedules
    loadSchedules: () => void; // Função para forçar carregamento
    diariaSchedules: { diarias: Record<string, string> }; // Diaria Schedules
    activeRoster: MonthlyRoster | null; // Ordinary Roster
    shiftTypes: ShiftType[];
    diariaData: { diarias: any[], diariaTypes: DiariaType[] };
    currentMonth: string;
}

// Helper to expand days string "1, 5, 9" -> [1, 5, 9]
const parseDays = (daysStr: string): number[] => {
    if (!daysStr) return [];
    return daysStr.split(',').map(d => parseInt(d.trim())).filter(d => !isNaN(d));
};

export const ForceMapView = ({
    personnel,
    schedules,
    loadSchedules,
    diariaSchedules,
    activeRoster,
    shiftTypes,
    diariaData,
    currentMonth
}: ForceMapViewProps) => {

    // --- State: Date Selection ---
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());

    // --- Helpers ---
    const formatDate = (date: Date) => {
        return date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
    };

    const getPersonnelById = (id: string | null) => {
        if (!id) return null;
        return personnel.find(p => p.id === id);
    };

    // Sync date with valid month
    useEffect(() => {
        const [year, month] = currentMonth.split('-').map(Number);
        const today = new Date();
        const currentYear = today.getFullYear();
        const currentMonthIdx = today.getMonth() + 1;

        if (year === currentYear && month === currentMonthIdx) {
            setSelectedDate(today);
        } else {
            setSelectedDate(new Date(year, month - 1, 1));
        }
    }, [currentMonth]);



    // REMOVIDO: Causava race condition
    // O carregamento já acontece automaticamente no useSchedules hook
    // useEffect(() => {
    //     console.log("🗺️ [ForceMapView] Montado - Forçando carregamento de PJES...");
    //     loadSchedules();
    // }, []);

    // --- Data Processing: Ordinary Scale ---
    const ordinaryUnits = useMemo(() => {
        if (!activeRoster) return [];

        const units: any[] = [];
        const dayOfMonth = selectedDate.getDate();
        const monthOfSelection = selectedDate.getMonth() + 1;
        const yearOfSelection = selectedDate.getFullYear();

        // Ensure we are looking at the correct roster month
        const [rosterYear, rosterMonth] = currentMonth.split('-').map(Number);
        if (monthOfSelection !== rosterMonth || yearOfSelection !== rosterYear) return [];

        activeRoster.services.forEach(service => {
            // Filter out EXPEDIENTE as per user request
            if (service.type === 'EXPEDIENTE') return;

            // Find lines active on this day
            service.roster_lines.forEach(line => {
                const days = parseDays(line.days);
                if (days.includes(dayOfMonth)) {
                    // This line is active!
                    // Group assignments by "Unit" concept? 
                    // Actually, typical roster lines in this app seem to group by Service Block (e.g. "GATI", "GT 1111")
                    // and calculate assignments.

                    const activeAssignments = line.assignments.filter(a => a.personnel_id);

                    if (activeAssignments.length > 0) {
                        units.push({
                            id: line.id,
                            name: service.title, // e.g., GT 1111 - ALFA
                            type: service.type,  // OPERACIONAL, EXPEDIENTE, OFICIAIS
                            shift_time: service.shift_time,
                            members: activeAssignments.map(a => {
                                const p = getPersonnelById(a.personnel_id);
                                return {
                                    id: a.personnel_id, // Already string in local types? 
                                    name: p?.war_name || 'Desconhecido',
                                    rank: p?.rank || '',
                                    role: a.role, // CMD, MOT, PAT
                                    is_driver: p?.is_driver
                                };
                            })
                        });
                    }
                }
            });
        });

        return units;
    }, [activeRoster, selectedDate, currentMonth, personnel]);

    // --- Data Processing: PJES & Diarias ---
    const extraUnits = useMemo(() => {
        const units: any[] = [];
        const dayOfMonth = selectedDate.getDate();
        const monthOfSelection = selectedDate.getMonth() + 1;
        const yearOfSelection = selectedDate.getFullYear();

        // Ensure we are looking at the correct roster month
        const [rosterYear, rosterMonth] = currentMonth.split('-').map(Number);
        if (monthOfSelection !== rosterMonth || yearOfSelection !== rosterYear) return [];

        // Don't process if schedules is still empty (initial load)
        if (Object.keys(schedules).length === 0) {
            return [];
        }

        // Check PJES Schedules
        // Keys format: "personnelID-day" e.g. "123-15"
        // Value: Shift Abbreviation e.g. "PJES 6H"

        // Find all personnel for this day
        const pjesEntries: any[] = [];
        const allKeys = Object.keys(schedules);

        // Filter only keys for the correct day
        const dayKeys = allKeys.filter(k => {
            const parts = k.split('-');
            const dayStr = parts[parts.length - 1];
            return parseInt(dayStr || '0') === dayOfMonth;
        });

        // Process only keys for the correct day
        dayKeys.forEach((key) => {
            const shiftAbbr = schedules[key];
            const parts = key.split('-');
            parts.pop(); // Remove day
            const pId = parts.join('-');

            // Find Shift Type details
            const shiftType = shiftTypes.find(st => st.abbreviation === shiftAbbr);

            if (shiftType) {
                pjesEntries.push({
                    personnelId: pId,
                    shiftType: shiftType
                });
            }
        });

        // Group PJES by Modalidade (Shift Type)
        // e.g. All "PJES GATI" together
        const groupedPjes = pjesEntries.reduce((acc, entry) => {
            const key = entry.shiftType.name;
            if (!acc[key]) acc[key] = { name: key, type: 'PJES', time: `${entry.shiftType.start_time} - ${entry.shiftType.end_time}`, members: [] };

            const p = getPersonnelById(entry.personnelId);
            if (p) {
                // Role Inference for PJES
                let role = 'VOLUNTÁRIO';

                // If this shift type requires driver logic
                if (entry.shiftType.requires_driver === 1 || Boolean(entry.shiftType.requires_driver)) {
                    // Check context of this specific GROUP (entry.shiftType.name)
                    // But we are reducing one by one. Logic is trickier here because we need the full group to decide CMT.
                    // A simple heuristic: If user is driver -> MOT. If Rank is high -> CMD?
                    // Better: Post-process the group to assign roles, OR generic logic:

                    if (p.is_driver === 1 || Boolean(p.is_driver)) {
                        role = 'MOTORISTA';
                    } else {
                        // We can't easily know who is CMT here without seeing the whole sorted group.
                        // But we can default to 'PATRULHEIRO' and let proper sorting happen, 
                        // or just keep 'VOLUNTÁRIO' if not driver.
                        // User said: "mostrar dados de motorista cMD e patrulheiro"

                        // Let's use 'PATRULHEIRO' for now as generic non-driver in a motorized detail.
                        role = 'PATRULHEIRO';
                    }
                }

                acc[key].members.push({
                    id: p.id,
                    name: p.war_name,
                    rank: p.rank,
                    role: role,
                    is_driver: p.is_driver
                });
            }
            return acc;
        }, {} as Record<string, any>);

        units.push(...Object.values(groupedPjes).map((group: any) => {
            // Post-process members to refine roles (CMT vs PAT)
            // Sort by Rank Weight (assuming getRankWeight exists or basic logic)
            // For now, first in list (closest to top) is CMT if no other logic

            // Note: If we really want accurate CMT, we should sort members here.
            // But we don't have getRankWeight imported in this scope easily without refactoring imports or duplicating.
            // Let's leave as is for 'PATRULHEIRO' vs 'MOTORISTA' for now, 
            // OR simple check if 'MOTORISTA' exists, assign 'COMANDANTE' to first 'PATRULHEIRO'.

            const drivers = group.members.filter((m: any) => m.role === 'MOTORISTA');
            if (drivers.length > 0) {
                let cmtAssigned = false;
                group.members = group.members.map((m: any) => {
                    if (m.role === 'PATRULHEIRO' && !cmtAssigned) {
                        cmtAssigned = true;
                        return { ...m, role: 'COMANDANTE' };
                    }
                    return m;
                });
            }
            return group;
        }));

        const diariaEntries: any[] = [];
        if (diariaSchedules && diariaSchedules.diarias) {
            Object.entries(diariaSchedules.diarias).forEach(([key, typeId]) => {
                const parts = key.split('-');
                const dayStr = parts.pop();
                const pId = parts.join('-');

                if (parseInt(dayStr || '0') === dayOfMonth) {
                    const diariaType = diariaData.diariaTypes.find(dt => dt.id === typeId);
                    if (diariaType) {
                        diariaEntries.push({
                            personnelId: pId,
                            diariaType: diariaType
                        });
                    }
                }
            });
        }

        const groupedDiarias = diariaEntries.reduce((acc, entry) => {
            const key = entry.diariaType.name;
            const typeTime = entry.diariaType.start_time && entry.diariaType.end_time
                ? `${entry.diariaType.start_time} - ${entry.diariaType.end_time}`
                : 'Variável';

            if (!acc[key]) acc[key] = { name: key, type: 'DIÁRIA', time: typeTime, members: [] };

            const p = getPersonnelById(entry.personnelId);
            if (p) {
                // Role Inference for DIÁRIAS
                let role = 'VOLUNTÁRIO';

                // Check if Diaria Type requires driver logic
                if (entry.diariaType.requires_driver === 1 || Boolean(entry.diariaType.requires_driver)) {
                    if (p.is_driver === 1 || Boolean(p.is_driver)) {
                        role = 'MOTORISTA';
                    } else {
                        role = 'PATRULHEIRO';
                    }
                }

                acc[key].members.push({
                    id: p.id,
                    name: p.war_name,
                    rank: p.rank,
                    role: role,
                    is_driver: p.is_driver
                });
            }
            return acc;
        }, {} as Record<string, any>);

        units.push(...Object.values(groupedDiarias).map((group: any) => {
            // Post-process members to refine roles (CMT vs PAT) for Diarias
            const drivers = group.members.filter((m: any) => m.role === 'MOTORISTA');
            if (drivers.length > 0) {
                let cmtAssigned = false;
                group.members = group.members.map((m: any) => {
                    if (m.role === 'PATRULHEIRO' && !cmtAssigned) {
                        cmtAssigned = true;
                        return { ...m, role: 'COMANDANTE' };
                    }
                    return m;
                });
            }
            return group;
        }));

        return units;

    }, [schedules, diariaSchedules, selectedDate, shiftTypes, diariaData, personnel, currentMonth]);

    // --- Stats ---
    const totalEffectives = useMemo(() => {
        const ord = ordinaryUnits.reduce((acc, u) => acc + u.members.length, 0);
        const ext = extraUnits.reduce((acc, u) => acc + u.members.length, 0);
        return ord + ext;
    }, [ordinaryUnits, extraUnits]);

    return (
        <div className="flex flex-col h-full space-y-6 animate-fade-in p-2">

            {/* Header / Date Selector */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-[#2a2d2e] p-4 rounded-xl border border-border shadow-md">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-primary/20 rounded-full text-primary">
                        <MapPin size={24} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-white uppercase tracking-wider">Mapa de Força</h2>
                        <p className="text-secondary text-sm">Dashboard Operacional Diário</p>
                    </div>
                </div>

                <div className="flex items-center gap-2 bg-[#1e1e1e] p-1 rounded-lg border border-border">
                    <button
                        onClick={() => {
                            const d = new Date(selectedDate);
                            d.setDate(d.getDate() - 1);
                            setSelectedDate(d);
                        }}
                        className="p-2 hover:bg-surface rounded text-secondary hover:text-white transition-colors"
                    >
                        <ChevronLeft size={20} />
                    </button>

                    <div className="px-6 flex flex-col items-center min-w-[200px]">
                        <span className="text-xs font-bold text-primary uppercase">VISUALIZANDO</span>
                        <span className="text-sm font-bold text-white uppercase whitespace-nowrap">{formatDate(selectedDate)}</span>
                    </div>

                    <button
                        onClick={() => {
                            const d = new Date(selectedDate);
                            d.setDate(d.getDate() + 1);
                            setSelectedDate(d);
                        }}
                        className="p-2 hover:bg-surface rounded text-secondary hover:text-white transition-colors"
                    >
                        <ChevronRight size={20} />
                    </button>
                </div>

                <div className="flex items-center gap-6 px-4">
                    <div className="text-center">
                        <div className="text-2xl font-black text-white">{totalEffectives}</div>
                        <div className="text-[10px] font-bold text-secondary uppercase tracking-wider">Efetivo Total</div>
                    </div>
                    <div className="h-8 w-px bg-border"></div>
                    <div className="text-center">
                        <div className="text-2xl font-black text-blue-400">{ordinaryUnits.length + extraUnits.length}</div>
                        <div className="text-[10px] font-bold text-secondary uppercase tracking-wider">Guarnições</div>
                    </div>
                </div>
            </div>

            {/* Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 overflow-y-auto">

                {/* Left Column: ORDINARY */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-border pb-2">
                        <Shield className="text-blue-500" size={18} />
                        <h3 className="font-bold text-white uppercase tracking-wider text-sm">Policiamento Ordinário</h3>
                        <span className="bg-blue-500/20 text-blue-400 text-[10px] font-bold px-2 py-0.5 rounded-full ml-auto">{ordinaryUnits.length} GUARN</span>
                    </div>

                    <div className="space-y-3">
                        {ordinaryUnits.length === 0 ? (
                            <div className="p-8 text-center border border-dashed border-border rounded-lg text-secondary opacity-50 text-sm">No effective for this category today.</div>
                        ) : ordinaryUnits.map((unit, idx) => (
                            <UnitCard key={idx} unit={unit} variant="ordinary" />
                        ))}
                    </div>
                </div>

                {/* Right Column: EXTRA / PJES */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-border pb-2">
                        <ShieldAlert className="text-purple-500" size={18} />
                        <h3 className="font-bold text-white uppercase tracking-wider text-sm">Reforço Operacional (PJES/Diárias)</h3>
                        <span className="bg-purple-500/20 text-purple-400 text-[10px] font-bold px-2 py-0.5 rounded-full ml-auto">{extraUnits.length} GUARN</span>
                    </div>

                    <div className="space-y-3">
                        {extraUnits.length === 0 ? (
                            <div className="p-8 text-center border border-dashed border-border rounded-lg text-secondary opacity-50 text-sm">No extra effective scheduled.</div>
                        ) : extraUnits.map((unit, idx) => (
                            <UnitCard key={idx} unit={unit} variant="extra" />
                        ))}
                    </div>
                </div>
            </div>

        </div>
    );
};

// --- Sub-Component: Unit Card ---
const UnitCard = ({ unit, variant }: { unit: any, variant: 'ordinary' | 'extra' }) => {
    const isOrd = variant === 'ordinary';

    return (
        <div className={cn(
            "rounded-lg overflow-hidden border shadow-sm transition-all hover:shadow-md",
            isOrd ? "bg-[#1e1e1e] border-l-4 border-l-blue-500 border-border" : "bg-[#1e1e1e] border-l-4 border-l-purple-500 border-border"
        )}>
            {/* Card Header */}
            <div className="px-4 py-2 bg-surface/50 border-b border-border/50 flex justify-between items-center">
                <div>
                    <h4 className="font-bold text-white text-sm uppercase">{unit.name}</h4>
                    <span className="text-[10px] text-secondary font-mono flex items-center gap-1">
                        <Briefcase size={10} /> {unit.shift_time || unit.time}
                    </span>
                </div>
                {unit.type && (
                    <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded bg-surface border border-border text-secondary">
                        {unit.type}
                    </span>
                )}
            </div>

            {/* Members List */}
            <div className="p-3 space-y-2">
                {unit.members.map((member: any, i: number) => (
                    <div key={i} className="flex items-center justify-between text-xs group">
                        <div className="flex items-center gap-2">
                            <div className={cn(
                                "w-6 h-6 rounded flex items-center justify-center font-bold text-[9px]",
                                member.role === 'CMD' || member.role === 'COMANDANTE' ? "bg-yellow-500/20 text-yellow-500" :
                                    member.role === 'MOT' || member.role === 'MOTORISTA' ? "bg-blue-500/20 text-blue-500" :
                                        "bg-surface text-secondary"
                            )}>
                                {member.role?.substring(0, 3) || 'POL'}
                            </div>
                            <div>
                                <span className="font-bold text-slate-200">{member.rank} {member.name}</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};
