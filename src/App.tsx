import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppDatabase, NavSectionId } from './types/domain';
import { dataService } from './services/dataService';
import { calcularAlertasActivas, getLocalTodayISO } from './services/calculations';
import {
  hydrateCasinosData,
  projectDbForCasino,
  updateCasinoSlice,
} from './services/casinoDb';
import { AppLayout } from './components/layout/AppLayout';
import { HelpAssumptionsModal } from './components/help/HelpAssumptionsModal';
import { CasinosManagerModal } from './components/casinos/CasinosManagerModal';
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
  const [viewScope, setViewScope] = useState<'empresa' | 'casino'>('empresa');
  const [casinosModalOpen, setCasinosModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  useEffect(() => {
    dataService.saveDatabase(db);
  }, [db]);

  const activeCasinoId = useMemo(() => {
    if (db.activeCasinoId && db.sedes.some((s) => s.id === db.activeCasinoId)) {
      return db.activeCasinoId;
    }
    return db.sedes[0]?.id || '';
  }, [db.activeCasinoId, db.sedes]);

  const handleUpdateDb = useCallback((updater: (prev: AppDatabase) => AppDatabase) => {
    setDb((prev) => updater(prev));
  }, []);

  const handleUpdateActiveCasinoDb = useCallback(
    (updater: (prev: AppDatabase) => AppDatabase) => {
      setDb((prev) => {
        const targetId =
          prev.activeCasinoId && prev.sedes.some((s) => s.id === prev.activeCasinoId)
            ? prev.activeCasinoId
            : prev.sedes[0]?.id || '';
        if (!targetId) return updater(prev);
        return updateCasinoSlice(prev, targetId, updater);
      });
    },
    []
  );

  const handleSelectActiveCasinoOnly = useCallback((casinoId: string) => {
    setDb((prev) =>
      hydrateCasinosData({
        ...prev,
        activeCasinoId: casinoId,
      })
    );
  }, []);

  const handleChangeScopeSelection = useCallback((value: string) => {
    if (value === '__empresa__') {
      setViewScope('empresa');
      return;
    }
    setViewScope('casino');
    setDb((prev) =>
      hydrateCasinosData({
        ...prev,
        activeCasinoId: value,
      })
    );
  }, []);

  const handleSelectCasinoFromModal = useCallback(
    (casinoId: string, scope: 'empresa' | 'casino') => {
      setViewScope(scope);
      setDb((prev) =>
        hydrateCasinosData({
          ...prev,
          activeCasinoId: casinoId,
        })
      );
    },
    []
  );

  const handleResetDemo = useCallback(() => {
    const fresh = dataService.resetToSeed();
    setDb(fresh);
    setViewScope('empresa');
    setResetConfirmOpen(false);
  }, []);

  const companyScopedDb = useMemo(() => {
    if (viewScope === 'empresa' || !activeCasinoId) return db;
    return projectDbForCasino(db, activeCasinoId, 'casino');
  }, [db, viewScope, activeCasinoId]);

  const casinoCatalogDb = useMemo(() => {
    if (!activeCasinoId) return db;
    return projectDbForCasino(db, activeCasinoId, 'casino');
  }, [db, activeCasinoId]);

  const alertCount = useMemo(() => {
    return calcularAlertasActivas(companyScopedDb, getLocalTodayISO()).length;
  }, [companyScopedDb]);

  return (
    <AppLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      alertCount={alertCount}
      sedes={db.sedes}
      activeCasinoId={activeCasinoId}
      viewScope={viewScope}
      onChangeScopeSelection={handleChangeScopeSelection}
      onOpenCasinosManager={() => setCasinosModalOpen(true)}
      onOpenHelp={() => setHelpOpen(true)}
      onRequestReset={() => setResetConfirmOpen(true)}
    >
      {activeSection === 'dashboard' && (
        <DashboardModule
          key={`dash-${viewScope}-${activeCasinoId}`}
          db={companyScopedDb}
          onNavigate={setActiveSection}
        />
      )}
      {activeSection === 'contratos' && (
        <ContratosModule
          key={`con-${viewScope}-${activeCasinoId}`}
          db={companyScopedDb}
          onUpdateDb={handleUpdateDb}
        />
      )}
      {activeSection === 'operacion' && (
        <OperacionDiariaModule
          key={`ope-${viewScope}-${activeCasinoId}`}
          db={companyScopedDb}
          onUpdateDb={handleUpdateDb}
        />
      )}
      {activeSection === 'menus' && (
        <MenusRecetasModule
          key={`menus-${activeCasinoId}`}
          db={casinoCatalogDb}
          onUpdateDb={handleUpdateActiveCasinoDb}
          sedes={db.sedes}
          activeCasinoId={activeCasinoId}
          onSelectCasino={handleSelectActiveCasinoOnly}
          onOpenCasinosManager={() => setCasinosModalOpen(true)}
        />
      )}
      {activeSection === 'inventario' && (
        <InventarioModule
          key={`inv-${activeCasinoId}`}
          db={casinoCatalogDb}
          onUpdateDb={handleUpdateActiveCasinoDb}
          sedes={db.sedes}
          activeCasinoId={activeCasinoId}
          onSelectCasino={handleSelectActiveCasinoOnly}
          onOpenCasinosManager={() => setCasinosModalOpen(true)}
        />
      )}
      {activeSection === 'costos' && (
        <CostosRentabilidadModule
          key={`cos-${viewScope}-${activeCasinoId}`}
          db={companyScopedDb}
        />
      )}
      {activeSection === 'personal' && (
        <PersonalTurnosModule
          key={`per-${viewScope}-${activeCasinoId}`}
          db={companyScopedDb}
          onUpdateDb={handleUpdateDb}
        />
      )}
      {activeSection === 'facturacion' && (
        <FacturacionModule
          key={`fac-${viewScope}-${activeCasinoId}`}
          db={companyScopedDb}
          onUpdateDb={handleUpdateDb}
        />
      )}
      {activeSection === 'reportes' && (
        <ReportesModule
          key={`rep-${viewScope}-${activeCasinoId}`}
          db={companyScopedDb}
        />
      )}

      <CasinosManagerModal
        open={casinosModalOpen}
        onClose={() => setCasinosModalOpen(false)}
        db={db}
        activeCasinoId={activeCasinoId}
        viewScope={viewScope}
        onSelectCasino={handleSelectCasinoFromModal}
        onUpdateDb={handleUpdateDb}
      />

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
