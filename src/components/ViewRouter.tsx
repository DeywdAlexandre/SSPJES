import React, { Suspense, lazy } from 'react';
import { Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getFirstAllowedTab } from '../lib/permissions';

const DashboardView = lazy(() => import('./views/DashboardView').then((m) => ({ default: m.DashboardView })));
const SystemAlertsView = lazy(() => import('./views/SystemAlertsView').then((m) => ({ default: m.SystemAlertsView })));
const PersonnelView = lazy(() => import('./views/PersonnelView').then((m) => ({ default: m.PersonnelView })));
const P1DashboardView = lazy(() => import('./views/P1DashboardView').then((m) => ({ default: m.P1DashboardView })));
const PjesGradeView = lazy(() => import('./views/PjesGradeView').then((m) => ({ default: m.PjesGradeView })));
const PjesCentralView = lazy(() => import('./views/PjesCentralView').then((m) => ({ default: m.PjesCentralView })));
const PjesVolunteersView = lazy(() => import('./views/PjesVolunteersView').then((m) => ({ default: m.PjesVolunteersView })));
const PjesPermutasView = lazy(() => import('./views/PjesPermutasView').then((m) => ({ default: m.PjesPermutasView })));
const PjesExternalPersonnelView = lazy(() => import('./views/PjesExternalPersonnelView').then((m) => ({ default: m.PjesExternalPersonnelView })));
const PjesModalitiesView = lazy(() => import('./views/PjesModalitiesView').then((m) => ({ default: m.PjesModalitiesView })));
const PjesSchedulingRulesView = lazy(() => import('./views/PjesSchedulingRulesView').then((m) => ({ default: m.PjesSchedulingRulesView })));
const PjesScaleOutputView = lazy(() => import('./views/PjesScaleOutputView').then((m) => ({ default: m.PjesScaleOutputView })));
const PjesComplianceView = lazy(() => import('./views/PjesComplianceView').then((m) => ({ default: m.PjesComplianceView })));
const P1ScalePublicView = lazy(() => import('./views/P1ScalePublicView').then((m) => ({ default: m.P1ScalePublicView })));
const OrdinaryScheduleView = lazy(() => import('./views/OrdinaryScheduleView').then((m) => ({ default: m.OrdinaryScheduleView })));
const VacationPlanView = lazy(() => import('./views/VacationPlanView').then((m) => ({ default: m.VacationPlanView })));
const AbsenceManagementView = lazy(() => import('./views/AbsenceManagementView').then((m) => ({ default: m.AbsenceManagementView })));
const SSTransDriversView = lazy(() => import('./views/SSTransDriversView').then((m) => ({ default: m.SSTransDriversView })));
const SSTransFleetView = lazy(() => import('./views/SSTransFleetView').then((m) => ({ default: m.SSTransFleetView })));
const SettingsView = lazy(() => import('./views/SettingsView').then((m) => ({ default: m.SettingsView })));
const ReportSettingsView = lazy(() => import('./views/ReportSettingsView').then((m) => ({ default: m.ReportSettingsView })));
const BoletimManagementView = lazy(() => import('./views/BoletimManagementView').then((m) => ({ default: m.BoletimManagementView })));
const FinancialReportView = lazy(() => import('./views/FinancialReportView').then((m) => ({ default: m.FinancialReportView })));
const GeneralReportsView = lazy(() => import('./views/GeneralReportsView').then((m) => ({ default: m.GeneralReportsView })));
const ForceMapView = lazy(() => import('./views/ForceMapView').then((m) => ({ default: m.ForceMapView })));
const MasterTrashView = lazy(() => import('./views/MasterTrashView').then((m) => ({ default: m.MasterTrashView })));
const MasterAuditView = lazy(() => import('./views/MasterAuditView').then((m) => ({ default: m.MasterAuditView })));
const MasterUsersView = lazy(() => import('./views/MasterUsersView').then((m) => ({ default: m.MasterUsersView })));
const MasterMcpView = lazy(() => import('./views/MasterMcpView').then((m) => ({ default: m.MasterMcpView })));

const ViewLoadingFallback = () => (
    <div className="flex items-center justify-center min-h-[340px]">
        <div className="flex flex-col items-center gap-3 text-secondary">
            <div className="w-7 h-7 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <span className="text-xs font-medium">Carregando módulo...</span>
        </div>
    </div>
);

interface ViewRouterProps {
    activeTab: string;
    p1SubTab: string;
    pjesSubTab: string;
    ssTransSubTab: string;
    publicationsSubTab: string;
    reportsSubTab: string;
    scaleType: 'OPERACIONAL' | 'EXPEDIENTE' | 'OFICIAIS';
    currentMonth: string;
    personnel: any[];
    pjesPersonnel?: any[];
    externalPersonnelMethods?: any;
    filteredPersonnel: any[];
    searchTerm: string;
    setSearchTerm: (term: string) => void;
    vacations: any[];
    absences: any[];
    shiftTypes: any[];
    onReloadShiftTypes?: () => Promise<void>;
    schedules: any;
    loadSchedules: () => void;
    loading: boolean;
    activeRoster: any;
    personnelAssignments: Record<string, string>;
    ordinaryOperationalDays: Record<string, number[]>;
    ordinaryOfficeServices: Record<string, any>;
    handleNavigate: (tab: string, subTab?: string) => void;
    handleUpdatePerson: any;
    handleAddPerson: any;
    handleSavePerson: any;
    handleDeletePerson: any;
    handleAddVacation: any;
    handleRemoveVacation: any;
    handleAddAbsence: any;
    handleUpdateAbsence: any;
    handleRemoveAbsence: any;
    loadAbsences: any;
    handleUpdateSchedule: any;
    handleDeleteShiftType: any;
    handleUpdateShiftRules: any;
    setEditingShift: any;
    setShowShiftModal: any;
    loadPersonnel: any;
    handleImportPersonnelCSV: any;
    setScaleType: any;
    rosterMethods: any;
    diariaData: any;
    diariaSchedules: any;
    scheduleBlockMethods?: any;
    handleClearMonth: any;
}

import { useTabs } from '../context/TabContext';

export const ViewRouter = ({
    activeTab: legacyActiveTab,
    p1SubTab,
    pjesSubTab,
    ssTransSubTab,
    publicationsSubTab,
    reportsSubTab,
    scaleType,
    currentMonth,
    personnel,
    pjesPersonnel,
    externalPersonnelMethods,
    filteredPersonnel,
    searchTerm,
    setSearchTerm,
    vacations,
    absences,
    shiftTypes,
    onReloadShiftTypes,
    schedules,
    loadSchedules,
    loading,
    activeRoster,
    personnelAssignments,
    ordinaryOperationalDays,
    ordinaryOfficeServices,
    handleNavigate,
    handleUpdatePerson,
    handleAddPerson,
    handleSavePerson,
    handleDeletePerson,
    handleAddVacation,
    handleRemoveVacation,
    handleAddAbsence,
    handleUpdateAbsence,
    handleRemoveAbsence,
    loadAbsences,
    handleUpdateSchedule,
    handleDeleteShiftType,
    handleUpdateShiftRules,
    setEditingShift,
    setShowShiftModal,
    loadPersonnel,
    handleImportPersonnelCSV,
    setScaleType,
    rosterMethods,
    diariaData,
    diariaSchedules,
    scheduleBlockMethods,
    handleClearMonth
}: ViewRouterProps) => {
    const { tabs, activeTabId, openTab, setActiveTab } = useTabs();
    const { user, canViewTabType } = useAuth();
    const activeTabObj = tabs.find(t => t.id === activeTabId);

    // Switch between new tab system and legacy state for migration
    const currentViewType = activeTabObj?.type || legacyActiveTab;

    if (!canViewTabType(currentViewType)) {
        const firstAllowed = getFirstAllowedTab(user);
        return (
            <div className="flex items-center justify-center min-h-[420px] p-6">
                <div className="card-panel max-w-md w-full p-8 text-center space-y-4">
                    <div className="w-14 h-14 rounded-2xl bg-danger/10 text-danger border border-danger/25 flex items-center justify-center mx-auto">
                        <Lock size={26} />
                    </div>
                    <h2 className="text-xl font-bold text-foreground">Acesso Restrito</h2>
                    <p className="text-sm text-secondary leading-relaxed">
                        Seu perfil não possui permissão para visualizar esta aba. Solicite a liberação ao Administrador Master.
                    </p>
                    {firstAllowed && (
                        <button
                            type="button"
                            onClick={() => {
                                setActiveTab(null);
                                handleNavigate(firstAllowed.tabType);
                                openTab({
                                    id: firstAllowed.id,
                                    type: firstAllowed.tabType as any,
                                    title: firstAllowed.title,
                                });
                            }}
                            className="btn-primary px-5 py-2.5 text-sm mx-auto"
                        >
                            Ir para {firstAllowed.title}
                        </button>
                    )}
                </div>
            </div>
        );
    }

    const renderActiveView = () => {
    switch (currentViewType) {
        case "dashboard":
            return (
                <DashboardView
                    personnelCount={personnel.length}
                    personnel={personnel}
                    vacations={vacations}
                    absences={absences}
                    currentMonth={currentMonth}
                    onImportComplete={loadPersonnel}
                    onNavigate={handleNavigate}
                />
            );

        case "system-alerts":
            return (
                <SystemAlertsView
                    personnel={personnel}
                    pjesPersonnel={pjesPersonnel || personnel}
                    vacations={vacations}
                    absences={absences}
                    schedules={schedules}
                    shiftTypes={shiftTypes}
                    diariaData={diariaData}
                    diariaSchedules={diariaSchedules}
                    ordinaryOperationalDays={ordinaryOperationalDays}
                    ordinaryOfficeServices={ordinaryOfficeServices}
                    scheduleBlocks={scheduleBlockMethods?.blocks || {}}
                    currentMonth={currentMonth}
                />
            );

        case "p1-dashboard":
        case "p1":
            return (
                <P1DashboardView
                    personnel={personnel}
                    vacations={vacations}
                    absences={absences}
                    activeRoster={activeRoster}
                    currentMonth={currentMonth}
                />
            );

        case "p1-peculio":
        case "personnel":
        case "rh":
            return (
                <PersonnelView
                    filteredPersonnel={filteredPersonnel}
                    searchTerm={searchTerm}
                    setSearchTerm={setSearchTerm}
                    handleAddPerson={handleAddPerson}
                    handleUpdatePerson={handleUpdatePerson}
                    handleSavePerson={handleSavePerson}
                    handleDeletePerson={handleDeletePerson}
                    vacations={vacations}
                    absences={absences}
                    currentMonth={currentMonth}
                    personnelAssignments={personnelAssignments}
                    onImportCSV={handleImportPersonnelCSV}
                />
            );

        case "p1-vacations":
            return (
                <VacationPlanView
                    personnel={personnel}
                    vacations={vacations}
                    handleAddVacation={handleAddVacation}
                    handleRemoveVacation={handleRemoveVacation}
                />
            );

        case "p1-absences":
            return (
                <AbsenceManagementView
                    personnel={personnel}
                    absences={absences}
                    handleAddAbsence={handleAddAbsence}
                    handleUpdateAbsence={handleUpdateAbsence}
                    handleRemoveAbsence={handleRemoveAbsence}
                    loadAbsences={loadAbsences}
                />
            );

        case "p1-roster":
            return (
                <OrdinaryScheduleView
                    personnel={personnel}
                    vacations={vacations}
                    absences={absences}
                    currentMonth={currentMonth}
                    activeType={scaleType}
                    setActiveType={setScaleType}
                    {...rosterMethods}
                />
            );

        case "drivers":
            return (
                <SSTransDriversView
                    personnel={personnel}
                    onDataChange={loadPersonnel}
                />
            );

        case "fleet":
            return <SSTransFleetView personnel={personnel} />;

        case "pjes-grade":
        case "pjes":
            return (
                <PjesGradeView
                    personnel={pjesPersonnel || personnel}
                    vacations={vacations}
                    absences={absences}
                    schedules={schedules}
                    shiftTypes={shiftTypes}
                    onReloadShiftTypes={onReloadShiftTypes}
                    loading={loading}
                    currentMonth={currentMonth}
                    ordinaryOperationalDays={ordinaryOperationalDays}
                    ordinaryOfficeServices={ordinaryOfficeServices}
                    personnelAssignments={personnelAssignments}
                    activeRoster={activeRoster}
                    scheduleBlockMethods={scheduleBlockMethods}
                    handleUpdateSchedule={handleUpdateSchedule}
                    handleDeleteShiftType={handleDeleteShiftType}
                    setEditingShift={setEditingShift}
                    setShowShiftModal={setShowShiftModal}
                    diariaData={diariaData}
                    diariaSchedules={diariaSchedules}
                    handleClearMonth={handleClearMonth}
                />
            );

        case "pjes-central":
            return (
                <PjesCentralView
                    personnel={pjesPersonnel || personnel}
                    vacations={vacations}
                    absences={absences}
                    schedules={schedules}
                    shiftTypes={shiftTypes}
                    loading={loading}
                    currentMonth={currentMonth}
                    ordinaryOperationalDays={ordinaryOperationalDays}
                    ordinaryOfficeServices={ordinaryOfficeServices}
                    personnelAssignments={personnelAssignments}
                    activeRoster={activeRoster}
                    scheduleBlockMethods={scheduleBlockMethods}
                    handleUpdateSchedule={handleUpdateSchedule}
                    diariaData={diariaData}
                    diariaSchedules={diariaSchedules}
                    handleClearMonth={handleClearMonth}
                />
            );

        case "pjes-volunteers":
            return (
                <PjesVolunteersView
                    personnel={pjesPersonnel || personnel}
                    vacations={vacations}
                    absences={absences}
                    currentMonth={currentMonth}
                />
            );

        case "pjes-permutas":
            return (
                <PjesPermutasView
                    personnel={pjesPersonnel || personnel}
                    vacations={vacations}
                    absences={absences}
                    currentMonth={currentMonth}
                    ordinaryOperationalDays={ordinaryOperationalDays}
                    ordinaryOfficeServices={ordinaryOfficeServices}
                    schedules={schedules}
                    diariaSchedules={diariaSchedules}
                    handleUpdateSchedule={handleUpdateSchedule}
                    scheduleBlockMethods={scheduleBlockMethods}
                />
            );

        case "pjes-external":
            return (
                <PjesExternalPersonnelView
                    externalPersonnel={externalPersonnelMethods?.externalPersonnel || []}
                    loading={Boolean(externalPersonnelMethods?.loading)}
                    onAdd={externalPersonnelMethods?.handleAddExternalPerson}
                    onUpdate={externalPersonnelMethods?.handleSaveExternalPerson}
                    onDelete={externalPersonnelMethods?.handleDeleteExternalPerson}
                />
            );

        case "pjes-modalities":
            return (
                <PjesModalitiesView
                    currentMonth={currentMonth}
                    shiftTypes={shiftTypes}
                    onReloadShiftTypes={onReloadShiftTypes}
                    activeRoster={activeRoster}
                    onUpdateRules={handleUpdateShiftRules}
                    onDeleteShiftType={handleDeleteShiftType}
                    setEditingShift={setEditingShift}
                    setShowShiftModal={setShowShiftModal}
                    diariaData={diariaData}
                />
            );

        case "pjes-rules":
            return <PjesSchedulingRulesView currentMonth={currentMonth} />;

        case "pjes-compliance":
            return (
                <PjesComplianceView
                    shiftTypes={shiftTypes}
                    schedules={schedules}
                    currentMonth={currentMonth}
                    diariaData={diariaData}
                    diariaSchedules={diariaSchedules}
                />
            );

        case "pjes-report": {
            const typeId = activeTabObj?.data?.shiftTypeId;
            const activeType = shiftTypes.find((st: any) => st.id === typeId);
            if (activeType) {
                return (
                    <PjesScaleOutputView
                        personnel={pjesPersonnel || personnel}
                        schedules={schedules}
                        shiftTypes={shiftTypes}
                        activeShiftType={activeType}
                        currentMonth={currentMonth}
                        isDiaria={false}
                    />
                );
            }
            return null;
        }

        case "diaria-report": {
            const typeId = activeTabObj?.data?.diariaTypeId;
            const activeType = diariaData.diariaTypes.find((dt: any) => dt.id === typeId);
            if (activeType) {
                return (
                    <PjesScaleOutputView
                        personnel={pjesPersonnel || personnel}
                        schedules={diariaSchedules.diarias}
                        shiftTypes={shiftTypes}
                        activeShiftType={activeType}
                        currentMonth={currentMonth}
                        isDiaria={true}
                    />
                );
            }
            return null;
        }


        case "p1-public-scales":
            return (
                <P1ScalePublicView
                    activeRoster={activeRoster}
                    currentMonth={currentMonth}
                />
            );

        case "boletim":
            return (
                <BoletimManagementView
                    personnel={personnel}
                    activeRoster={activeRoster}
                    currentMonth={currentMonth}
                />
            );

        case "report-settings":
            return <ReportSettingsView />;

        case "settings":
            return (
                <SettingsView
                    onRestoreComplete={() => {
                        setTimeout(() => window.location.reload(), 2000);
                    }}
                />
            );

        case "financial":
            return <FinancialReportView currentMonth={currentMonth} />;

        case "general-reports":
            return (
                <GeneralReportsView
                    personnel={personnel}
                    schedules={schedules}
                    shiftTypes={shiftTypes}
                    currentMonth={currentMonth}
                />
            );

        case "force-map":
            return (
                <ForceMapView
                    personnel={pjesPersonnel || personnel}
                    schedules={schedules}
                    loadSchedules={loadSchedules}
                    diariaSchedules={diariaSchedules}
                    activeRoster={activeRoster}
                    shiftTypes={shiftTypes}
                    diariaData={diariaData}
                    currentMonth={currentMonth}
                />
            );

        case "master-trash":
            return <MasterTrashView />;

        case "master-audit":
            return <MasterAuditView />;

        case "master-users":
            return <MasterUsersView />;

        case "master-mcp":
            return <MasterMcpView />;

        default:
            return (
                <div className="flex flex-col items-center justify-center min-h-[400px]">
                    <h2 className="text-2xl font-bold mb-2 text-foreground">Em Construção</h2>
                    <p className="text-secondary">Esta funcionalidade estará disponível em breve.</p>
                </div>
            );
    }
    };

    return (
        <Suspense fallback={<ViewLoadingFallback />}>
            {renderActiveView()}
        </Suspense>
    );
};
