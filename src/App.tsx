import React, { useEffect, useMemo } from "react";
import { SidebarLayout } from "./components/SidebarLayout";
import { ViewRouter } from "./components/ViewRouter";
import { ShiftTypeModal } from "./components/ShiftTypeModal";
import { usePersonnel } from "./hooks/usePersonnel";
import { useExternalPersonnel } from "./hooks/useExternalPersonnel";
import { useShiftData } from "./hooks/useShiftData";
import { useSchedules } from "./hooks/useSchedules";
import { useP1Management } from "./hooks/useP1Management";
import { useOrdinarySchedules } from "./hooks/useOrdinarySchedules";
import { useNavigationState } from "./hooks/useNavigationState";
import { useDiariaData } from "./hooks/useDiariaData";
import { useDiariaSchedules } from "./hooks/useDiariaSchedules";
import { useScheduleBlocks } from "./hooks/useScheduleBlocks";
import { TabProvider } from "./context/TabContext";
import { importPersonnelFromCSV } from "./utils/importService";
import { useAuth } from "./context/AuthContext";
import { LoginScreen } from "./components/LoginScreen";
import { PublicPermutaPage } from "./components/public/PublicPermutaPage";
import { getFirstAllowedTab } from "./lib/permissions";
import { choiceDialog, toast } from "./lib/feedback";

function AppInner() {
  const nav = useNavigationState();
  const { user, domainReads, canViewTabType } = useAuth();

  useEffect(() => {
    if (user && !canViewTabType(nav.activeTab)) {
      const first = getFirstAllowedTab(user);
      if (first) {
        nav.setActiveTab(first.tabType);
      }
    }
  }, [user, canViewTabType, nav.activeTab, nav.setActiveTab]);

  const handleImportPersonnelCSV = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv';
    input.onchange = (e: Event) => {
      const target = e.target as HTMLInputElement | null;
      const file = target?.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const buffer = event.target?.result as ArrayBuffer;
          let content: string;
          try {
            content = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
          } catch {
            content = new TextDecoder('windows-1252').decode(buffer);
          }

          const choice = await choiceDialog({
            title: 'Modo de Importação do Pecúlio (CSV)',
            message: `Escolha como importar o arquivo "${file.name}":\n\n• "Apenas Adicionar": mantém o efetivo atual e inclui/atualiza os registros.\n• "Limpar e Sobrescrever": apaga a base atual do Pecúlio antes de importar.`,
            primaryLabel: 'Limpar e Sobrescrever',
            primaryVariant: 'danger',
            secondaryLabel: 'Apenas Adicionar',
            cancelLabel: 'Cancelar',
          });
          if (choice === 'cancel') return;

          await importPersonnelFromCSV(content, choice === 'primary');
          await loadPersonnel();
        } catch (err) {
          toast.error('Erro na importação: ' + (err instanceof Error ? err.message : String(err)));
        }
      };
      reader.onerror = () => {
        toast.error('Não foi possível ler o arquivo CSV selecionado.');
      };
      reader.readAsArrayBuffer(file);
    };
    input.click();
  };

  // Hooks de Dados (carregados apenas conforme permissões do usuário)
  const {
    personnel, loading, searchTerm, setSearchTerm, filteredPersonnel,
    loadPersonnel, handleUpdatePerson, handleAddPerson, handleSavePerson, handleDeletePerson
  } = usePersonnel(domainReads.canReadPersonnel);

  const externalPersonnelMethods = useExternalPersonnel(
    domainReads.canReadExternalPersonnel,
    personnel
  );

  const pjesPersonnel = useMemo(
    () => [...personnel, ...externalPersonnelMethods.externalPersonnel],
    [personnel, externalPersonnelMethods.externalPersonnel]
  );

  const {
    shiftTypes, showShiftModal, setShowShiftModal, editingShift, setEditingShift,
    loadShiftData, handleAddShiftType, handleUpdateShiftType, handleUpdateShiftRules, handleDeleteShiftType
  } = useShiftData(nav.activeTab, nav.currentMonth, domainReads.canReadShiftTypes);

  const { schedules, loadSchedules, handleUpdateSchedule, handleClearMonth } = useSchedules(
    nav.activeTab,
    nav.currentMonth,
    domainReads.canReadSchedules
  );

  const {
    vacations, absences, handleAddVacation, handleRemoveVacation,
    handleAddAbsence, handleUpdateAbsence, handleRemoveAbsence, loadAbsences
  } = useP1Management(domainReads.canReadVacations, domainReads.canReadAbsences, nav.currentMonth);

  const rosterMethods = useOrdinarySchedules(nav.currentMonth, domainReads.canReadRosters);
  const { activeRoster } = rosterMethods;

  const diariaData = useDiariaData(nav.currentMonth, domainReads.canReadDiariaTypes);
  const diariaSchedules = useDiariaSchedules(nav.currentMonth, domainReads.canReadDiariaSchedules);
  const scheduleBlockMethods = useScheduleBlocks(nav.currentMonth, domainReads.canReadScheduleBlocks);



  // Lógica de Processamento de Dados (Memoizada)
  const personnelAssignments = useMemo(() => {
    const map: Record<string, string[]> = {};
    if (activeRoster) {
      activeRoster.services.forEach(service => {
        const typePrefix = service.type === 'EXPEDIENTE' ? '[EXP]' : service.type === 'OFICIAIS' ? '[OFIC]' : '[OPER]';
        const titleWithType = `${typePrefix} ${service.title} `;
        service.roster_lines.forEach(line => {
          line.assignments.forEach(assign => {
            if (assign.personnel_id) {
              const current = map[assign.personnel_id] || [];
              if (!current.includes(titleWithType)) map[assign.personnel_id] = [...current, titleWithType];
            }
          });
        });
      });
    }
    const finalMap: Record<string, string> = {};
    Object.entries(map).forEach(([id, titles]) => { finalMap[id] = titles.join(' / '); });
    return finalMap;
  }, [activeRoster]);

  const ordinaryOperationalDays = useMemo(() => {
    const map: Record<string, number[]> = {};
    if (activeRoster) {
      activeRoster.services.forEach(service => {
        if (service.type === 'OPERACIONAL' || service.type === 'OFICIAIS') {
          service.roster_lines.forEach(line => {
            const days = line.days.split(',').map(Number).filter(d => !isNaN(d));
            line.assignments.forEach(assign => {
              if (assign.personnel_id) {
                const current = map[assign.personnel_id] || [];
                map[assign.personnel_id] = Array.from(new Set([...current, ...days]));
              }
            });
          });
        }
      });
    }
    return map;
  }, [activeRoster]);

  const ordinaryOfficeServices = useMemo(() => {
    const map: Record<string, Record<number, { start: number, end: number }>> = {};
    const timeToMin = (str: string) => {
      if (!str) return 0;
      const clean = str.toLowerCase().replace('h', ':');
      const [h, m] = clean.split(':').map(Number);
      return (h * 60) + (m || 0);
    };
    if (activeRoster) {
      activeRoster.services.forEach(service => {
        if (service.type === 'EXPEDIENTE') {
          const times = service.shift_time.match(/(\d{1,2}[h:]\d{2})/gi);
          let start = 420, end = 780;
          if (times && times.length >= 2) {
            start = timeToMin(times[0]);
            end = timeToMin(times[1]);
          }
          service.roster_lines.forEach(line => {
            const days = line.days.split(',').map(Number).filter(d => !isNaN(d));
            line.assignments.forEach(assign => {
              const pid = assign.personnel_id;
              if (pid) {
                if (!map[pid]) map[pid] = {};
                days.forEach(d => { map[pid][d] = { start, end }; });
              }
            });
          });
        }
      });
    }
    return map;
  }, [activeRoster]);

  return (
    <TabProvider>
      <SidebarLayout
        {...nav}
        shiftTypes={shiftTypes}
        schedules={schedules}
        personnel={personnel}
        diariaData={diariaData}
        diariaSchedules={diariaSchedules}
      >
        <ViewRouter
          {...nav}
          personnel={personnel}
          pjesPersonnel={pjesPersonnel}
          externalPersonnelMethods={externalPersonnelMethods}
          filteredPersonnel={filteredPersonnel}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          vacations={vacations}
          absences={absences}
          shiftTypes={shiftTypes}
          onReloadShiftTypes={loadShiftData}
          schedules={schedules}
          loadSchedules={loadSchedules}
          loading={loading}
          activeRoster={activeRoster}
          personnelAssignments={personnelAssignments}
          ordinaryOperationalDays={ordinaryOperationalDays}
          ordinaryOfficeServices={ordinaryOfficeServices}
          handleUpdatePerson={handleUpdatePerson}
          handleAddPerson={handleAddPerson}
          handleSavePerson={handleSavePerson}
          handleDeletePerson={handleDeletePerson}
          handleAddVacation={handleAddVacation}
          handleRemoveVacation={handleRemoveVacation}
          handleAddAbsence={handleAddAbsence}
          handleUpdateAbsence={handleUpdateAbsence}
          handleRemoveAbsence={handleRemoveAbsence}
          loadAbsences={loadAbsences}
          handleUpdateSchedule={handleUpdateSchedule}
          handleDeleteShiftType={handleDeleteShiftType}
          handleUpdateShiftRules={handleUpdateShiftRules}
          setEditingShift={setEditingShift}
          setShowShiftModal={setShowShiftModal}
          loadPersonnel={loadPersonnel}
          handleImportPersonnelCSV={handleImportPersonnelCSV}
          rosterMethods={rosterMethods}
          diariaData={diariaData}
          diariaSchedules={diariaSchedules}
          scheduleBlockMethods={scheduleBlockMethods}
          handleClearMonth={handleClearMonth}
        />
      </SidebarLayout>

      <ShiftTypeModal
        show={showShiftModal}
        editingShift={editingShift}
        setShow={setShowShiftModal}
        onSave={(name, abbr, start, end) => {
          if (editingShift) handleUpdateShiftType(editingShift.id, name, abbr, start, end);
          else handleAddShiftType(name, abbr, start, end);
        }}
      />
    </TabProvider>
  );
}

const AppWrapper = () => {
  const { user, isLoading } = useAuth();

  if (typeof window !== 'undefined') {
    const permutaMatch = window.location.pathname.match(/^\/permutas\/([a-zA-Z0-9-]+)\/?$/);
    if (permutaMatch) {
      return <PublicPermutaPage token={permutaMatch[1]} />;
    }
  }

  if (isLoading) {
    return <div className="min-h-screen bg-background flex items-center justify-center text-foreground font-medium">Iniciando ADM PMPE...</div>;
  }

  if (!user) {
    return <LoginScreen />;
  }

  return <AppInner />;
};

export default AppWrapper;
