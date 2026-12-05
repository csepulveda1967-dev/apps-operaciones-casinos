import { AppDatabase } from '../types/domain';
import { createSeedDatabase } from './seedData';
import { hydrateCasinosData } from './casinoDb';

const STORAGE_KEY = 'cateringops_db_v1';

/**
 * Capa de servicios de datos desacoplada de la UI.
 * Actualmente persiste en localStorage sobre datos semilla y está estructurada
 * para conectar fácilmente un backend real (Firebase / Supabase) en el futuro.
 */
export const dataService = {
  loadDatabase(): AppDatabase {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedDatabase();
        this.saveDatabase(seed);
        return seed;
      }
      const parsed = JSON.parse(raw) as Partial<AppDatabase>;
      if (!parsed.contratos || !parsed.insumos || !parsed.platos) {
        const seed = createSeedDatabase();
        this.saveDatabase(seed);
        return seed;
      }
      if (
        !parsed.menusCompuestos ||
        !parsed.proveedores ||
        !parsed.categoriasPlato ||
        !parsed.inventariosSemanales ||
        !parsed.casinosData
      ) {
        const seed = createSeedDatabase();
        const hydrated = hydrateCasinosData({
          ...(parsed as AppDatabase),
          menusCompuestos: parsed.menusCompuestos || seed.menusCompuestos,
          proveedores: parsed.proveedores || seed.proveedores,
          categoriasPlato: parsed.categoriasPlato || seed.categoriasPlato,
          inventariosSemanales: parsed.inventariosSemanales || seed.inventariosSemanales,
          casinosData: parsed.casinosData || seed.casinosData,
          activeCasinoId: parsed.activeCasinoId || seed.activeCasinoId,
        });
        this.saveDatabase(hydrated);
        return hydrated;
      }
      return hydrateCasinosData(parsed as AppDatabase);
    } catch {
      const seed = createSeedDatabase();
      return seed;
    }
  },

  saveDatabase(db: AppDatabase): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (err) {
      console.error('Error guardando datos locales:', err);
    }
  },

  resetToSeed(): AppDatabase {
    const seed = createSeedDatabase();
    this.saveDatabase(seed);
    return seed;
  },

  generateId(prefix: string): string {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  },

  exportToCSV(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
    const escapeCell = (val: string | number) => {
      const str = String(val ?? '');
      if (str.includes(';') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const csvContent = [
      headers.map(escapeCell).join(';'),
      ...rows.map((r) => r.map(escapeCell).join(';')),
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },

  exportToJSON(filename: string, payload: unknown): void {
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
};
