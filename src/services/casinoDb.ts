import { AppDatabase, CasinoDatabase, Sede } from '../types/domain';

export const BASE_CATEGORIAS_CASINO: string[] = [
  'Desayunos',
  'Almuerzos',
  'Cenas',
  'Platos principales',
  'Sopas',
  'Ensaladas',
  'Postres',
  'Platos extras',
  'Cafetería',
  'Colaciones',
];

export function buildEmptyCasinoDb(casinoId: string): CasinoDatabase {
  return {
    casinoId,
    insumos: [],
    categoriasPlato: [...BASE_CATEGORIAS_CASINO],
    platos: [],
    recetas: [],
    menusCompuestos: [],
    ciclosMenu: [],
    compras: [],
    movimientosStock: [],
    inventariosSemanales: [],
  };
}

export function getCasinoDb(db: AppDatabase, casinoId: string): CasinoDatabase {
  const found = db.casinosData?.[casinoId];
  if (found) return found;
  const contratoIds = new Set(
    db.contratos.filter((c) => c.sedeId === casinoId).map((c) => c.id)
  );
  return {
    casinoId,
    insumos: db.insumos.map((i) => ({ ...i })),
    categoriasPlato: [...(db.categoriasPlato || BASE_CATEGORIAS_CASINO)],
    platos: db.platos.map((p) => ({ ...p })),
    recetas: db.recetas.map((r) => ({
      ...r,
      ingredientes: r.ingredientes.map((ing) => ({ ...ing })),
    })),
    menusCompuestos: db.menusCompuestos.map((m) => ({
      ...m,
      platoIds: [...m.platoIds],
    })),
    ciclosMenu: db.ciclosMenu.filter((cm) => contratoIds.has(cm.contratoId)),
    compras: db.compras.filter((cmp) => cmp.sedeId === casinoId),
    movimientosStock: db.movimientosStock.filter((mov) => mov.sedeId === casinoId),
    inventariosSemanales: db.inventariosSemanales.filter((inv) => inv.sedeId === casinoId),
  };
}

export function hydrateCasinosData(db: AppDatabase): AppDatabase {
  const casinosData: Record<string, CasinoDatabase> = { ...(db.casinosData || {}) };
  for (const sede of db.sedes) {
    if (!casinosData[sede.id]) {
      casinosData[sede.id] = getCasinoDb(db, sede.id);
    }
  }
  const activeCasinoId =
    db.activeCasinoId && casinosData[db.activeCasinoId]
      ? db.activeCasinoId
      : db.sedes[0]?.id || '';
  const active = activeCasinoId ? casinosData[activeCasinoId] : undefined;

  return {
    ...db,
    activeCasinoId,
    casinosData,
    insumos: active ? active.insumos : db.insumos,
    categoriasPlato: active ? active.categoriasPlato : db.categoriasPlato,
    platos: active ? active.platos : db.platos,
    recetas: active ? active.recetas : db.recetas,
    menusCompuestos: active ? active.menusCompuestos : db.menusCompuestos,
    ciclosMenu: active ? active.ciclosMenu : db.ciclosMenu,
    compras: active ? active.compras : db.compras,
    movimientosStock: active ? active.movimientosStock : db.movimientosStock,
    inventariosSemanales: active ? active.inventariosSemanales : db.inventariosSemanales,
  };
}

/**
 * Proyecta AppDatabase para operar sobre un casino específico (sin alterar el resto de casinos).
 * Cuando scope = 'casino', también filtra sedes, contratos, operación, personal y facturación al casino.
 */
export function projectDbForCasino(
  db: AppDatabase,
  casinoId: string,
  scope: 'casino' | 'empresa' = 'casino'
): AppDatabase {
  const cData = getCasinoDb(db, casinoId);
  if (scope === 'empresa') {
    return {
      ...db,
      activeCasinoId: casinoId,
      insumos: cData.insumos,
      categoriasPlato: cData.categoriasPlato,
      platos: cData.platos,
      recetas: cData.recetas,
      menusCompuestos: cData.menusCompuestos,
      ciclosMenu: cData.ciclosMenu,
      compras: cData.compras,
      movimientosStock: cData.movimientosStock,
      inventariosSemanales: cData.inventariosSemanales,
    };
  }

  const contratosCasino = db.contratos.filter((c) => c.sedeId === casinoId);
  const contratoIds = new Set(contratosCasino.map((c) => c.id));

  return {
    ...db,
    activeCasinoId: casinoId,
    sedes: db.sedes.filter((s) => s.id === casinoId),
    contratos: contratosCasino,
    tarifarios: db.tarifarios.filter((t) => contratoIds.has(t.contratoId)),
    producciones: db.producciones.filter((p) => p.sedeId === casinoId),
    racionesServidas: db.racionesServidas.filter((r) => r.sedeId === casinoId),
    mermas: db.mermas.filter((m) => m.sedeId === casinoId),
    empleados: db.empleados.filter((e) => e.sedeId === casinoId),
    asistencias: db.asistencias.filter((a) => a.sedeId === casinoId),
    penalidades: db.penalidades.filter((p) => contratoIds.has(p.contratoId)),
    liquidaciones: db.liquidaciones.filter((l) => contratoIds.has(l.contratoId)),
    insumos: cData.insumos,
    categoriasPlato: cData.categoriasPlato,
    platos: cData.platos,
    recetas: cData.recetas,
    menusCompuestos: cData.menusCompuestos,
    ciclosMenu: cData.ciclosMenu,
    compras: cData.compras,
    movimientosStock: cData.movimientosStock,
    inventariosSemanales: cData.inventariosSemanales,
  };
}

/**
 * Aplica una función actualizadora sobre la partición de un casino específico,
 * manteniendo intactas las bases de datos de los demás casinos y los registros globales de la empresa.
 */
export function updateCasinoSlice(
  prev: AppDatabase,
  casinoId: string,
  updater: (projected: AppDatabase) => AppDatabase
): AppDatabase {
  const baseProjected = projectDbForCasino(prev, casinoId, 'empresa');
  const nextProjected = updater(baseProjected);

  const updatedSlice: CasinoDatabase = {
    casinoId,
    insumos: nextProjected.insumos,
    categoriasPlato: nextProjected.categoriasPlato,
    platos: nextProjected.platos,
    recetas: nextProjected.recetas,
    menusCompuestos: nextProjected.menusCompuestos,
    ciclosMenu: nextProjected.ciclosMenu,
    compras: nextProjected.compras,
    movimientosStock: nextProjected.movimientosStock,
    inventariosSemanales: nextProjected.inventariosSemanales,
  };

  const nextCasinosData: Record<string, CasinoDatabase> = {
    ...(prev.casinosData || {}),
    [casinoId]: updatedSlice,
  };

  const isCurrentActive = (prev.activeCasinoId || prev.sedes[0]?.id) === casinoId;

  return {
    ...prev,
    proveedores: nextProjected.proveedores,
    clientes: nextProjected.clientes,
    sedes: nextProjected.sedes,
    contratos: nextProjected.contratos,
    tarifarios: nextProjected.tarifarios,
    producciones: nextProjected.producciones,
    racionesServidas: nextProjected.racionesServidas,
    mermas: nextProjected.mermas,
    empleados: nextProjected.empleados,
    asistencias: nextProjected.asistencias,
    penalidades: nextProjected.penalidades,
    liquidaciones: nextProjected.liquidaciones,
    casinosData: nextCasinosData,
    ...(isCurrentActive
      ? {
          insumos: updatedSlice.insumos,
          categoriasPlato: updatedSlice.categoriasPlato,
          platos: updatedSlice.platos,
          recetas: updatedSlice.recetas,
          menusCompuestos: updatedSlice.menusCompuestos,
          ciclosMenu: updatedSlice.ciclosMenu,
          compras: updatedSlice.compras,
          movimientosStock: updatedSlice.movimientosStock,
          inventariosSemanales: updatedSlice.inventariosSemanales,
        }
      : {}),
  };
}

export function cloneCasinoCatalog(
  db: AppDatabase,
  sourceCasinoId: string,
  targetCasinoId: string,
  options: {
    copyMenus: boolean;
    copyInsumos: boolean;
    resetStockZero: boolean;
  }
): AppDatabase {
  const source = getCasinoDb(db, sourceCasinoId);
  const target = getCasinoDb(db, targetCasinoId);

  const nextInsumos = options.copyInsumos
    ? source.insumos.map((i) => ({
        ...i,
        stockActual: options.resetStockZero ? 0 : i.stockActual,
        consumoRealMes: options.resetStockZero ? 0 : i.consumoRealMes,
      }))
    : target.insumos;

  const nextCategorias = options.copyMenus
    ? [...source.categoriasPlato]
    : target.categoriasPlato;
  const nextPlatos = options.copyMenus
    ? source.platos.map((p) => ({ ...p }))
    : target.platos;
  const nextRecetas = options.copyMenus
    ? source.recetas.map((r) => ({
        ...r,
        ingredientes: r.ingredientes.map((ing) => ({ ...ing })),
      }))
    : target.recetas;
  const nextMenusCompuestos = options.copyMenus
    ? source.menusCompuestos.map((m) => ({
        ...m,
        platoIds: [...m.platoIds],
      }))
    : target.menusCompuestos;

  const nextTarget: CasinoDatabase = {
    ...target,
    insumos: nextInsumos,
    categoriasPlato: nextCategorias,
    platos: nextPlatos,
    recetas: nextRecetas,
    menusCompuestos: nextMenusCompuestos,
  };

  const nextCasinosData: Record<string, CasinoDatabase> = {
    ...(db.casinosData || {}),
    [targetCasinoId]: nextTarget,
  };

  const isActive = (db.activeCasinoId || db.sedes[0]?.id) === targetCasinoId;
  return {
    ...db,
    casinosData: nextCasinosData,
    ...(isActive
      ? {
          insumos: nextTarget.insumos,
          categoriasPlato: nextTarget.categoriasPlato,
          platos: nextTarget.platos,
          recetas: nextTarget.recetas,
          menusCompuestos: nextTarget.menusCompuestos,
        }
      : {}),
  };
}

export function createNewCasinoInDb(
  db: AppDatabase,
  params: {
    id: string;
    nombre: string;
    ciudad: string;
    region: string;
    capacidadComedor: number;
    clienteId: string;
    costoEnergiaMensual: number;
    costoLogisticaMensual: number;
    copyFromCasinoId?: string;
    copyMenus: boolean;
    copyInsumos: boolean;
    resetStockZero: boolean;
  }
): AppDatabase {
  const newSede: Sede = {
    id: params.id,
    clienteId: params.clienteId,
    nombre: params.nombre.trim(),
    ciudad: params.ciudad.trim(),
    region: params.region.trim(),
    capacidadComedor: Math.max(20, Number(params.capacidadComedor) || 150),
    costoEnergiaMensual: Math.max(0, Number(params.costoEnergiaMensual) || 950000),
    costoLogisticaMensual: Math.max(0, Number(params.costoLogisticaMensual) || 750000),
    activa: true,
  };

  const empty = buildEmptyCasinoDb(params.id);
  const withSede: AppDatabase = {
    ...db,
    sedes: [...db.sedes, newSede],
    casinosData: {
      ...(db.casinosData || {}),
      [params.id]: empty,
    },
  };

  if (params.copyFromCasinoId && (params.copyMenus || params.copyInsumos)) {
    return cloneCasinoCatalog(withSede, params.copyFromCasinoId, params.id, {
      copyMenus: params.copyMenus,
      copyInsumos: params.copyInsumos,
      resetStockZero: params.resetStockZero,
    });
  }

  return withSede;
}
