import React, { useMemo } from "react";
import { SidebarLayout } from "./components/SidebarLayout";
import { PeriodBar } from "./components/PeriodBar";
import { ViewRouter } from "./components/ViewRouter";
import { ShiftTypeModal } from "./components/ShiftTypeModal";
import TabBar from "./components/TabBar";
import { usePersonnel } from "./hooks/usePersonnel";
import { useShiftData } from "./hooks/useShiftData";
import { useSchedules } from "./hooks/useSchedules";
import { useP1Management } from "./hooks/useP1Management";
import { useOrdinarySchedules } from "./hooks/useOrdinarySchedules";
import { useNavigationState } from "./hooks/useNavigationState";
import { useDiariaData } from "./hooks/useDiariaData";
import { useDiariaSchedules } from "./hooks/useDiariaSchedules";
import { TabProvider } from "./context/TabContext";
import { importPersonnelFromCSV } from "./utils/importService";
import { useAuth } from "./context/AuthContext";
import { LoginScreen } from "./components/LoginScreen";

function AppInner() {
  const nav = useNavigationState();

  const handleImportPersonnelCSV = async () => {
    const confirmClear = confirm("Deseja LIMPAR os dados atuais do Pecúlio antes de importar? \n\nClique em 'OK' para SOBRESCREVER (Limpar tudo).\nClique em 'Cancelar' para apenas ADICIONAR novos dados.");
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv';
    input.onchange = async (e: any) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const reader = new FileReader();
        reader.onload = async (event) => {
          const content = event.target?.result as string;
          await importPersonnelFromCSV(content, confirmClear);
          loadPersonnel();
        };
        reader.readAsText(file, 'ISO-8859-1');
      } catch (err) {
        alert("Erro na importação: " + err);
      }
    };
    input.click();
  };

  // Hooks de Dados
  const {
    personnel, loading, searchTerm, setSearchTerm, filteredPersonnel,
    loadPersonnel, handleUpdatePerson, handleAddPerson, handleDeletePerson
  } = usePersonnel();

  const {
    shiftTypes, showShiftModal, setShowShiftModal, editingShift, setEditingShift,
    handleAddShiftType, handleUpdateShiftType, handleUpdateShiftRules, handleDeleteShiftType
  } = useShiftData(nav.activeTab, nav.currentMonth);

  const { schedules, loadSchedules, handleUpdateSchedule, handleClearMonth } = useSchedules(nav.activeTab, nav.currentMonth);

  const {
    vacations, absences, handleAddVacation, handleRemoveVacation,
    handleAddAbsence, handleUpdateAbsence, handleRemoveAbsence, loadAbsences
  } = useP1Management();

  const rosterMethods = useOrdinarySchedules(nav.currentMonth);
  const { activeRoster } = rosterMethods;

  const diariaData = useDiariaData();
  const diariaSchedules = useDiariaSchedules(nav.currentMonth);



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
        <div className="flex flex-col h-full bg-background min-h-screen">
          <PeriodBar
            currentMonth={nav.currentMonth}
            setCurrentMonth={nav.setCurrentMonth}
          />


          <div className="flex-1 overflow-auto p-6">
            <ViewRouter
              {...nav}
              personnel={personnel}
              filteredPersonnel={filteredPersonnel}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              vacations={vacations}
              absences={absences}
              shiftTypes={shiftTypes}
              schedules={schedules}
              loadSchedules={loadSchedules}
              loading={loading}
              activeRoster={activeRoster}
              personnelAssignments={personnelAssignments}
              ordinaryOperationalDays={ordinaryOperationalDays}
              ordinaryOfficeServices={ordinaryOfficeServices}
              handleUpdatePerson={handleUpdatePerson}
              handleAddPerson={handleAddPerson}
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
              handleClearMonth={handleClearMonth}
            />
          </div>
        </div>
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
  

  // Modo SQLite Local: Sincronizacao remota desativada

  if (isLoading) {
    return <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">Iniciando ADM PMPE...</div>;
  }

  if (!user) {
    return <LoginScreen />;
  }

  return <AppInner />;
};

export default AppWrapper;
