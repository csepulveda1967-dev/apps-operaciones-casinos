import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppDatabase, NavSectionId } from './types/domain';
import { dataService } from './services/dataService';
import { calcularAlertasActivas, getLocalTodayISO } from './services/calculations';
import { AppLayout } from './components/layout/AppLayout';
import { HelpAssumptionsModal } from './components/help/HelpAssumptionsModal';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { DashboardModule } from './components/modules/DashboardModule';
import { ContratosModule } from './components/modules/ContratosModule';
import { OperacionDiariaModule } from './components/modules/OperacionDiariaModule';
import { MenusRecetasModule } from './components/modules/MenusRecetasModule';
import { InventarioModule } from './components/modules/InventarioModule';
import { CostosRentabilidadModule } from './components/modules/CostosRentabilidadModule';
import { PersonalTurnosModule } from './components/modules/PersonalTurnosModule';
import { FacturacionModule } from './components/modules/FacturacionModule';
import { ReportesModule } from './components/modules/ReportesModule';

export default function App() {
  const [db, setDb] = useState<AppDatabase>(() => dataService.loadDatabase());
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [helpOpen, setHelpOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  useEffect(() => {
    dataService.saveDatabase(db);
  }, [db]);

  const handleUpdateDb = useCallback((updater: (prev: AppDatabase) => AppDatabase) => {
    setDb((prev) => updater(prev));
  }, []);

  const handleResetDemo = useCallback(() => {
    const fresh = dataService.resetToSeed();
    setDb(fresh);
    setResetConfirmOpen(false);
  }, []);

  const alertCount = useMemo(() => {
    return calcularAlertasActivas(db, getLocalTodayISO()).length;
  }, [db]);

  return (
    <AppLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      alertCount={alertCount}
      onOpenHelp={() => setHelpOpen(true)}
      onRequestReset={() => setResetConfirmOpen(true)}
    >
      {activeSection === 'dashboard' && (
        <DashboardModule db={db} onNavigate={setActiveSection} />
      )}
      {activeSection === 'contratos' && (
        <ContratosModule db={db} onUpdateDb={handleUpdateDb} />
      )}
      {activeSection === 'operacion' && (
        <OperacionDiariaModule db={db} onUpdateDb={handleUpdateDb} />
      )}
      {activeSection === 'menus' && (
        <MenusRecetasModule db={db} onUpdateDb={handleUpdateDb} />
      )}
      {activeSection === 'inventario' && (
        <InventarioModule db={db} onUpdateDb={handleUpdateDb} />
      )}
      {activeSection === 'costos' && <CostosRentabilidadModule db={db} />}
      {activeSection === 'personal' && (
        <PersonalTurnosModule db={db} onUpdateDb={handleUpdateDb} />
      )}
      {activeSection === 'facturacion' && (
        <FacturacionModule db={db} onUpdateDb={handleUpdateDb} />
      )}
      {activeSection === 'reportes' && <ReportesModule db={db} />}

      <HelpAssumptionsModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Restaurar datos de ejemplo"
        message="Esta acción reemplazará los cambios guardados en el navegador con el conjunto completo de datos semilla de demostración. ¿Deseas continuar?"
        confirmLabel="Restaurar datos demo"
        cancelLabel="Cancelar"
        onConfirm={handleResetDemo}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </AppLayout>
  );
}
