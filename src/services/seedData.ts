import {
  AppDatabase,
  Asistencia,
  CasinoDatabase,
  CicloDeMenu,
  Cliente,
  Compra,
  Contrato,
  Empleado,
  Insumo,
  InventarioSemanal,
  Liquidacion,
  MenuCompuesto,
  Merma,
  MovimientoStock,
  Penalidad,
  Plato,
  ProduccionDiaria,
  Proveedor,
  RacionServida,
  Receta,
  Sede,
  Tarifario,
  TipoDeServicio,
} from '../types/domain';
import {
  calcularEstadoContrato,
  calcularFacturacionPeriodo,
  getLocalTodayISO,
  shiftDaysISO,
} from './calculations';

function getPreviousMonths(refISO: string): [string, string] {
  const [y, m] = refISO.split('-').map(Number);
  const d1 = new Date(y, m - 2, 1); // mes anterior (cerrado)
  const d2 = new Date(y, m - 3, 1); // hace 2 meses (cerrado)
  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  return [fmt(d2), fmt(d1)];
}

export function createSeedDatabase(): AppDatabase {
  const today = getLocalTodayISO();
  const [mesAnterior2, mesAnterior1] = getPreviousMonths(today);

  const clientes: Cliente[] = [
    {
      id: 'cli-1',
      razonSocial: 'Minera Atacama Sur S.A.',
      rut: '76.412.890-3',
      segmento: 'Minería',
      contactoNombre: 'Rodrigo Fuentes',
      contactoEmail: 'rfuentes@atacamamineria.cl',
      contactoTelefono: '+56 9 8412 3300',
      activo: true,
    },
    {
      id: 'cli-2',
      razonSocial: 'Constructora Andina Proyectos Ltda.',
      rut: '77.190.442-1',
      segmento: 'Minería',
      contactoNombre: 'Carolina Méndez',
      contactoEmail: 'cmendez@andinaproyectos.cl',
      contactoTelefono: '+56 9 7221 9012',
      activo: true,
    },
    {
      id: 'cli-3',
      razonSocial: 'Red Clínica Los Robles',
      rut: '96.883.120-5',
      segmento: 'Hospitales y Clínicas',
      contactoNombre: 'Dra. Patricia Salinas',
      contactoEmail: 'psalinas@clinicalosrobles.cl',
      contactoTelefono: '+56 2 2480 6100',
      activo: true,
    },
    {
      id: 'cli-4',
      razonSocial: 'Fundación Educacional Pacífico',
      rut: '65.310.774-8',
      segmento: 'Educación',
      contactoNombre: 'Marcelo Arancibia',
      contactoEmail: 'marancibia@fundacionpacifico.cl',
      contactoTelefono: '+56 32 254 8890',
      activo: true,
    },
    {
      id: 'cli-5',
      razonSocial: 'Banco Metropolitano S.A.',
      rut: '97.018.300-K',
      segmento: 'Corporativo',
      contactoNombre: 'Andrea Villalobos',
      contactoEmail: 'avillalobos@bancometro.cl',
      contactoTelefono: '+56 2 2690 4411',
      activo: true,
    },
    {
      id: 'cli-6',
      razonSocial: 'Parque Logístico Industrial Sur S.A.',
      rut: '76.905.118-2',
      segmento: 'Catering Institucional',
      contactoNombre: 'Héctor Gómez',
      contactoEmail: 'hgomez@parquelogistico.cl',
      contactoTelefono: '+56 9 6530 1120',
      activo: true,
    },
  ];

  const sedes: Sede[] = [
    {
      id: 'sed-1',
      clienteId: 'cli-1',
      nombre: 'Faena Cordillera 3200m',
      ciudad: 'Copiapó',
      region: 'Atacama',
      capacidadComedor: 420,
      costoEnergiaMensual: 2450000,
      costoLogisticaMensual: 3100000,
      activa: true,
    },
    {
      id: 'sed-2',
      clienteId: 'cli-2',
      nombre: 'Campamento Salar Norte',
      ciudad: 'Diego de Almagro',
      region: 'Atacama',
      capacidadComedor: 260,
      costoEnergiaMensual: 1680000,
      costoLogisticaMensual: 2250000,
      activa: true,
    },
    {
      id: 'sed-3',
      clienteId: 'cli-3',
      nombre: 'Hospital Central Santiago',
      ciudad: 'Providencia',
      region: 'Metropolitana',
      capacidadComedor: 350,
      costoEnergiaMensual: 1850000,
      costoLogisticaMensual: 1200000,
      activa: true,
    },
    {
      id: 'sed-4',
      clienteId: 'cli-4',
      nombre: 'Campus Universitario Valparaíso',
      ciudad: 'Valparaíso',
      region: 'Valparaíso',
      capacidadComedor: 400,
      costoEnergiaMensual: 1320000,
      costoLogisticaMensual: 980000,
      activa: true,
    },
    {
      id: 'sed-5',
      clienteId: 'cli-5',
      nombre: 'Torre Corporativa Las Condes',
      ciudad: 'Las Condes',
      region: 'Metropolitana',
      capacidadComedor: 280,
      costoEnergiaMensual: 1150000,
      costoLogisticaMensual: 850000,
      activa: true,
    },
    {
      id: 'sed-6',
      clienteId: 'cli-6',
      nombre: 'Centro Distribución Maipú',
      ciudad: 'Maipú',
      region: 'Metropolitana',
      capacidadComedor: 220,
      costoEnergiaMensual: 940000,
      costoLogisticaMensual: 760000,
      activa: true,
    },
  ];

  const rawContratos: Omit<Contrato, 'estado'>[] = [
    {
      id: 'cnt-1',
      codigo: 'CNT-MIN-01',
      clienteId: 'cli-1',
      sedeId: 'sed-1',
      fechaInicio: shiftDaysISO(today, -280),
      fechaFin: shiftDaysISO(today, 240),
      condicionReajuste: 'IPC semestral + 1,5% operacional',
      fechaProximoReajuste: shiftDaysISO(today, 48),
      porcentajeReajusteEstimado: 4.2,
      penalidadIncumplimientoDesc: 'Multa de $6.500 por ración comprometida no entregada sobre 3% tolerancia.',
      multaPorRacionFaltante: 6500,
      observaciones: 'Servicio continuo 24/7 en altura geográfica.',
    },
    {
      id: 'cnt-2',
      codigo: 'CNT-MIN-02',
      clienteId: 'cli-2',
      sedeId: 'sed-2',
      fechaInicio: shiftDaysISO(today, -340),
      fechaFin: shiftDaysISO(today, 22), // Por vencer
      condicionReajuste: 'Variación IPC trimestral',
      fechaProximoReajuste: shiftDaysISO(today, 10), // Alerta reajuste
      porcentajeReajusteEstimado: 3.1,
      penalidadIncumplimientoDesc: 'Descuento 5% facturación diaria ante quiebre de menú.',
      multaPorRacionFaltante: 5500,
      observaciones: 'En mesa de negociación para extensión 12 meses.',
    },
    {
      id: 'cnt-3',
      codigo: 'CNT-SAL-01',
      clienteId: 'cli-3',
      sedeId: 'sed-3',
      fechaInicio: shiftDaysISO(today, -190),
      fechaFin: shiftDaysISO(today, 320),
      condicionReajuste: 'UF anual según contrato marco salud',
      fechaProximoReajuste: shiftDaysISO(today, 95),
      porcentajeReajusteEstimado: 3.8,
      penalidadIncumplimientoDesc: 'Multa 2 UF por desviación microbiológica o retraso > 20 min.',
      multaPorRacionFaltante: 5000,
      observaciones: 'Incluye dietas terapéuticas y funcionarios.',
    },
    {
      id: 'cnt-4',
      codigo: 'CNT-EDU-01',
      clienteId: 'cli-4',
      sedeId: 'sed-4',
      fechaInicio: shiftDaysISO(today, -210),
      fechaFin: shiftDaysISO(today, 155),
      condicionReajuste: 'IPC anual marzo',
      fechaProximoReajuste: shiftDaysISO(today, 88),
      porcentajeReajusteEstimado: 4.0,
      penalidadIncumplimientoDesc: 'Descuento 100% valor ración no servida por falla logística.',
      multaPorRacionFaltante: 3800,
      observaciones: 'Operación de lunes a sábado.',
    },
    {
      id: 'cnt-5',
      codigo: 'CNT-COR-01',
      clienteId: 'cli-5',
      sedeId: 'sed-5',
      fechaInicio: shiftDaysISO(today, -325),
      fechaFin: shiftDaysISO(today, 38), // Por vencer
      condicionReajuste: 'IPC semestral enero / julio',
      fechaProximoReajuste: shiftDaysISO(today, 25), // Alerta reajuste
      porcentajeReajusteEstimado: 2.9,
      penalidadIncumplimientoDesc: 'Multa $4.500 por quiebre de stock en línea ejecutiva.',
      multaPorRacionFaltante: 4500,
      observaciones: 'Casino corporativo con barra de ensaladas.',
    },
    {
      id: 'cnt-6',
      codigo: 'CNT-CAT-01',
      clienteId: 'cli-6',
      sedeId: 'sed-6',
      fechaInicio: shiftDaysISO(today, -370),
      fechaFin: shiftDaysISO(today, -7), // Vencido
      condicionReajuste: 'IPC anual',
      fechaProximoReajuste: shiftDaysISO(today, -7),
      porcentajeReajusteEstimado: 3.5,
      penalidadIncumplimientoDesc: 'Multa $4.000 por entrega fuera de ventana horaria.',
      multaPorRacionFaltante: 4000,
      observaciones: 'Opera bajo prórroga tácita mientras se firma adenda.',
    },
  ];

  const contratos: Contrato[] = rawContratos.map((c) => ({
    ...c,
    estado: calcularEstadoContrato(c.fechaFin, today),
  }));

  const tarifarios: Tarifario[] = [
    // CNT-MIN-01
    { id: 'tar-1', contratoId: 'cnt-1', tipoServicio: 'Desayuno', tarifaRacion: 3900, racionesComprometidasDia: 180 },
    { id: 'tar-2', contratoId: 'cnt-1', tipoServicio: 'Almuerzo', tarifaRacion: 6450, racionesComprometidasDia: 220 },
    { id: 'tar-3', contratoId: 'cnt-1', tipoServicio: 'Cena', tarifaRacion: 6150, racionesComprometidasDia: 160 },
    { id: 'tar-4', contratoId: 'cnt-1', tipoServicio: 'Colación', tarifaRacion: 2950, racionesComprometidasDia: 140 },
    // CNT-MIN-02
    { id: 'tar-5', contratoId: 'cnt-2', tipoServicio: 'Desayuno', tarifaRacion: 3750, racionesComprometidasDia: 110 },
    { id: 'tar-6', contratoId: 'cnt-2', tipoServicio: 'Almuerzo', tarifaRacion: 6200, racionesComprometidasDia: 140 },
    { id: 'tar-7', contratoId: 'cnt-2', tipoServicio: 'Cena', tarifaRacion: 5900, racionesComprometidasDia: 110 },
    // CNT-SAL-01
    { id: 'tar-8', contratoId: 'cnt-3', tipoServicio: 'Desayuno', tarifaRacion: 3100, racionesComprometidasDia: 130 },
    { id: 'tar-9', contratoId: 'cnt-3', tipoServicio: 'Almuerzo', tarifaRacion: 5350, racionesComprometidasDia: 190 },
    { id: 'tar-10', contratoId: 'cnt-3', tipoServicio: 'Cena', tarifaRacion: 4950, racionesComprometidasDia: 120 },
    { id: 'tar-11', contratoId: 'cnt-3', tipoServicio: 'Colación', tarifaRacion: 2450, racionesComprometidasDia: 80 },
    // CNT-EDU-01
    { id: 'tar-12', contratoId: 'cnt-4', tipoServicio: 'Desayuno', tarifaRacion: 2400, racionesComprometidasDia: 120 },
    { id: 'tar-13', contratoId: 'cnt-4', tipoServicio: 'Almuerzo', tarifaRacion: 4150, racionesComprometidasDia: 240 },
    { id: 'tar-14', contratoId: 'cnt-4', tipoServicio: 'Snack', tarifaRacion: 1750, racionesComprometidasDia: 90 },
    // CNT-COR-01
    { id: 'tar-15', contratoId: 'cnt-5', tipoServicio: 'Almuerzo', tarifaRacion: 5600, racionesComprometidasDia: 210 },
    { id: 'tar-16', contratoId: 'cnt-5', tipoServicio: 'Colación', tarifaRacion: 2700, racionesComprometidasDia: 70 },
    { id: 'tar-17', contratoId: 'cnt-5', tipoServicio: 'Snack', tarifaRacion: 2100, racionesComprometidasDia: 60 },
    // CNT-CAT-01
    { id: 'tar-18', contratoId: 'cnt-6', tipoServicio: 'Almuerzo', tarifaRacion: 4350, racionesComprometidasDia: 160 },
    { id: 'tar-19', contratoId: 'cnt-6', tipoServicio: 'Colación', tarifaRacion: 2550, racionesComprometidasDia: 100 },
  ];

  const proveedores: Proveedor[] = [
    { id: 'prv-1', nombre: 'Agrosuper Institucional', rut: '96.522.410-8', contactoNombre: 'Felipe Valdivia', telefonoWhatsapp: '+56982341120', email: 'ventas@agrosuperinst.cl', categoriaPrincipal: 'Proteínas', condicionPago: '30 días', diasEntrega: 2, notas: 'Entrega refrigerada lunes, miércoles y viernes.' },
    { id: 'prv-2', nombre: 'Carnes Cordillera', rut: '76.881.209-4', contactoNombre: 'Rodrigo Sepúlveda', telefonoWhatsapp: '+56991452280', email: 'pedidos@carnescordillera.cl', categoriaPrincipal: 'Proteínas', condicionPago: '30 días', diasEntrega: 2, notas: 'Cortes al vacío certificados.' },
    { id: 'prv-3', nombre: 'Pesquera Austral', rut: '77.309.512-1', contactoNombre: 'Ximena Soto', telefonoWhatsapp: '+56978823410', email: 'comercial@pesqueraaustral.cl', categoriaPrincipal: 'Proteínas', condicionPago: '15 días', diasEntrega: 2, notas: 'Salmón fresco y congelado IQF.' },
    { id: 'prv-4', nombre: 'Avícola Valle Central', rut: '76.192.880-5', contactoNombre: 'Marco Antonio Díaz', telefonoWhatsapp: '+56965432190', email: 'pedidos@avicolavalle.cl', categoriaPrincipal: 'Proteínas', condicionPago: '15 días', diasEntrega: 1, notas: 'Bandejas de 30 huevos primera.' },
    { id: 'prv-5', nombre: 'Distribuidora Mayorista Sur', rut: '96.912.334-K', contactoNombre: 'Lorena Morales', telefonoWhatsapp: '+56994418870', email: 'bodega@mayoristasur.cl', categoriaPrincipal: 'Abarrotes', condicionPago: '45 días', diasEntrega: 2, notas: 'Despacho consolidado por pallet.' },
    { id: 'prv-6', nombre: 'Vega Lo Valledor Directo', rut: '77.041.662-3', contactoNombre: 'Hernán Paredes', telefonoWhatsapp: '+56987765540', email: 'frutas@valledordirecto.cl', categoriaPrincipal: 'Verduras y Frutas', condicionPago: 'Contado / 15 días', diasEntrega: 1, notas: 'Pedidos antes de las 18:00 llegan a las 07:00.' },
    { id: 'prv-7', nombre: 'Frutícola Maule', rut: '76.733.190-7', contactoNombre: 'Claudia Ibáñez', telefonoWhatsapp: '+56971129903', email: 'ventas@fruticolamaule.cl', categoriaPrincipal: 'Verduras y Frutas', condicionPago: '30 días', diasEntrega: 2 },
    { id: 'prv-8', nombre: 'Lácteos del Sur', rut: '96.640.512-9', contactoNombre: 'Gonzalo Rojas', telefonoWhatsapp: '+56983310045', email: 'institucional@lacteossur.cl', categoriaPrincipal: 'Lácteos', condicionPago: '30 días', diasEntrega: 2 },
    { id: 'prv-9', nombre: 'Panificadora Central', rut: '76.228.911-2', contactoNombre: 'Teresa Contreras', telefonoWhatsapp: '+56968894412', email: 'despachos@panificadoracentral.cl', categoriaPrincipal: 'Abarrotes', condicionPago: '15 días', diasEntrega: 1, notas: 'Reparto diario matinal 05:30 AM.' },
    { id: 'prv-10', nombre: 'Embotelladora Nacional', rut: '96.710.223-6', contactoNombre: 'Javier Muñoz', telefonoWhatsapp: '+56995501122', email: 'canalhoreca@embonacional.cl', categoriaPrincipal: 'Bebestibles', condicionPago: '30 días', diasEntrega: 3 },
    { id: 'prv-11', nombre: 'EcoPack Chile', rut: '77.519.830-4', contactoNombre: 'Valeria Reyes', telefonoWhatsapp: '+56974458891', email: 'ventas@ecopackchile.cl', categoriaPrincipal: 'Desechables', condicionPago: '30 días', diasEntrega: 3 },
  ];

  const insumos: Insumo[] = [
    { id: 'ins-1', codigo: 'INS-001', nombre: 'Pechuga de pollo sin hueso', categoria: 'Proteínas', unidad: 'kg', precioUnitario: 4890, stockActual: 185, stockMinimo: 120, proveedor: 'Agrosuper Institucional', proveedorId: 'prv-1', consumoTeoricoMes: 920, consumoRealMes: 952 },
    { id: 'ins-2', codigo: 'INS-002', nombre: 'Posta negra vacuno', categoria: 'Proteínas', unidad: 'kg', precioUnitario: 8990, stockActual: 78, stockMinimo: 95, proveedor: 'Carnes Cordillera', proveedorId: 'prv-2', consumoTeoricoMes: 640, consumoRealMes: 704 },
    { id: 'ins-3', codigo: 'INS-003', nombre: 'Filete de salmón fresco', categoria: 'Proteínas', unidad: 'kg', precioUnitario: 12400, stockActual: 42, stockMinimo: 50, proveedor: 'Pesquera Austral', proveedorId: 'prv-3', consumoTeoricoMes: 310, consumoRealMes: 339 },
    { id: 'ins-4', codigo: 'INS-004', nombre: 'Lomo centro de cerdo', categoria: 'Proteínas', unidad: 'kg', precioUnitario: 5250, stockActual: 130, stockMinimo: 80, proveedor: 'Agrosuper Institucional', proveedorId: 'prv-1', consumoTeoricoMes: 480, consumoRealMes: 491 },
    { id: 'ins-5', codigo: 'INS-005', nombre: 'Huevo gallina primera', categoria: 'Proteínas', unidad: 'un', precioUnitario: 235, stockActual: 3400, stockMinimo: 2500, proveedor: 'Avícola Valle Central', proveedorId: 'prv-4', consumoTeoricoMes: 18500, consumoRealMes: 19120 },
    { id: 'ins-6', codigo: 'INS-006', nombre: 'Arroz grado 1 largo ancho', categoria: 'Abarrotes', unidad: 'kg', precioUnitario: 1450, stockActual: 520, stockMinimo: 300, proveedor: 'Distribuidora Mayorista Sur', proveedorId: 'prv-5', consumoTeoricoMes: 1420, consumoRealMes: 1445 },
    { id: 'ins-7', codigo: 'INS-007', nombre: 'Fideos tallarín N°77', categoria: 'Abarrotes', unidad: 'kg', precioUnitario: 1620, stockActual: 290, stockMinimo: 180, proveedor: 'Distribuidora Mayorista Sur', proveedorId: 'prv-5', consumoTeoricoMes: 760, consumoRealMes: 782 },
    { id: 'ins-8', codigo: 'INS-008', nombre: 'Lentejas 6mm seleccionadas', categoria: 'Abarrotes', unidad: 'kg', precioUnitario: 2380, stockActual: 160, stockMinimo: 100, proveedor: 'Distribuidora Mayorista Sur', proveedorId: 'prv-5', consumoTeoricoMes: 410, consumoRealMes: 418 },
    { id: 'ins-9', codigo: 'INS-009', nombre: 'Aceite maravilla refinado', categoria: 'Abarrotes', unidad: 'L', precioUnitario: 2350, stockActual: 110, stockMinimo: 140, proveedor: 'Distribuidora Mayorista Sur', proveedorId: 'prv-5', consumoTeoricoMes: 520, consumoRealMes: 572 },
    { id: 'ins-10', codigo: 'INS-010', nombre: 'Papa lavada primera', categoria: 'Verduras y Frutas', unidad: 'kg', precioUnitario: 1150, stockActual: 680, stockMinimo: 400, proveedor: 'Vega Lo Valledor Directo', proveedorId: 'prv-6', consumoTeoricoMes: 2150, consumoRealMes: 2230 },
    { id: 'ins-11', codigo: 'INS-011', nombre: 'Tomate larga vida', categoria: 'Verduras y Frutas', unidad: 'kg', precioUnitario: 1690, stockActual: 210, stockMinimo: 150, proveedor: 'Vega Lo Valledor Directo', proveedorId: 'prv-6', consumoTeoricoMes: 890, consumoRealMes: 925 },
    { id: 'ins-12', codigo: 'INS-012', nombre: 'Lechuga escarola hidropónica', categoria: 'Verduras y Frutas', unidad: 'un', precioUnitario: 850, stockActual: 340, stockMinimo: 250, proveedor: 'Vega Lo Valledor Directo', proveedorId: 'prv-6', consumoTeoricoMes: 1560, consumoRealMes: 1605 },
    { id: 'ins-13', codigo: 'INS-013', nombre: 'Cebolla guarda morada', categoria: 'Verduras y Frutas', unidad: 'kg', precioUnitario: 1080, stockActual: 290, stockMinimo: 180, proveedor: 'Vega Lo Valledor Directo', proveedorId: 'prv-6', consumoTeoricoMes: 740, consumoRealMes: 758 },
    { id: 'ins-14', codigo: 'INS-014', nombre: 'Zanahoria primera', categoria: 'Verduras y Frutas', unidad: 'kg', precioUnitario: 980, stockActual: 240, stockMinimo: 160, proveedor: 'Vega Lo Valledor Directo', proveedorId: 'prv-6', consumoTeoricoMes: 690, consumoRealMes: 710 },
    { id: 'ins-15', codigo: 'INS-015', nombre: 'Manzana roja exportación', categoria: 'Verduras y Frutas', unidad: 'kg', precioUnitario: 1580, stockActual: 310, stockMinimo: 200, proveedor: 'Frutícola Maule', proveedorId: 'prv-7', consumoTeoricoMes: 1200, consumoRealMes: 1228 },
    { id: 'ins-16', codigo: 'INS-016', nombre: 'Leche entera fluida', categoria: 'Lácteos', unidad: 'L', precioUnitario: 1180, stockActual: 410, stockMinimo: 280, proveedor: 'Lácteos del Sur', proveedorId: 'prv-8', consumoTeoricoMes: 1650, consumoRealMes: 1690 },
    { id: 'ins-17', codigo: 'INS-017', nombre: 'Queso gauda laminado', categoria: 'Lácteos', unidad: 'kg', precioUnitario: 7850, stockActual: 58, stockMinimo: 70, proveedor: 'Lácteos del Sur', proveedorId: 'prv-8', consumoTeoricoMes: 320, consumoRealMes: 332 },
    { id: 'ins-18', codigo: 'INS-018', nombre: 'Pan marraqueta / hallulla', categoria: 'Abarrotes', unidad: 'un', precioUnitario: 195, stockActual: 1800, stockMinimo: 1500, proveedor: 'Panificadora Central', proveedorId: 'prv-9', consumoTeoricoMes: 26000, consumoRealMes: 26450 },
    { id: 'ins-19', codigo: 'INS-019', nombre: 'Jugo néctar individual 200ml', categoria: 'Bebestibles', unidad: 'un', precioUnitario: 340, stockActual: 2900, stockMinimo: 1800, proveedor: 'Embotelladora Nacional', proveedorId: 'prv-10', consumoTeoricoMes: 11200, consumoRealMes: 11380 },
    { id: 'ins-20', codigo: 'INS-020', nombre: 'Envase térmico biodegradable', categoria: 'Desechables', unidad: 'un', precioUnitario: 260, stockActual: 3100, stockMinimo: 2000, proveedor: 'EcoPack Chile', proveedorId: 'prv-11', consumoTeoricoMes: 12400, consumoRealMes: 12650 },
  ];

  const categoriasPlato: string[] = [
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

  const platos: Plato[] = [
    { id: 'plt-1', codigo: 'PLT-01', nombre: 'Pollo asado al romero con arroz primavera', categoria: 'Almuerzos', tipoServicio: 'Almuerzo', porcentajeMerma: 7, activo: true },
    { id: 'plt-2', codigo: 'PLT-02', nombre: 'Lomo de cerdo a la mostaza con puré rústico', categoria: 'Platos principales', tipoServicio: 'Almuerzo', porcentajeMerma: 8, activo: true },
    { id: 'plt-3', codigo: 'PLT-03', nombre: 'Guiso de lentejas con sofrito y longaniza', categoria: 'Almuerzos', tipoServicio: 'Almuerzo', porcentajeMerma: 5, activo: true },
    { id: 'plt-4', codigo: 'PLT-04', nombre: 'Carne mechada al jugo con tallarines', categoria: 'Platos principales', tipoServicio: 'Almuerzo', porcentajeMerma: 10, activo: true },
    { id: 'plt-5', codigo: 'PLT-05', nombre: 'Salmón a la plancha con papas doradas y ensalada', categoria: 'Platos principales', tipoServicio: 'Almuerzo', porcentajeMerma: 9, activo: true },
    { id: 'plt-6', codigo: 'PLT-06', nombre: 'Pollo a la plancha con ensalada chilena y arroz', categoria: 'Cenas', tipoServicio: 'Cena', porcentajeMerma: 7, activo: true },
    { id: 'plt-7', codigo: 'PLT-07', nombre: 'Carbonada tradicional de vacuno con verduras', categoria: 'Cenas', tipoServicio: 'Cena', porcentajeMerma: 8, activo: true },
    { id: 'plt-8', codigo: 'PLT-08', nombre: 'Tallarines con salsa boloñesa de vacuno', categoria: 'Cenas', tipoServicio: 'Cena', porcentajeMerma: 6, activo: true },
    { id: 'plt-9', codigo: 'PLT-09', nombre: 'Desayuno energético: pan con queso, huevos revueltos y leche', categoria: 'Desayunos', tipoServicio: 'Desayuno', porcentajeMerma: 4, activo: true },
    { id: 'plt-10', codigo: 'PLT-10', nombre: 'Desayuno clásico: sándwich ave queso, fruta y leche', categoria: 'Desayunos', tipoServicio: 'Desayuno', porcentajeMerma: 5, activo: true },
    { id: 'plt-11', codigo: 'PLT-11', nombre: 'Box lunch faena: sándwich carne queso, manzana y néctar', categoria: 'Colaciones', tipoServicio: 'Colación', porcentajeMerma: 3, activo: true },
    { id: 'plt-12', codigo: 'PLT-12', nombre: 'Snack saludable: pan integral queso, manzana y jugo', categoria: 'Colaciones', tipoServicio: 'Snack', porcentajeMerma: 3, activo: true },
    { id: 'plt-13', codigo: 'PLT-13', nombre: 'Crema de zanahoria y papa con crutones', categoria: 'Sopas', tipoServicio: 'Almuerzo', porcentajeMerma: 6, activo: true },
    { id: 'plt-14', codigo: 'PLT-14', nombre: 'Ensalada chilena fresca (tomate, cebolla, lechuga)', categoria: 'Ensaladas', tipoServicio: 'Almuerzo', porcentajeMerma: 8, activo: true },
    { id: 'plt-15', codigo: 'PLT-15', nombre: 'Compota tibia de manzana con leche asada ligera', categoria: 'Postres', tipoServicio: 'Almuerzo', porcentajeMerma: 5, activo: true },
    { id: 'plt-16', codigo: 'PLT-16', nombre: 'Omelette de queso y tomate (plato extra / alternativa)', categoria: 'Platos extras', tipoServicio: 'Cena', porcentajeMerma: 5, activo: true },
    { id: 'plt-17', codigo: 'PLT-17', nombre: 'Servicio cafetería: leche caliente, sándwich aliado y fruta', categoria: 'Cafetería', tipoServicio: 'Snack', porcentajeMerma: 3, activo: true },
  ];

  const recetas: Receta[] = [
    {
      id: 'rec-1',
      platoId: 'plt-1',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 55,
      instrucciones: 'Marinar pechuga con hierbas, hornear a 180°C. Preparar arroz graneado con zanahoria en brunoise.',
      ingredientes: [
        { insumoId: 'ins-1', gramajePorRacion: 190 },
        { insumoId: 'ins-6', gramajePorRacion: 110 },
        { insumoId: 'ins-14', gramajePorRacion: 50 },
        { insumoId: 'ins-13', gramajePorRacion: 30 },
        { insumoId: 'ins-9', gramajePorRacion: 15 },
        { insumoId: 'ins-12', gramajePorRacion: 0.25 },
      ],
    },
    {
      id: 'rec-2',
      platoId: 'plt-2',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 65,
      instrucciones: 'Sellar lomo en plancha y terminar en horno. Cocer papas y moler con leche tibia.',
      ingredientes: [
        { insumoId: 'ins-4', gramajePorRacion: 190 },
        { insumoId: 'ins-10', gramajePorRacion: 240 },
        { insumoId: 'ins-16', gramajePorRacion: 60 },
        { insumoId: 'ins-9', gramajePorRacion: 15 },
        { insumoId: 'ins-11', gramajePorRacion: 70 },
      ],
    },
    {
      id: 'rec-3',
      platoId: 'plt-3',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 70,
      instrucciones: 'Remojar lentejas, cocer con sofrito de cebolla, zanahoria y papa en cubos.',
      ingredientes: [
        { insumoId: 'ins-8', gramajePorRacion: 110 },
        { insumoId: 'ins-6', gramajePorRacion: 45 },
        { insumoId: 'ins-10', gramajePorRacion: 90 },
        { insumoId: 'ins-14', gramajePorRacion: 50 },
        { insumoId: 'ins-13', gramajePorRacion: 45 },
        { insumoId: 'ins-9', gramajePorRacion: 15 },
        { insumoId: 'ins-15', gramajePorRacion: 140 },
      ],
    },
    {
      id: 'rec-4',
      platoId: 'plt-4',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 120,
      instrucciones: 'Brasear posta negra por 90 minutos con cebolla y zanahoria; acompañar con pasta al dente.',
      ingredientes: [
        { insumoId: 'ins-2', gramajePorRacion: 210 },
        { insumoId: 'ins-7', gramajePorRacion: 120 },
        { insumoId: 'ins-13', gramajePorRacion: 60 },
        { insumoId: 'ins-14', gramajePorRacion: 50 },
        { insumoId: 'ins-11', gramajePorRacion: 80 },
        { insumoId: 'ins-9', gramajePorRacion: 18 },
      ],
    },
    {
      id: 'rec-5',
      platoId: 'plt-5',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 40,
      instrucciones: 'Sellar filete de salmón por piel, dorar papas en horno y servir con ensalada fresca.',
      ingredientes: [
        { insumoId: 'ins-3', gramajePorRacion: 210 },
        { insumoId: 'ins-10', gramajePorRacion: 200 },
        { insumoId: 'ins-11', gramajePorRacion: 90 },
        { insumoId: 'ins-12', gramajePorRacion: 0.3 },
        { insumoId: 'ins-9', gramajePorRacion: 20 },
      ],
    },
    {
      id: 'rec-6',
      platoId: 'plt-6',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 45,
      instrucciones: 'Grillar pechuga de pollo, acompañar con arroz blanco y ensalada de tomate con cebolla.',
      ingredientes: [
        { insumoId: 'ins-1', gramajePorRacion: 180 },
        { insumoId: 'ins-6', gramajePorRacion: 100 },
        { insumoId: 'ins-11', gramajePorRacion: 110 },
        { insumoId: 'ins-13', gramajePorRacion: 40 },
        { insumoId: 'ins-9', gramajePorRacion: 12 },
      ],
    },
    {
      id: 'rec-7',
      platoId: 'plt-7',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 75,
      instrucciones: 'Saltear cubos de vacuno, incorporar verduras picadas, papa y arroz en caldo concentrado.',
      ingredientes: [
        { insumoId: 'ins-2', gramajePorRacion: 165 },
        { insumoId: 'ins-10', gramajePorRacion: 150 },
        { insumoId: 'ins-14', gramajePorRacion: 60 },
        { insumoId: 'ins-13', gramajePorRacion: 45 },
        { insumoId: 'ins-6', gramajePorRacion: 40 },
        { insumoId: 'ins-9', gramajePorRacion: 12 },
      ],
    },
    {
      id: 'rec-8',
      platoId: 'plt-8',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 50,
      instrucciones: 'Preparar salsa boloñesa con carne molida de posta, tomate y cebolla; mezclar con tallarines.',
      ingredientes: [
        { insumoId: 'ins-2', gramajePorRacion: 160 },
        { insumoId: 'ins-7', gramajePorRacion: 125 },
        { insumoId: 'ins-11', gramajePorRacion: 110 },
        { insumoId: 'ins-13', gramajePorRacion: 40 },
        { insumoId: 'ins-9', gramajePorRacion: 15 },
      ],
    },
    {
      id: 'rec-9',
      platoId: 'plt-9',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 20,
      instrucciones: 'Servir dos unidades de pan fresco con queso laminado, dos huevos revueltos y leche caliente.',
      ingredientes: [
        { insumoId: 'ins-18', gramajePorRacion: 2 },
        { insumoId: 'ins-17', gramajePorRacion: 40 },
        { insumoId: 'ins-5', gramajePorRacion: 2 },
        { insumoId: 'ins-16', gramajePorRacion: 250 },
      ],
    },
    {
      id: 'rec-10',
      platoId: 'plt-10',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 20,
      instrucciones: 'Armar sándwich en pan fresco con pechuga desmenuzada y queso; acompañar con fruta y lácteo.',
      ingredientes: [
        { insumoId: 'ins-18', gramajePorRacion: 1.5 },
        { insumoId: 'ins-1', gramajePorRacion: 80 },
        { insumoId: 'ins-17', gramajePorRacion: 30 },
        { insumoId: 'ins-16', gramajePorRacion: 250 },
        { insumoId: 'ins-15', gramajePorRacion: 150 },
      ],
    },
    {
      id: 'rec-11',
      platoId: 'plt-11',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 15,
      instrucciones: 'Envasar sándwich de carne laminada con queso en empaque térmico junto a manzana y jugo.',
      ingredientes: [
        { insumoId: 'ins-18', gramajePorRacion: 1.5 },
        { insumoId: 'ins-2', gramajePorRacion: 90 },
        { insumoId: 'ins-17', gramajePorRacion: 30 },
        { insumoId: 'ins-15', gramajePorRacion: 160 },
        { insumoId: 'ins-19', gramajePorRacion: 1 },
        { insumoId: 'ins-20', gramajePorRacion: 1 },
      ],
    },
    {
      id: 'rec-12',
      platoId: 'plt-12',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 10,
      instrucciones: 'Preparar colación ligera con pan, queso, fruta lavada y jugo individual.',
      ingredientes: [
        { insumoId: 'ins-18', gramajePorRacion: 1 },
        { insumoId: 'ins-17', gramajePorRacion: 35 },
        { insumoId: 'ins-15', gramajePorRacion: 150 },
        { insumoId: 'ins-19', gramajePorRacion: 1 },
        { insumoId: 'ins-20', gramajePorRacion: 1 },
      ],
    },
    {
      id: 'rec-13',
      platoId: 'plt-13',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 35,
      instrucciones: 'Saltear cebolla y zanahoria, cocer con papa y procesar con leche tibia.',
      ingredientes: [
        { insumoId: 'ins-14', gramajePorRacion: 120 },
        { insumoId: 'ins-10', gramajePorRacion: 80 },
        { insumoId: 'ins-13', gramajePorRacion: 30 },
        { insumoId: 'ins-16', gramajePorRacion: 50 },
        { insumoId: 'ins-18', gramajePorRacion: 0.3 },
      ],
    },
    {
      id: 'rec-14',
      platoId: 'plt-14',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 15,
      instrucciones: 'Cortar tomate en gajos, cebolla en pluma lavada y servir sobre hojas de lechuga.',
      ingredientes: [
        { insumoId: 'ins-11', gramajePorRacion: 130 },
        { insumoId: 'ins-13', gramajePorRacion: 45 },
        { insumoId: 'ins-12', gramajePorRacion: 0.35 },
        { insumoId: 'ins-9', gramajePorRacion: 8 },
      ],
    },
    {
      id: 'rec-15',
      platoId: 'plt-15',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 30,
      instrucciones: 'Cocer manzana en cubos y acompañar con leche horneada con huevo.',
      ingredientes: [
        { insumoId: 'ins-15', gramajePorRacion: 160 },
        { insumoId: 'ins-16', gramajePorRacion: 120 },
        { insumoId: 'ins-5', gramajePorRacion: 0.5 },
      ],
    },
    {
      id: 'rec-16',
      platoId: 'plt-16',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 12,
      instrucciones: 'Batir dos huevos, cuajar con queso gauda laminado y tomate en cubos.',
      ingredientes: [
        { insumoId: 'ins-5', gramajePorRacion: 2 },
        { insumoId: 'ins-17', gramajePorRacion: 45 },
        { insumoId: 'ins-11', gramajePorRacion: 70 },
        { insumoId: 'ins-9', gramajePorRacion: 8 },
      ],
    },
    {
      id: 'rec-17',
      platoId: 'plt-17',
      rendimientoRaciones: 1,
      tiempoPreparacionMin: 10,
      instrucciones: 'Servir leche tibia, sándwich en pan fresco con queso laminado y manzana.',
      ingredientes: [
        { insumoId: 'ins-16', gramajePorRacion: 250 },
        { insumoId: 'ins-18', gramajePorRacion: 1 },
        { insumoId: 'ins-17', gramajePorRacion: 40 },
        { insumoId: 'ins-15', gramajePorRacion: 150 },
      ],
    },
  ];

  // Menú cíclico de 14 días (2 semanas completas > 10 días requeridos)
  const almuerzoRotation = ['plt-1', 'plt-2', 'plt-3', 'plt-4', 'plt-5', 'plt-1', 'plt-2'];
  const cenaRotation = ['plt-6', 'plt-7', 'plt-8', 'plt-6', 'plt-7', 'plt-8', 'plt-6'];
  const ciclosMenu: CicloDeMenu[] = [];
  let cicloIdx = 1;

  for (const contrato of contratos) {
    const serviciosContrato = tarifarios
      .filter((t) => t.contratoId === contrato.id)
      .map((t) => t.tipoServicio);

    for (let dia = 1; dia <= 14; dia++) {
      const semana = Math.ceil(dia / 7);
      for (const serv of serviciosContrato) {
        let platoId = 'plt-1';
        if (serv === 'Desayuno') platoId = dia % 2 === 0 ? 'plt-10' : 'plt-9';
        else if (serv === 'Almuerzo') platoId = almuerzoRotation[(dia - 1) % almuerzoRotation.length];
        else if (serv === 'Cena') platoId = cenaRotation[(dia - 1) % cenaRotation.length];
        else if (serv === 'Colación') platoId = 'plt-11';
        else if (serv === 'Snack') platoId = 'plt-12';

        ciclosMenu.push({
          id: `cic-${cicloIdx++}`,
          contratoId: contrato.id,
          semana,
          diaCiclo: dia,
          tipoServicio: serv,
          platoId,
        });
      }
    }
  }

  // Personal y turnos por sede (24 empleados distribuidos en 6 sedes)
  const empleados: Empleado[] = [
    // Sede 1 (Faena Cordillera)
    { id: 'emp-1', rut: '14.210.334-1', nombre: 'Cristián Muñoz', cargo: 'Chef Administrador', sedeId: 'sed-1', turnoAsignado: 'Mañana', sueldoBaseMensual: 1450000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-2', rut: '16.512.889-4', nombre: 'Luis Contreras', cargo: 'Maestro de Cocina', sedeId: 'sed-1', turnoAsignado: 'Mañana', sueldoBaseMensual: 980000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-3', rut: '18.120.441-K', nombre: 'Daniela Pizarro', cargo: 'Nutricionista', sedeId: 'sed-1', turnoAsignado: 'Mañana', sueldoBaseMensual: 1280000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-4', rut: '19.442.103-7', nombre: 'Jorge Alarcón', cargo: 'Maestro de Cocina', sedeId: 'sed-1', turnoAsignado: 'Tarde', sueldoBaseMensual: 960000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-5', rut: '20.118.930-2', nombre: 'Marcela Tapia', cargo: 'Auxiliar de Servicio', sedeId: 'sed-1', turnoAsignado: 'Noche', sueldoBaseMensual: 680000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-6', rut: '17.882.410-5', nombre: 'Pedro Riquelme', cargo: 'Bodeguero', sedeId: 'sed-1', turnoAsignado: 'Mañana', sueldoBaseMensual: 790000, horasContratoSemanales: 44, activo: true },
    // Sede 2 (Salar Norte)
    { id: 'emp-7', rut: '15.334.772-9', nombre: 'Fernando Lagos', cargo: 'Chef Administrador', sedeId: 'sed-2', turnoAsignado: 'Mañana', sueldoBaseMensual: 1320000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-8', rut: '18.903.221-3', nombre: 'Camila Rojas', cargo: 'Ayudante de Cocina', sedeId: 'sed-2', turnoAsignado: 'Mañana', sueldoBaseMensual: 710000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-9', rut: '19.224.518-8', nombre: 'Esteban Vera', cargo: 'Maestro de Cocina', sedeId: 'sed-2', turnoAsignado: 'Tarde', sueldoBaseMensual: 930000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-10', rut: '20.774.012-1', nombre: 'Paola Silva', cargo: 'Auxiliar de Servicio', sedeId: 'sed-2', turnoAsignado: 'Noche', sueldoBaseMensual: 670000, horasContratoSemanales: 44, activo: true },
    // Sede 3 (Hospital Santiago)
    { id: 'emp-11', rut: '13.991.402-6', nombre: 'Claudia Navarro', cargo: 'Nutricionista', sedeId: 'sed-3', turnoAsignado: 'Mañana', sueldoBaseMensual: 1340000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-12', rut: '16.440.129-0', nombre: 'Mauricio Peña', cargo: 'Chef Administrador', sedeId: 'sed-3', turnoAsignado: 'Mañana', sueldoBaseMensual: 1290000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-13', rut: '18.771.903-4', nombre: 'Verónica Soto', cargo: 'Ayudante de Cocina', sedeId: 'sed-3', turnoAsignado: 'Tarde', sueldoBaseMensual: 690000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-14', rut: '19.882.345-2', nombre: 'Diego Morales', cargo: 'Auxiliar de Servicio', sedeId: 'sed-3', turnoAsignado: 'Noche', sueldoBaseMensual: 660000, horasContratoSemanales: 44, activo: true },
    // Sede 4 (Campus Valparaíso)
    { id: 'emp-15', rut: '15.882.910-7', nombre: 'Roberto Gallardo', cargo: 'Chef Administrador', sedeId: 'sed-4', turnoAsignado: 'Mañana', sueldoBaseMensual: 1180000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-16', rut: '17.341.802-K', nombre: 'Francisca León', cargo: 'Maestro de Cocina', sedeId: 'sed-4', turnoAsignado: 'Mañana', sueldoBaseMensual: 870000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-17', rut: '20.419.662-3', nombre: 'Matías Figueroa', cargo: 'Ayudante de Cocina', sedeId: 'sed-4', turnoAsignado: 'Tarde', sueldoBaseMensual: 650000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-18', rut: '21.004.512-8', nombre: 'Javiera Campos', cargo: 'Auxiliar de Servicio', sedeId: 'sed-4', turnoAsignado: 'Mañana', sueldoBaseMensual: 610000, horasContratoSemanales: 44, activo: true },
    // Sede 5 (Torre Las Condes)
    { id: 'emp-19', rut: '16.102.339-5', nombre: 'Sebastián Ortiz', cargo: 'Chef Administrador', sedeId: 'sed-5', turnoAsignado: 'Mañana', sueldoBaseMensual: 1260000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-20', rut: '18.309.744-1', nombre: 'Natalia Paredes', cargo: 'Maestro de Cocina', sedeId: 'sed-5', turnoAsignado: 'Mañana', sueldoBaseMensual: 890000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-21', rut: '19.650.228-9', nombre: 'Ignacio Bravo', cargo: 'Auxiliar de Servicio', sedeId: 'sed-5', turnoAsignado: 'Tarde', sueldoBaseMensual: 640000, horasContratoSemanales: 44, activo: true },
    // Sede 6 (Maipú)
    { id: 'emp-22', rut: '17.490.811-4', nombre: 'Héctor Cárdenas', cargo: 'Maestro de Cocina', sedeId: 'sed-6', turnoAsignado: 'Mañana', sueldoBaseMensual: 910000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-23', rut: '19.115.670-6', nombre: 'Karina Valdés', cargo: 'Ayudante de Cocina', sedeId: 'sed-6', turnoAsignado: 'Mañana', sueldoBaseMensual: 660000, horasContratoSemanales: 44, activo: true },
    { id: 'emp-24', rut: '20.553.192-0', nombre: 'Tomás Herrera', cargo: 'Auxiliar de Servicio', sedeId: 'sed-6', turnoAsignado: 'Tarde', sueldoBaseMensual: 620000, horasContratoSemanales: 44, activo: true },
  ];

  // Costo indirecto base por sede para cálculo realista de producción diaria
  const indirectoPorSede: Record<string, number> = {
    'sed-1': 1120,
    'sed-2': 1180,
    'sed-3': 990,
    'sed-4': 820,
    'sed-5': 960,
    'sed-6': 870,
  };

  // Producción diaria y raciones servidas de los últimos 60 días (para cubrir hoy, últimos 30 días y 2 meses anteriores de liquidación!)
  const producciones: ProduccionDiaria[] = [];
  const racionesServidas: RacionServida[] = [];
  let prodIdx = 1;
  let racIdx = 1;

  for (let offset = -65; offset <= 0; offset++) {
    const fecha = shiftDaysISO(today, offset);
    const [yy, mm, dd] = fecha.split('-').map(Number);
    const dayOfWeek = new Date(yy, mm - 1, dd).getDay(); // 0=Dom, 6=Sab
    const diaCiclo = ((Math.abs(offset) % 14) + 1);

    for (const contrato of contratos) {
      // Educación y Corporativo no operan domingo; Corporativo tampoco sábado
      if (contrato.id === 'cnt-4' && dayOfWeek === 0) continue;
      if (contrato.id === 'cnt-5' && (dayOfWeek === 0 || dayOfWeek === 6)) continue;
      if (contrato.id === 'cnt-6' && dayOfWeek === 0) continue;

      const tarContrato = tarifarios.filter((t) => t.contratoId === contrato.id);
      for (const t of tarContrato) {
        const ciclo = ciclosMenu.find(
          (cm) =>
            cm.contratoId === contrato.id &&
            cm.diaCiclo === diaCiclo &&
            cm.tipoServicio === t.tipoServicio
        );
        const platoId = ciclo?.platoId || 'plt-1';

        // Variación determinista realista por día/servicio
        const seedHash = ((Math.abs(offset) * 13 + prodIdx * 7) % 15) - 7; // -7 a +7
        const planificadas = Math.max(
          25,
          Math.round(t.racionesComprometidasDia * (1 + seedHash * 0.008))
        );
        const noShow = Math.max(0, Math.round(planificadas * (0.02 + ((prodIdx % 4) * 0.008))));
        const extras = prodIdx % 5 === 0 ? Math.round(planificadas * 0.04) : prodIdx % 3 === 0 ? 4 : 0;
        const producidas = planificadas + (extras > 0 ? Math.ceil(extras * 0.5) : 0);
        const servidas = Math.min(producidas, planificadas - noShow + Math.floor(extras * 0.5));

        const prodId = `prd-${prodIdx++}`;
        const responsable =
          empleados.find((e) => e.sedeId === contrato.sedeId && e.cargo === 'Chef Administrador')?.nombre ||
          'Jefe de Turno';

        producciones.push({
          id: prodId,
          fecha,
          contratoId: contrato.id,
          sedeId: contrato.sedeId,
          tipoServicio: t.tipoServicio,
          platoId,
          racionesPlanificadas: planificadas,
          racionesProducidas: producidas,
          costoIndirectoAsignado: indirectoPorSede[contrato.sedeId] || 950,
          responsable,
        });

        racionesServidas.push({
          id: `rac-${racIdx++}`,
          produccionId: prodId,
          fecha,
          contratoId: contrato.id,
          sedeId: contrato.sedeId,
          tipoServicio: t.tipoServicio,
          racionesServidas: servidas,
          ausenciasNoShow: noShow,
          racionesExtra: extras,
          incidentes:
            offset === 0 && contrato.id === 'cnt-2' && t.tipoServicio === 'Almuerzo'
              ? 'Demora de 12 min en reposición de bandeja térmica'
              : undefined,
        });
      }
    }
  }

  // Mermas recientes
  const mermas: Merma[] = [
    {
      id: 'mer-1',
      fecha: today,
      sedeId: 'sed-1',
      tipoServicio: 'Almuerzo',
      platoId: 'plt-4',
      insumoId: 'ins-2',
      cantidadKgOUn: 6.5,
      unidadLabel: 'kg',
      costoEstimado: 58435,
      causa: 'Sobreproducción',
      observacion: 'Baja asistencia en turno B por mantención en chancado.',
    },
    {
      id: 'mer-2',
      fecha: shiftDaysISO(today, -1),
      sedeId: 'sed-3',
      tipoServicio: 'Almuerzo',
      platoId: 'plt-5',
      insumoId: 'ins-3',
      cantidadKgOUn: 3.2,
      unidadLabel: 'kg',
      costoEstimado: 39680,
      causa: 'Error de cocción',
      observacion: 'Exceso de temperatura en horno mixto bandeja 2.',
    },
    {
      id: 'mer-3',
      fecha: shiftDaysISO(today, -3),
      sedeId: 'sed-4',
      tipoServicio: 'Desayuno',
      platoId: 'plt-10',
      insumoId: 'ins-18',
      cantidadKgOUn: 45,
      unidadLabel: 'un',
      costoEstimado: 8775,
      causa: 'Sobreproducción',
      observacion: 'Menor flujo estudiantil por suspensión de cátedra matinal.',
    },
    {
      id: 'mer-4',
      fecha: shiftDaysISO(today, -5),
      sedeId: 'sed-2',
      tipoServicio: 'Cena',
      platoId: 'plt-7',
      insumoId: 'ins-11',
      cantidadKgOUn: 8.0,
      unidadLabel: 'kg',
      costoEstimado: 13520,
      causa: 'Almacenamiento',
      observacion: 'Pérdida por quiebre de cadena de frío en cámara 2.',
    },
  ];

  const compras: Compra[] = [
    {
      id: 'cmp-1',
      numeroOrden: 'OC-2026-410',
      fecha: shiftDaysISO(today, -4),
      insumoId: 'ins-1',
      sedeId: 'sed-1',
      cantidad: 250,
      costoUnitario: 4890,
      costoTotal: 1222500,
      proveedor: 'Agrosuper Institucional',
      estado: 'Recibida',
    },
    {
      id: 'cmp-2',
      numeroOrden: 'OC-2026-411',
      fecha: shiftDaysISO(today, -2),
      insumoId: 'ins-6',
      sedeId: 'sed-3',
      cantidad: 400,
      costoUnitario: 1450,
      costoTotal: 580000,
      proveedor: 'Distribuidora Mayorista Sur',
      estado: 'Recibida',
    },
    {
      id: 'cmp-3',
      numeroOrden: 'OC-2026-412',
      fecha: shiftDaysISO(today, -1),
      insumoId: 'ins-2',
      sedeId: 'sed-1',
      cantidad: 180,
      costoUnitario: 8990,
      costoTotal: 1618200,
      proveedor: 'Carnes Cordillera',
      estado: 'Emitida',
    },
  ];

  const movimientosStock: MovimientoStock[] = [
    {
      id: 'mov-1',
      fecha: shiftDaysISO(today, -4),
      insumoId: 'ins-1',
      sedeId: 'sed-1',
      tipo: 'Entrada',
      cantidad: 250,
      motivo: 'Recepción OC-2026-410',
      referencia: 'OC-2026-410',
    },
    {
      id: 'mov-2',
      fecha: shiftDaysISO(today, -2),
      insumoId: 'ins-6',
      sedeId: 'sed-3',
      tipo: 'Entrada',
      cantidad: 400,
      motivo: 'Recepción OC-2026-411',
      referencia: 'OC-2026-411',
    },
    {
      id: 'mov-3',
      fecha: shiftDaysISO(today, -1),
      insumoId: 'ins-2',
      sedeId: 'sed-1',
      tipo: 'Salida',
      cantidad: 42,
      motivo: 'Consumo producción almuerzo y cena',
      referencia: 'PROD-DIARIA',
    },
    {
      id: 'mov-4',
      fecha: today,
      insumoId: 'ins-2',
      sedeId: 'sed-1',
      tipo: 'Merma',
      cantidad: 6.5,
      motivo: 'Sobreproducción almuerzo turno B',
      referencia: 'mer-1',
    },
  ];

  // Asistencia últimos 5 días para todos los empleados
  const asistencias: Asistencia[] = [];
  let asiIdx = 1;
  for (let offset = -4; offset <= 0; offset++) {
    const fecha = shiftDaysISO(today, offset);
    for (const emp of empleados) {
      const isAbsent = (asiIdx % 23 === 0);
      const isLate = !isAbsent && (asiIdx % 17 === 0);
      asistencias.push({
        id: `asi-${asiIdx++}`,
        fecha,
        empleadoId: emp.id,
        sedeId: emp.sedeId,
        turno: emp.turnoAsignado,
        estado: isAbsent ? 'Ausente' : isLate ? 'Atraso' : 'Presente',
        horasTrabajadas: isAbsent ? 0 : isLate ? 8.5 : 9,
        horasExtra: !isAbsent && asiIdx % 9 === 0 ? 1.5 : 0,
      });
    }
  }

  const penalidades: Penalidad[] = [
    {
      id: 'pen-1',
      contratoId: 'cnt-2',
      fecha: `${mesAnterior1}-18`,
      periodo: mesAnterior1,
      concepto: 'Retraso apertura línea desayuno faena (22 min)',
      monto: 280000,
    },
    {
      id: 'pen-2',
      contratoId: 'cnt-6',
      fecha: `${mesAnterior1}-22`,
      periodo: mesAnterior1,
      concepto: 'Quiebre de stock en colación fría turno tarde',
      monto: 195000,
    },
    {
      id: 'pen-3',
      contratoId: 'cnt-1',
      fecha: `${mesAnterior2}-14`,
      periodo: mesAnterior2,
      concepto: 'Desviación gramaje proteína en auditoría aleatoria',
      monto: 320000,
    },
  ];

  const menusCompuestos: MenuCompuesto[] = [
    {
      id: 'men-1',
      codigo: 'MNU-FAENA-01',
      nombre: 'Menú Completo Faena Minera (Almuerzo + Colación)',
      tipoServicio: 'Almuerzo',
      segmentoObjetivo: 'Minería',
      platoIds: ['plt-4', 'plt-11'],
      margenObjetivoPct: 30,
      costoIndirectoRacion: 1120,
      descripcion: 'Servicio principal energético de alta demanda calórica con colación de faena.',
    },
    {
      id: 'men-2',
      codigo: 'MNU-CORP-01',
      nombre: 'Menú Ejecutivo Corporativo (Almuerzo + Snack)',
      tipoServicio: 'Almuerzo',
      segmentoObjetivo: 'Corporativo',
      platoIds: ['plt-5', 'plt-12'],
      margenObjetivoPct: 32,
      costoIndirectoRacion: 960,
      descripcion: 'Propuesta ejecutiva balanceada con proteína marina y snack saludable.',
    },
    {
      id: 'men-3',
      codigo: 'MNU-SAL-01',
      nombre: 'Menú Clínico Estándar (Almuerzo + Cena)',
      tipoServicio: 'Almuerzo',
      segmentoObjetivo: 'Hospitales y Clínicas',
      platoIds: ['plt-1', 'plt-6'],
      margenObjetivoPct: 28,
      costoIndirectoRacion: 990,
      descripcion: 'Preparación controlada baja en sodio para personal y pacientes régimen común.',
    },
    {
      id: 'men-4',
      codigo: 'MNU-EDU-01',
      nombre: 'Menú Estudiantil Integral (Desayuno + Almuerzo)',
      tipoServicio: 'Almuerzo',
      segmentoObjetivo: 'Educación',
      platoIds: ['plt-9', 'plt-3'],
      margenObjetivoPct: 25,
      costoIndirectoRacion: 820,
      descripcion: 'Cobertura nutricional matinal y almuerzo de legumbres con fruta.',
    },
  ];

  const inventariosSemanales: InventarioSemanal[] = [];
  const semanaAntIni = shiftDaysISO(today, -13);
  const semanaAntFin = shiftDaysISO(today, -7);
  const semanaActIni = shiftDaysISO(today, -6);
  const semanaActFin = today;

  contratos.forEach((c, idx) => {
    const encargado =
      empleados.find((e) => e.sedeId === c.sedeId && (e.cargo === 'Bodeguero' || e.cargo === 'Chef Administrador'))
        ?.nombre || 'Encargado de Sede';
    const baseInsumos = insumos.slice(0, 8);
    const scale = idx === 0 ? 1.4 : idx === 2 ? 1.15 : 0.85;

    // Semana anterior cerrada
    inventariosSemanales.push({
      id: `inv-prev-${c.id}`,
      contratoId: c.id,
      sedeId: c.sedeId,
      semanaLabel: `Semana anterior (${semanaAntIni.slice(5)} al ${semanaAntFin.slice(5)})`,
      fechaInicio: semanaAntIni,
      fechaFin: semanaAntFin,
      encargadoNombre: encargado,
      fechaCierre: semanaAntFin,
      estado: 'Cerrado',
      observaciones: 'Cierre semanal validado sin diferencias críticas.',
      lineas: baseInsumos.map((ins, lIdx) => {
        const ini = Math.round((ins.stockMinimo * 0.6 + lIdx * 5) * scale);
        const ing = Math.round((ins.consumoTeoricoMes / 4) * scale);
        const cons = Math.round(ing * 0.96);
        const merm = Math.round(cons * 0.02 * 10) / 10;
        const teorico = Math.max(0, Math.round((ini + ing - cons - merm) * 10) / 10);
        const fisico = Math.max(0, Math.round((teorico - (lIdx % 3 === 0 ? 1.5 : 0)) * 10) / 10);
        return {
          insumoId: ins.id,
          stockInicial: ini,
          ingresosSemana: ing,
          consumoSemana: cons,
          mermaSemana: merm,
          stockFinalFisico: fisico,
          cantidadSolicitada: fisico < ins.stockMinimo * 0.5 ? Math.round(ing * 0.8) : 0,
        };
      }),
    });

    // Semana actual abierta para cierre del encargado
    inventariosSemanales.push({
      id: `inv-act-${c.id}`,
      contratoId: c.id,
      sedeId: c.sedeId,
      semanaLabel: `Semana actual (${semanaActIni.slice(5)} al ${semanaActFin.slice(5)})`,
      fechaInicio: semanaActIni,
      fechaFin: semanaActFin,
      encargadoNombre: encargado,
      estado: 'Abierto',
      observaciones: 'Pendiente de conteo físico de cierre y solicitud semanal.',
      lineas: baseInsumos.map((ins, lIdx) => {
        const ini = Math.round((ins.stockMinimo * 0.5 + lIdx * 4) * scale);
        const ing = Math.round((ins.consumoTeoricoMes / 4.2) * scale);
        const cons = Math.round(ing * 1.05);
        const merm = Math.round(cons * 0.025 * 10) / 10;
        const teorico = Math.max(0, Math.round((ini + ing - cons - merm) * 10) / 10);
        const fisico = teorico;
        const faltante = Math.max(0, Math.round((ins.consumoTeoricoMes / 4) * scale - fisico));
        return {
          insumoId: ins.id,
          stockInicial: ini,
          ingresosSemana: ing,
          consumoSemana: cons,
          mermaSemana: merm,
          stockFinalFisico: fisico,
          cantidadSolicitada: faltante > 0 ? faltante : Math.round((ins.consumoTeoricoMes / 6) * scale),
        };
      }),
    });
  });

  // Particionar base de datos independiente por cada casino (misma empresa, menús e inventarios propios)
  const casinoConfigs: Record<
    string,
    {
      stockMult: number;
      priceMult: number;
      excludedPlatos: string[];
      extraCategorias?: string[];
      signaturePlato: {
        plato: Plato;
        receta: Receta;
      };
    }
  > = {
    'sed-1': {
      stockMult: 1.45,
      priceMult: 1.04,
      excludedPlatos: ['plt-12'],
      extraCategorias: ['Turno Noche Faena'],
      signaturePlato: {
        plato: {
          id: 'plt-c1-sig',
          codigo: 'MIN-01',
          nombre: 'Cazuela de vacuno cordillerana con choclo y zapallo',
          categoria: 'Sopas',
          tipoServicio: 'Almuerzo',
          porcentajeMerma: 8,
          activo: true,
        },
        receta: {
          id: 'rec-c1-sig',
          platoId: 'plt-c1-sig',
          rendimientoRaciones: 1,
          tiempoPreparacionMin: 75,
          instrucciones: 'Cocer presa de vacuno con papa, zanahoria, cebolla y arroz en caldo sustancioso.',
          ingredientes: [
            { insumoId: 'ins-2', gramajePorRacion: 200 },
            { insumoId: 'ins-10', gramajePorRacion: 160 },
            { insumoId: 'ins-14', gramajePorRacion: 70 },
            { insumoId: 'ins-13', gramajePorRacion: 45 },
            { insumoId: 'ins-6', gramajePorRacion: 35 },
          ],
        },
      },
    },
    'sed-2': {
      stockMult: 1.05,
      priceMult: 1.06,
      excludedPlatos: ['plt-5', 'plt-17'],
      signaturePlato: {
        plato: {
          id: 'plt-c2-sig',
          codigo: 'SAL-02',
          nombre: 'Charquicán minero con huevo pochado',
          categoria: 'Platos principales',
          tipoServicio: 'Cena',
          porcentajeMerma: 7,
          activo: true,
        },
        receta: {
          id: 'rec-c2-sig',
          platoId: 'plt-c2-sig',
          rendimientoRaciones: 1,
          tiempoPreparacionMin: 55,
          instrucciones: 'Guisar carne picada con papa, zanahoria y cebolla molida; coronar con huevo.',
          ingredientes: [
            { insumoId: 'ins-2', gramajePorRacion: 150 },
            { insumoId: 'ins-10', gramajePorRacion: 210 },
            { insumoId: 'ins-14', gramajePorRacion: 60 },
            { insumoId: 'ins-13', gramajePorRacion: 45 },
            { insumoId: 'ins-5', gramajePorRacion: 1 },
          ],
        },
      },
    },
    'sed-3': {
      stockMult: 1.15,
      priceMult: 1.0,
      excludedPlatos: ['plt-2', 'plt-11'],
      extraCategorias: ['Régimen Blando / Hiposódico'],
      signaturePlato: {
        plato: {
          id: 'plt-c3-sig',
          codigo: 'CLI-01',
          nombre: 'Pechuga al vapor con puré de papa hiposódico',
          categoria: 'Régimen Blando / Hiposódico',
          tipoServicio: 'Almuerzo',
          porcentajeMerma: 6,
          activo: true,
        },
        receta: {
          id: 'rec-c3-sig',
          platoId: 'plt-c3-sig',
          rendimientoRaciones: 1,
          tiempoPreparacionMin: 40,
          instrucciones: 'Cocción controlada al vapor sin sal añadida; puré suave con leche fluida.',
          ingredientes: [
            { insumoId: 'ins-1', gramajePorRacion: 170 },
            { insumoId: 'ins-10', gramajePorRacion: 200 },
            { insumoId: 'ins-16', gramajePorRacion: 60 },
            { insumoId: 'ins-14', gramajePorRacion: 40 },
          ],
        },
      },
    },
    'sed-4': {
      stockMult: 0.9,
      priceMult: 0.97,
      excludedPlatos: ['plt-5', 'plt-6', 'plt-7', 'plt-8'],
      signaturePlato: {
        plato: {
          id: 'plt-c4-sig',
          codigo: 'EDU-01',
          nombre: 'Bowl universitario de pollo salteado y arroz graneado',
          categoria: 'Almuerzos',
          tipoServicio: 'Almuerzo',
          porcentajeMerma: 6,
          activo: true,
        },
        receta: {
          id: 'rec-c4-sig',
          platoId: 'plt-c4-sig',
          rendimientoRaciones: 1,
          tiempoPreparacionMin: 35,
          instrucciones: 'Saltear cubos de pollo con zanahoria y servir sobre arroz con ensalada.',
          ingredientes: [
            { insumoId: 'ins-1', gramajePorRacion: 165 },
            { insumoId: 'ins-6', gramajePorRacion: 120 },
            { insumoId: 'ins-14', gramajePorRacion: 55 },
            { insumoId: 'ins-12', gramajePorRacion: 0.25 },
            { insumoId: 'ins-9', gramajePorRacion: 12 },
          ],
        },
      },
    },
    'sed-5': {
      stockMult: 0.78,
      priceMult: 1.03,
      excludedPlatos: ['plt-3', 'plt-6', 'plt-7', 'plt-8', 'plt-11'],
      extraCategorias: ['Línea Ejecutiva'],
      signaturePlato: {
        plato: {
          id: 'plt-c5-sig',
          codigo: 'COR-01',
          nombre: 'Salmón grillado con mix de ensaladas y crutones',
          categoria: 'Línea Ejecutiva',
          tipoServicio: 'Almuerzo',
          porcentajeMerma: 7,
          activo: true,
        },
        receta: {
          id: 'rec-c5-sig',
          platoId: 'plt-c5-sig',
          rendimientoRaciones: 1,
          tiempoPreparacionMin: 30,
          instrucciones: 'Grillar salmón a punto y servir sobre mix de lechuga y tomate.',
          ingredientes: [
            { insumoId: 'ins-3', gramajePorRacion: 200 },
            { insumoId: 'ins-12', gramajePorRacion: 0.45 },
            { insumoId: 'ins-11', gramajePorRacion: 95 },
            { insumoId: 'ins-9', gramajePorRacion: 15 },
          ],
        },
      },
    },
    'sed-6': {
      stockMult: 0.68,
      priceMult: 0.99,
      excludedPlatos: ['plt-5', 'plt-6', 'plt-7', 'plt-8', 'plt-9', 'plt-10', 'plt-15'],
      signaturePlato: {
        plato: {
          id: 'plt-c6-sig',
          codigo: 'LOG-01',
          nombre: 'Churrasco de posta a la plancha con arroz y tomate',
          categoria: 'Platos extras',
          tipoServicio: 'Almuerzo',
          porcentajeMerma: 7,
          activo: true,
        },
        receta: {
          id: 'rec-c6-sig',
          platoId: 'plt-c6-sig',
          rendimientoRaciones: 1,
          tiempoPreparacionMin: 30,
          instrucciones: 'Sellar láminas de posta negra en plancha y acompañar con arroz graneado.',
          ingredientes: [
            { insumoId: 'ins-2', gramajePorRacion: 175 },
            { insumoId: 'ins-6', gramajePorRacion: 110 },
            { insumoId: 'ins-11', gramajePorRacion: 90 },
            { insumoId: 'ins-9', gramajePorRacion: 14 },
          ],
        },
      },
    },
  };

  const casinosData: Record<string, CasinoDatabase> = {};
  sedes.forEach((sede, sIdx) => {
    const cfg = casinoConfigs[sede.id] || {
      stockMult: 1,
      priceMult: 1,
      excludedPlatos: [],
      signaturePlato: {
        plato: platos[0],
        receta: recetas[0],
      },
    };
    const contratoIdsSede = new Set(
      contratos.filter((c) => c.sedeId === sede.id).map((c) => c.id)
    );

    const insumosCasino: Insumo[] = insumos.map((ins, iIdx) => {
      const factorStock = cfg.stockMult * (0.85 + ((sIdx + iIdx) % 4) * 0.12);
      const stockActual = Math.round(ins.stockActual * factorStock * 10) / 10;
      const stockMinimo = Math.round(ins.stockMinimo * cfg.stockMult);
      const consumoTeoricoMes = Math.round(ins.consumoTeoricoMes * cfg.stockMult * 0.28);
      const consumoRealMes = Math.round(
        consumoTeoricoMes * (1 + (((sIdx + iIdx) % 5 === 0 ? 0.08 : 0.025)))
      );
      return {
        ...ins,
        precioUnitario: Math.round(ins.precioUnitario * cfg.priceMult),
        stockActual,
        stockMinimo,
        consumoTeoricoMes,
        consumoRealMes,
      };
    });

    const excluded = new Set(cfg.excludedPlatos);
    const platosCasino: Plato[] = [
      cfg.signaturePlato.plato,
      ...platos.filter((p) => !excluded.has(p.id)).map((p) => ({ ...p })),
    ];
    const platoIdsCasino = new Set(platosCasino.map((p) => p.id));
    const recetasCasino: Receta[] = [
      cfg.signaturePlato.receta,
      ...recetas
        .filter((r) => platoIdsCasino.has(r.platoId))
        .map((r) => ({ ...r, ingredientes: r.ingredientes.map((ing) => ({ ...ing })) })),
    ];

    const catsCasino = Array.from(
      new Set([
        ...categoriasPlato,
        ...(cfg.extraCategorias || []),
        ...platosCasino.map((p) => p.categoria),
      ])
    );

    const menusCasino = menusCompuestos
      .filter((m) => m.segmentoObjetivo === 'General' || m.platoIds.every((pid) => platoIdsCasino.has(pid)))
      .map((m) => ({
        ...m,
        platoIds: m.platoIds.filter((pid) => platoIdsCasino.has(pid)),
        costoIndirectoRacion: Math.round(
          (sede.costoEnergiaMensual + sede.costoLogisticaMensual) /
            Math.max(sede.capacidadComedor * 20, 1200)
        ),
      }))
      .filter((m) => m.platoIds.length > 0);

    const comprasCasino = compras.filter((c) => c.sedeId === sede.id);
    const movimientosCasino = movimientosStock.filter((m) => m.sedeId === sede.id);
    const invSemanalesCasino = inventariosSemanales.filter((inv) => inv.sedeId === sede.id);
    const ciclosCasino = ciclosMenu.filter((cm) => contratoIdsSede.has(cm.contratoId));

    casinosData[sede.id] = {
      casinoId: sede.id,
      insumos: insumosCasino,
      categoriasPlato: catsCasino,
      platos: platosCasino,
      recetas: recetasCasino,
      menusCompuestos: menusCasino,
      ciclosMenu: ciclosCasino,
      compras: comprasCasino,
      movimientosStock: movimientosCasino,
      inventariosSemanales: invSemanalesCasino,
    };
  });

  const activeCasinoId = sedes[0].id;
  const activeCasino = casinosData[activeCasinoId];

  // Construimos base parcial para calcular exactamente las liquidaciones de 2 meses usando la fórmula real
  const baseDb: AppDatabase = {
    activeCasinoId,
    casinosData,
    clientes,
    sedes,
    contratos,
    tarifarios,
    insumos: activeCasino.insumos,
    proveedores,
    categoriasPlato: activeCasino.categoriasPlato,
    platos: activeCasino.platos,
    recetas: activeCasino.recetas,
    ciclosMenu: activeCasino.ciclosMenu,
    menusCompuestos: activeCasino.menusCompuestos,
    compras: activeCasino.compras,
    movimientosStock: activeCasino.movimientosStock,
    inventariosSemanales: activeCasino.inventariosSemanales,
    producciones,
    racionesServidas,
    mermas,
    empleados,
    asistencias,
    penalidades,
    liquidaciones: [],
  };

  const liquidaciones: Liquidacion[] = [];
  let facNum = 1041;

  const periodos = [mesAnterior2, mesAnterior1];
  periodos.forEach((periodo, pIdx) => {
    contratos.forEach((c, cIdx) => {
      const calc = calcularFacturacionPeriodo(c.id, periodo, baseDb);
      if (calc.totalRacionesServidas === 0) return;

      const fechaEmision = `${periodo}-28`;
      const fechaVencimiento = shiftDaysISO(fechaEmision, 30);

      let estado: Liquidacion['estado'] = 'Pagada';
      let fechaPago: string | undefined = shiftDaysISO(fechaEmision, 18);

      if (pIdx === 0 && cIdx === 5) {
        // Factura de hace 2 meses vencida impaga para mostrar aging real
        estado = 'Vencida';
        fechaPago = undefined;
      } else if (pIdx === 1) {
        if (cIdx === 0 || cIdx === 2) {
          estado = 'Pagada';
          fechaPago = shiftDaysISO(fechaEmision, 12);
        } else if (cIdx === 1) {
          estado = 'Vencida';
          fechaPago = undefined;
        } else if (cIdx === 3 || cIdx === 4) {
          estado = 'Enviada';
          fechaPago = undefined;
        } else {
          estado = 'Emitida';
          fechaPago = undefined;
        }
      }

      // Si fechaVencimiento aún no llega, ajustar vencida solo si fechaVencimiento < today
      const vencReal =
        estado === 'Vencida' && fechaVencimiento >= today
          ? shiftDaysISO(today, -12)
          : fechaVencimiento;

      liquidaciones.push({
        id: `liq-${periodo}-${c.id}`,
        numeroFactura: `FAC-${facNum++}`,
        contratoId: c.id,
        periodo,
        fechaEmision,
        fechaVencimiento: vencReal,
        fechaPago,
        totalRacionesServidas: calc.totalRacionesServidas,
        totalExtrasFacturables: calc.totalExtrasFacturables,
        subtotalServicios: calc.subtotalServicios,
        subtotalExtras: calc.subtotalExtras,
        totalPenalidades: calc.totalPenalidades,
        montoTotal: calc.montoTotal,
        estado,
      });
    });
  });

  baseDb.liquidaciones = liquidaciones;
  return baseDb;
}
