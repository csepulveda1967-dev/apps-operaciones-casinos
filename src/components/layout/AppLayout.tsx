import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  LayoutDashboard,
  Menu,
  Package,
  RotateCcw,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { NavSectionId, Sede } from '../../types/domain';
import { GLOBAL_CURRENCY_CONFIG } from '../../config/currency';

export interface NavItem {
  id: NavSectionId;
  label: string;
  Icon: React.FC<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'contratos', label: 'Contratos', Icon: FileText },
  { id: 'operacion', label: 'Operación diaria', Icon: ClipboardCheck },
  { id: 'menus', label: 'Menús y recetas', Icon: UtensilsCrossed },
  { id: 'inventario', label: 'Insumos e inventario', Icon: Package },
  { id: 'costos', label: 'Costos y rentabilidad', Icon: Calculator },
  { id: 'personal', label: 'Personal y turnos', Icon: Users },
  { id: 'facturacion', label: 'Facturación', Icon: FileSpreadsheet },
  { id: 'reportes', label: 'Reportes', Icon: BarChart3 },
];

interface AppLayoutProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  alertCount: number;
  sedes: Sede[];
  activeCasinoId: string;
  viewScope: 'empresa' | 'casino';
  onChangeScopeSelection: (value: string) => void;
  onOpenCasinosManager: () => void;
  onOpenHelp: () => void;
  onRequestReset: () => void;
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  activeSection,
  onSelectSection,
  alertCount,
  sedes,
  activeCasinoId,
  viewScope,
  onChangeScopeSelection,
  onOpenCasinosManager,
  onOpenHelp,
  onRequestReset,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeItem = NAV_ITEMS.find((item) => item.id === activeSection) || NAV_ITEMS[0];
  const activeSede = sedes.find((s) => s.id === activeCasinoId) || sedes[0];
  const selectValue = viewScope === 'empresa' ? '__empresa__' : activeCasinoId;

  const handleNavClick = (id: NavSectionId) => {
    onSelectSection(id);
    setMobileMenuOpen(false);
  };

  const renderNavContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <div className="min-w-0">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap block">
            CateringOps
          </span>
          <span className="text-[11px] text-slate-500 truncate block">
            {viewScope === 'empresa'
              ? `Empresa · ${sedes.length} casinos`
              : `BD: ${activeSede?.nombre || 'Casino'}`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar menú"
          className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menú principal">
        {NAV_ITEMS.map((item) => {
          const isActive = item.id === activeSection;
          const Icon = item.Icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 min-h-[42px] rounded-lg text-sm font-medium transition-colors text-left focus-visible:outline-2 focus-visible:outline-teal-700 ${
                isActive
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'dashboard' && alertCount > 0 && (
                <span
                  className={`text-xs font-mono-num px-1.5 py-0.5 rounded ${
                    isActive ? 'bg-teal-800 text-white' : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {alertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 space-y-1.5 bg-slate-50/60">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onOpenCasinosManager();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium text-teal-900 bg-teal-50/80 border border-teal-200 hover:bg-teal-100 transition-colors text-left"
        >
          <Database className="w-4 h-4 text-teal-700 shrink-0" />
          <span className="truncate">BD por casino ({sedes.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onOpenHelp();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors text-left"
        >
          <BookOpen className="w-4 h-4 text-slate-500 shrink-0" />
          <span className="truncate">Ayuda y supuestos</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onRequestReset();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors text-left"
        >
          <RotateCcw className="w-4 h-4 text-slate-500 shrink-0" />
          <span className="truncate">Restaurar datos demo</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        {renderNavContent()}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 z-10">
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 py-3">
          <div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú de navegación"
                className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 min-w-0 text-sm">
                <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
                  CateringOps
                </span>
                <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                  /
                </span>
                <h1 className="font-semibold text-slate-900 truncate font-display text-base sm:text-lg">
                  {activeItem.label}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Selector de Base de Datos por Casino / Empresa */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex items-center">
                  <Building2 className="w-3.5 h-3.5 text-teal-700 absolute left-2.5 pointer-events-none" />
                  <select
                    aria-label="Seleccionar base de datos de casino o vista empresa"
                    value={selectValue}
                    onChange={(e) => onChangeScopeSelection(e.target.value)}
                    className="pl-8 pr-3 py-1.5 min-h-[38px] text-xs font-medium text-slate-800 bg-teal-50/70 border border-teal-200 rounded-lg hover:bg-teal-50 max-w-[205px] sm:max-w-[250px] truncate"
                  >
                    <option value="__empresa__">
                      Empresa (Todos · {sedes.length} casinos)
                    </option>
                    <optgroup label="Base de datos individual por casino">
                      {sedes.map((s) => (
                        <option key={s.id} value={s.id}>
                          Casino: {s.nombre}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={onOpenCasinosManager}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] text-xs font-medium text-teal-800 bg-white border border-teal-300 rounded-lg hover:bg-teal-50 transition-colors whitespace-nowrap"
                  title="Administrar bases de datos por casino"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">BD Casinos</span>
                </button>
              </div>

              <span className="hidden xl:inline text-xs text-slate-500 font-mono-num whitespace-nowrap">
                {GLOBAL_CURRENCY_CONFIG.code}
              </span>
              <button
                type="button"
                onClick={onOpenHelp}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden sm:inline">Ayuda</span>
              </button>
              <button
                type="button"
                onClick={onRequestReset}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200/80 transition-colors whitespace-nowrap shrink-0"
                title="Restaurar datos de ejemplo"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                <span className="hidden sm:inline">Restaurar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-5 sm:py-6">
          <div className="max-w-[1320px] mx-auto space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
};
