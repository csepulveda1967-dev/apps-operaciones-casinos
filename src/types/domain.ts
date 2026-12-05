export type SegmentoCliente =
  | 'Minería'
  | 'Hospitales y Clínicas'
  | 'Educación'
  | 'Corporativo'
  | 'Catering Institucional';

export type TipoDeServicio =
  | 'Desayuno'
  | 'Almuerzo'
  | 'Cena'
  | 'Colación'
  | 'Snack';

export type EstadoContrato = 'Vigente' | 'Por vencer' | 'Vencido';

export type UnidadMedida = 'kg' | 'L' | 'un';

export type Turno = 'Mañana' | 'Tarde' | 'Noche';

export type EstadoFactura = 'Emitida' | 'Enviada' | 'Pagada' | 'Vencida';

export type CategoriaPlato = string;

export type ClasificacionRentabilidad = 'Estrella' | 'Rentable' | 'Margen Bajo';

export interface Cliente {
  id: string;
  razonSocial: string;
  rut: string;
  segmento: SegmentoCliente;
  contactoNombre: string;
  contactoEmail: string;
  contactoTelefono: string;
  activo: boolean;
}

export interface Sede {
  id: string;
  clienteId: string;
  nombre: string;
  ciudad: string;
  region: string;
  capacidadComedor: number;
  costoEnergiaMensual: number;
  costoLogisticaMensual: number;
  activa: boolean;
}

export interface Tarifario {
  id: string;
  contratoId: string;
  tipoServicio: TipoDeServicio;
  tarifaRacion: number;
  racionesComprometidasDia: number;
}

export interface Contrato {
  id: string;
  codigo: string;
  clienteId: string;
  sedeId: string;
  fechaInicio: string; // YYYY-MM-DD
  fechaFin: string; // YYYY-MM-DD
  estado: EstadoContrato;
  condicionReajuste: string;
  fechaProximoReajuste: string; // YYYY-MM-DD
  porcentajeReajusteEstimado: number;
  penalidadIncumplimientoDesc: string;
  multaPorRacionFaltante: number;
  observaciones?: string;
}

export interface Proveedor {
  id: string;
  nombre: string;
  rut: string;
  contactoNombre: string;
  telefonoWhatsapp: string; // Formato +569XXXXXXXX
  email: string;
  categoriaPrincipal: Insumo['categoria'] | 'Multicategoría';
  condicionPago: string;
  diasEntrega: number;
  notas?: string;
}

export interface Insumo {
  id: string;
  codigo: string;
  nombre: string;
  categoria: 'Proteínas' | 'Abarrotes' | 'Lácteos' | 'Verduras y Frutas' | 'Bebestibles' | 'Desechables';
  unidad: UnidadMedida;
  precioUnitario: number; // En moneda global por unidad (kg, L, un)
  stockActual: number;
  stockMinimo: number;
  proveedor: string;
  proveedorId?: string;
  consumoTeoricoMes: number;
  consumoRealMes: number;
}

export interface Plato {
  id: string;
  codigo: string;
  nombre: string;
  categoria: CategoriaPlato;
  tipoServicio: TipoDeServicio;
  porcentajeMerma: number; // % de merma estándar de preparación (ej. 8 = 8%)
  activo: boolean;
}

export interface RecetaIngrediente {
  insumoId: string;
  gramajePorRacion: number; // en g si insumo es kg, ml si es L, un si es un
}

export interface Receta {
  id: string;
  platoId: string;
  rendimientoRaciones: number;
  tiempoPreparacionMin: number;
  instrucciones: string;
  ingredientes: RecetaIngrediente[];
}

export interface CicloDeMenu {
  id: string;
  contratoId: string;
  semana: number; // 1..4
  diaCiclo: number; // 1..20 (mínimo 10 días reales)
  tipoServicio: TipoDeServicio;
  platoId: string;
}

export interface MenuCompuesto {
  id: string;
  codigo: string;
  nombre: string;
  tipoServicio: TipoDeServicio;
  segmentoObjetivo: SegmentoCliente | 'General';
  platoIds: string[];
  margenObjetivoPct: number;
  costoIndirectoRacion: number;
  descripcion?: string;
}

export interface Compra {
  id: string;
  numeroOrden: string;
  fecha: string;
  insumoId: string;
  sedeId: string;
  cantidad: number;
  costoUnitario: number;
  costoTotal: number;
  proveedor: string;
  estado: 'Sugerida' | 'Emitida' | 'Recibida';
}

export interface MovimientoStock {
  id: string;
  fecha: string;
  insumoId: string;
  sedeId: string;
  tipo: 'Entrada' | 'Salida' | 'Merma' | 'Ajuste';
  cantidad: number;
  motivo: string;
  referencia?: string;
}

export interface InventarioSemanalLinea {
  insumoId: string;
  stockInicial: number;
  ingresosSemana: number;
  consumoSemana: number;
  mermaSemana: number;
  stockFinalFisico: number;
  cantidadSolicitada: number;
}

export interface InventarioSemanal {
  id: string;
  contratoId: string;
  sedeId: string;
  semanaLabel: string; // ej. "Semana 49 (30/11 – 06/12)"
  fechaInicio: string;
  fechaFin: string;
  encargadoNombre: string;
  fechaCierre?: string;
  estado: 'Abierto' | 'Cerrado' | 'Pedido Solicitado';
  observaciones?: string;
  lineas: InventarioSemanalLinea[];
}

export interface ProduccionDiaria {
  id: string;
  fecha: string; // YYYY-MM-DD
  contratoId: string;
  sedeId: string;
  tipoServicio: TipoDeServicio;
  platoId: string;
  racionesPlanificadas: number;
  racionesProducidas: number;
  costoIndirectoAsignado: number; // Prorrateo asignado o calculado
  responsable: string;
}

export interface RacionServida {
  id: string;
  produccionId: string;
  fecha: string;
  contratoId: string;
  sedeId: string;
  tipoServicio: TipoDeServicio;
  racionesServidas: number;
  ausenciasNoShow: number;
  racionesExtra: number;
  incidentes?: string;
}

export interface Merma {
  id: string;
  fecha: string;
  sedeId: string;
  tipoServicio: TipoDeServicio;
  platoId?: string;
  insumoId?: string;
  cantidadKgOUn: number;
  unidadLabel: string;
  costoEstimado: number;
  causa: 'Sobreproducción' | 'Vencimiento' | 'Error de cocción' | 'Devolución comensal' | 'Almacenamiento';
  observacion: string;
}

export interface Empleado {
  id: string;
  rut: string;
  nombre: string;
  cargo: 'Chef Administrador' | 'Maestro de Cocina' | 'Ayudante de Cocina' | 'Nutricionista' | 'Auxiliar de Servicio' | 'Bodeguero';
  sedeId: string;
  turnoAsignado: Turno;
  sueldoBaseMensual: number;
  horasContratoSemanales: number;
  activo: boolean;
}

export interface Asistencia {
  id: string;
  fecha: string;
  empleadoId: string;
  sedeId: string;
  turno: Turno;
  estado: 'Presente' | 'Ausente' | 'Licencia' | 'Atraso';
  horasTrabajadas: number;
  horasExtra: number;
}

export interface Penalidad {
  id: string;
  contratoId: string;
  fecha: string;
  periodo: string; // YYYY-MM
  concepto: string;
  monto: number;
  aplicadaEnLiquidacionId?: string;
}

export interface Liquidacion {
  id: string;
  numeroFactura: string;
  contratoId: string;
  periodo: string; // YYYY-MM
  fechaEmision: string;
  fechaVencimiento: string;
  fechaPago?: string;
  totalRacionesServidas: number;
  totalExtrasFacturables: number;
  subtotalServicios: number;
  subtotalExtras: number;
  totalPenalidades: number;
  montoTotal: number;
  estado: EstadoFactura;
}

export interface AlertaOperativa {
  id: string;
  tipo: 'Contrato' | 'Reajuste' | 'Stock' | 'Desviación' | 'Facturación' | 'Operación';
  severidad: 'alta' | 'media';
  titulo: string;
  detalle: string;
  modulo: NavSectionId;
}

export type NavSectionId =
  | 'dashboard'
  | 'contratos'
  | 'operacion'
  | 'menus'
  | 'inventario'
  | 'costos'
  | 'personal'
  | 'facturacion'
  | 'reportes';

export interface CasinoDatabase {
  casinoId: string; // Sede['id']
  insumos: Insumo[];
  categoriasPlato: string[];
  platos: Plato[];
  recetas: Receta[];
  menusCompuestos: MenuCompuesto[];
  ciclosMenu: CicloDeMenu[];
  compras: Compra[];
  movimientosStock: MovimientoStock[];
  inventariosSemanales: InventarioSemanal[];
}

export interface AppDatabase {
  activeCasinoId?: string;
  casinosData?: Record<string, CasinoDatabase>;
  clientes: Cliente[];
  sedes: Sede[];
  contratos: Contrato[];
  tarifarios: Tarifario[];
  insumos: Insumo[];
  proveedores: Proveedor[];
  categoriasPlato: string[];
  platos: Plato[];
  recetas: Receta[];
  ciclosMenu: CicloDeMenu[];
  menusCompuestos: MenuCompuesto[];
  compras: Compra[];
  movimientosStock: MovimientoStock[];
  inventariosSemanales: InventarioSemanal[];
  producciones: ProduccionDiaria[];
  racionesServidas: RacionServida[];
  mermas: Merma[];
  empleados: Empleado[];
  asistencias: Asistencia[];
  penalidades: Penalidad[];
  liquidaciones: Liquidacion[];
}
