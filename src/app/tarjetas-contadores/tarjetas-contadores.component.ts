import { Component, OnInit, inject, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, ActivatedRoute, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ErrorHandlerService, AppError } from '../core/services/error-handler.service';
import { TarjetaPdfService } from '../core/services/tarjeta-pdf.service';
import { API_BASE, CLIENT_ID } from '../core/config/api.config';
import { NxAlertComponent } from '../shared/components/alert/alert.component';
import { PHOTO_CARD_PATH, DEFAULT_AVATAR_PATH, getFotoContadorOrDefault } from '../core/constants/assets.constants';
import { formatCanonicalLabel, formatTipoSolicitud, normalizeTipoDocumentoCode } from '../core/constants/tarjetas.constants';

import { TablaContadoresComponent } from './components/tabla-contadores/tabla-contadores.component';
import { FormEmisionContadoresComponent } from './components/form-emision-contadores/form-emision-contadores.component';
import { EmisionMasivaContadoresComponent } from './components/emision-masiva-contadores/emision-masiva-contadores.component';
import { HistorialContadoresComponent } from './components/historial-contadores/historial-contadores.component';
import { ModalDetalleTarjetaComponent } from '../shared/components/modal-detalle-tarjeta/modal-detalle-tarjeta.component';
import {
  ModalActualizarDatosComponent,
  EstadoModalActualizarDatos,
  AuditoriaActualizacionDatos
} from '../shared/components/modal-actualizar-datos/modal-actualizar-datos.component';
import { FilterColumnConfig, ActiveFilter } from '../shared/components/filter-builder/filter-builder.component';

export interface TableColumn {
  key: string;
  label: string;
  visible: boolean;
  es_filtrable?: boolean;
  tipo_dato?: string;
}

export interface TarjetaContador {
  id: number;
  client_id?: number;
  tipo_tarjeta: string;
  no_tarjeta?: string;
  no_expd?: number;
  nombre_completo?: string;
  nombres?: string;
  primer_apellido?: string;
  segundo_apellido?: string;
  tipo_documento?: string;
  no_documento?: string;
  correo?: string;
  universidad?: string;
  estado_tarjeta?: string;
  tipo_asociado?: string;
  estado_contador?: string;
  resolucion?: string;
  fecha_resolucion?: string;
  acta_jcc?: string;
  fecha_estado?: string;
  fecha_radicacion?: string;
  fecha_grado?: string;
  seccional?: string;
  fecha_emision?: string;
  fecha_activacion?: string;
  version_firma?: number;
  foto?: string | null;
  hash_sha256?: string | null;
}

@Component({
  selector: 'app-tarjetas-contadores',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TablaContadoresComponent,
    FormEmisionContadoresComponent,
    EmisionMasivaContadoresComponent,
    HistorialContadoresComponent,
    ModalDetalleTarjetaComponent,
    ModalActualizarDatosComponent
  ],
  templateUrl: './tarjetas-contadores.component.html',
  styleUrl: './tarjetas-contadores.component.css'
})
export class TarjetasContadoresComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private errorHandler = inject(ErrorHandlerService);
  private pdfService = inject(TarjetaPdfService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  clientId: number = CLIENT_ID;

  tarjetas: TarjetaContador[] = [];
  loading: boolean = false;
  exportandoCSV: boolean = false;
  currentError: AppError | null = null;

  // Catálogo dinámico cargado 100% desde la API (tn_tarjetavirtual_config_columnas_filtro_tarjetas)
  availableColumns: TableColumn[] = [];
  isColumnsMenuOpen: boolean = false;
  columnMessageWarning: string = '';

  // Búsqueda, Filtros y Paginación Nativa en Angular
  searchQuery: string = '';
  filterColumn: string = '';
  filterValue: string = '';
  multiFilters: ActiveFilter[] = [];
  esModoReporte: boolean = false;
  pageSize: number = 10;
  pageSizeOptions: number[] = [5, 10, 25, 50];
  currentPage: number = 1;
  sortColumn: keyof TarjetaContador | 'id' = 'id';
  sortDirection: 'asc' | 'desc' = 'asc';

  // Modal Detalle y Tarjeta Digital
  selectedTarjeta: TarjetaContador | null = null;
  isDetailModalOpen: boolean = false;
  isCardModalOpen: boolean = false;

  // Modal Actualización de Datos Personales (HU MYJCC)
  isActualizarDatosModalOpen: boolean = false;
  registroActualizarDatos: TarjetaContador | null = null;
  estadoActualizarDatos: EstadoModalActualizarDatos = 'confirm';
  auditoriaActualizarDatos: AuditoriaActualizacionDatos | null = null;
  errorActualizarDatosMsg: string = '';
  actualizandoRowId: number | null = null;
  regenerandoRowId: number | null = null;

  // Semilla QR para simular matriz dinámica
  qrSeed: number = 0.5;

  // Control de vistas (listado, emision-individual, emision-masiva, historial)
  vistaActiva: 'listado' | 'emision-individual' | 'emision-masiva' | 'historial' = 'listado';
  selectedTarjetaHistorial: any = null;

  // Variables para la creación de tarjeta (Emisión individual)
  nuevaIdentificacion: string = '';
  tipoSolicitud: string = '';
  errorTipoSolicitud: string = '';
  errorIdentificacion: string = '';
  busquedaRealizada: boolean = false;
  cargandoBusqueda: boolean = false;
  datosConsulta: any = null;
  mensajeExito: string = '';
  mensajeError: string = '';
  tipoAlerta: 'warning' | 'danger' | 'error' | 'success' | 'info' = 'warning';
  puedeConfirmarEmision: boolean = true;
  avisoTransicion: string = '';
  esTransicionTipo: boolean = false;

  // Branding de Credencial para Vista Previa
  brandingColorFondo: string = '#14275f';
  brandingColorLetra: string = '#ffffff';
  brandingLogoUrl: string | null = null;
  brandingPatronUrl: string | null = null;
  brandingLogoImpresionUrl: string | null = null;
  brandingPatronImpresionUrl: string | null = null;
  brandingColorLetraImpresion: string = '#0f172a';
  brandingNombreDirector: string = 'SANDRA MILENA BARRIOS PULIDO';
  brandingFirmaDirector: string | null = null;
  samplePhotoUrl: string = PHOTO_CARD_PATH;

  getFotoUrl(url?: string | null): string {
    return getFotoContadorOrDefault(url);
  }

  getFechaEmision(): string {
    if (this.selectedTarjeta?.fecha_emision) {
      return this.selectedTarjeta.fecha_emision;
    }
    if (this.selectedTarjetaHistorial && Array.isArray(this.selectedTarjetaHistorial.estados)) {
      const state = this.selectedTarjetaHistorial.estados.find((e: any) =>
        e.estado?.toLowerCase() === 'emitida' || e.estado?.toLowerCase() === 'activa'
      );
      if (state && state.fecha) {
        return state.fecha;
      }
    }
    return 'No especificada';
  }

  // Variables para Emisión Masiva
  bulkFile: File | null = null;
  bulkResultText: string = '';
  bulkResultClass: string = 'bulk-result';
  bulkTipoTramite: string = 'primeraVez';

  // Menú de acciones
  activeMenuId: number | null = null;
  totalRecordsCount: number = 0;
  totalPagesCount: number = 0;
  searchTimeout: any = null;
  private static brandingCache1: any = null;
  private static pendingSuccessMessage: string = '';

  ngOnInit(): void {
    if (TarjetasContadoresComponent.pendingSuccessMessage) {
      this.mensajeExito = TarjetasContadoresComponent.pendingSuccessMessage;
      TarjetasContadoresComponent.pendingSuccessMessage = '';
    } else if (history.state?.mensajeExito) {
      this.mensajeExito = history.state.mensajeExito;
    }

    this.loadColumnsPreference();
    this.cargarBrandingPublicado();

    this.route.paramMap.subscribe(params => {
      this.evaluarRutaActual(params);
    });

    this.router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe(() => {
        this.evaluarRutaActual();
      });
  }

  evaluarRutaActual(paramsMap?: any): void {
    const url = this.router.url;
    this.esModoReporte = url.includes('/reportes');
    let idStr = paramsMap ? paramsMap.get('id') : this.route.snapshot.paramMap.get('id');

    if (!idStr && url.includes('/historial/')) {
      const parts = url.split('/historial/');
      if (parts[1]) {
        idStr = parts[1].split('?')[0];
      }
    }

    if (idStr || url.includes('/historial/')) {
      const id = idStr ? Number(idStr) : 0;
      this.cargarHistorialPorId(id);
    } else if (url.includes('/nueva') || url.includes('/crear')) {
      this.vistaActiva = 'emision-individual';
    } else if (url.includes('/emision-masiva')) {
      this.vistaActiva = 'emision-masiva';
    } else {
      if (TarjetasContadoresComponent.pendingSuccessMessage) {
        this.mensajeExito = TarjetasContadoresComponent.pendingSuccessMessage;
        TarjetasContadoresComponent.pendingSuccessMessage = '';
      } else if (history.state?.mensajeExito) {
        this.mensajeExito = history.state.mensajeExito;
      }
      this.vistaActiva = 'listado';
      this.cargarTarjetas();
    }
  }

  cargarBrandingPublicado(): void {
    if (TarjetasContadoresComponent.brandingCache1) {
      this.aplicarDatosBranding(TarjetasContadoresComponent.brandingCache1);
      return;
    }

    this.http
      .get<any>(`${API_BASE}/tarjetas/branding-credentials/info-published/1?client_id=${this.clientId}`)
      .subscribe({
        next: (res) => {
          if (res) {
            TarjetasContadoresComponent.brandingCache1 = res;
          }
          if (this.aplicarDatosBranding(res)) {
            return;
          }
          this.cargarBrandingGeneral(1);
        },
        error: () => {
          this.cargarBrandingGeneral(1);
        }
      });
  }

  private cargarBrandingGeneral(tipoId: number): void {
    this.http
      .get<any>(`${API_BASE}/tarjetas/branding-credentials/info/${tipoId}?client_id=${this.clientId}`)
      .subscribe({
        next: (res) => {
          this.aplicarDatosBranding(res);
        },
        error: (err) => {
          console.warn('No se encontró configuración de branding:', err);
        }
      });
  }

  private aplicarDatosBranding(res: any): boolean {
    if (!res) return false;
    const data = Array.isArray(res) ? res[0] : res;
    if (data) {
      let aplicado = false;
      if (data.color_fondo) { this.brandingColorFondo = data.color_fondo; aplicado = true; }
      if (data.color_letra) { this.brandingColorLetra = data.color_letra; aplicado = true; }
      if (data.logo) { this.brandingLogoUrl = data.logo; aplicado = true; }
      if (data.patron) { this.brandingPatronUrl = data.patron; aplicado = true; }
      if (data.logo_impresion) { this.brandingLogoImpresionUrl = data.logo_impresion; aplicado = true; }
      if (data.patron_impresion) { this.brandingPatronImpresionUrl = data.patron_impresion; aplicado = true; }
      if (data.color_letra_impresion) { this.brandingColorLetraImpresion = data.color_letra_impresion; aplicado = true; }
      if (data.nombre_director) { this.brandingNombreDirector = data.nombre_director; aplicado = true; }
      if (data.firma_director) { this.brandingFirmaDirector = data.firma_director; aplicado = true; }
      this.cdr.detectChanges();
      return aplicado;
    }
    return false;
  }

  get visibleColumnsCount(): number {
    return this.availableColumns.filter(c => c.visible).length;
  }

  isColumnVisible(key: string): boolean {
    const col = this.availableColumns.find(c => c.key === key);
    return col ? col.visible : false;
  }

  getColumnLabel(key: string): string {
    const col = this.availableColumns.find(c => c.key === key);
    return col ? col.label : key;
  }

  getCellValue(row: any, key: string): any {
    if (!row || !key) return '-';
    const val = row[key];
    if (val === undefined || val === null || val === '') return '-';
    if (key === 'tipo_asociado') {
      const mapaTipo: { [k: string]: string } = {
        primeraVez: 'Primera vez',
        primera_vez: 'Primera vez',
        duplicado: 'Duplicado',
        sustitucion: 'Sustitución',
        modificacion: 'Modificación'
      };
      return mapaTipo[val] || val;
    }
    return val;
  }

  ordenarPorColumna(key: string): void {
    this.ordenarPor(key as any);
  }

  toggleColumnsMenu(event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    this.isColumnsMenuOpen = !this.isColumnsMenuOpen;
  }

  toggleColumn(col: TableColumn): void {
    const visibleCount = this.availableColumns.filter(c => c.visible).length;
    if (col.visible && visibleCount <= 1) {
      this.columnMessageWarning = 'Debe mantener al menos una columna visible.';
      return;
    }

    this.columnMessageWarning = '';
    col.visible = !col.visible;
    this.saveColumnsPreference();
  }

  private dbColumns: TableColumn[] = [];

  resetColumns(): void {
    if (this.dbColumns && this.dbColumns.length > 0) {
      this.availableColumns = this.dbColumns.map(c => ({ ...c }));
    }
    this.columnMessageWarning = '';
    this.saveColumnsPreference();
  }

  saveColumnsPreference(): void {
    try {
      const state = this.availableColumns.map(c => ({ key: c.key, visible: c.visible }));
      localStorage.setItem('jcc_cols_contadores', JSON.stringify(state));
    } catch (e) {
      console.warn('No se pudo guardar la preferencia de columnas:', e);
    }
  }

  private loadColumnsPreference(): void {
    this.http.get<any>(`${API_BASE}/tarjetas/columns-config?tipo_tarjeta=contadores&client_id=${this.clientId}`)
      .subscribe({
        next: (res) => {
          if (res && res.status === 'success' && Array.isArray(res.data) && res.data.length > 0) {
            this.dbColumns = res.data.map((c: any) => {
              let label = formatCanonicalLabel(c.label);
              if (c.key === 'nit') {
                label = 'NIT';
              } else if (c.key === 'tipo_documento') {
                label = 'Tipo documento';
              } else if (c.key === 'no_documento' || c.key === 'documento' || c.key === 'identificacion' || c.key === 'cedula') {
                label = 'Documento';
              } else if (c.key === 'fecha_registro' || c.key === 'fecha_radicacion') {
                label = 'Fecha de radicación';
              } else if (c.key === 'fecha_activacion') {
                label = 'Fecha activación';
              } else if (c.key === 'version_firma') {
                label = 'Versión firma';
              }
              return {
                key: c.key,
                label: label,
                visible: !!c.visible_defecto,
                es_filtrable: !!c.es_filtrable,
                tipo_dato: c.tipo_dato || 'string'
              };
            });
            if (!this.dbColumns.some(c => c.key === 'tipo_documento')) {
              const docIdx = this.dbColumns.findIndex(c => c.key === 'no_documento');
              const tipoDocCol: TableColumn = {
                key: 'tipo_documento',
                label: 'Tipo documento',
                visible: true,
                es_filtrable: true,
                tipo_dato: 'string'
              };
              if (docIdx >= 0) {
                this.dbColumns.splice(docIdx, 0, tipoDocCol);
              } else {
                this.dbColumns.push(tipoDocCol);
              }
            }
            if (!this.dbColumns.some(c => c.key === 'fecha_activacion')) {
              this.dbColumns.push({
                key: 'fecha_activacion',
                label: 'Fecha activación',
                visible: true,
                es_filtrable: true,
                tipo_dato: 'datetime'
              });
            }
            if (!this.dbColumns.some(c => c.key === 'version_firma')) {
              this.dbColumns.push({
                key: 'version_firma',
                label: 'Versión firma',
                visible: true,
                es_filtrable: true,
                tipo_dato: 'number'
              });
            }
            this.availableColumns = this.dbColumns.map(c => ({ ...c }));
          }
          this.applySavedColumnsPreference();
        },
        error: (err) => {
          console.warn('No se pudo cargar la configuración dinámica de columnas del backend:', err);
          this.applySavedColumnsPreference();
        }
      });
  }

  private applySavedColumnsPreference(): void {
    try {
      const saved = localStorage.getItem('jcc_cols_contadores');
      if (saved) {
        const parsed: { key: string; visible: boolean }[] = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const map = new Map(parsed.map(p => [p.key, p.visible]));
          this.availableColumns.forEach(col => {
            col.label = formatCanonicalLabel(col.label);
            if (col.key === 'nit') col.label = 'NIT';
            if (col.key === 'tipo_documento') col.label = 'Tipo documento';
            if (col.key === 'no_documento' || col.key === 'documento' || col.key === 'identificacion' || col.key === 'cedula') {
              col.label = 'Documento';
            }
            if (map.has(col.key)) {
              col.visible = !!map.get(col.key);
            }
          });
          if (this.availableColumns.every(c => !c.visible)) {
            this.resetColumns();
          }
        }
      }
    } catch (e) {
      console.warn('No se pudo cargar la preferencia guardada de columnas:', e);
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    this.activeMenuId = null;
    const target = event.target as HTMLElement;
    if (!target.closest('.columns-selector-host')) {
      this.isColumnsMenuOpen = false;
    }
  }

  private buildFilterQueryParams(filters: ActiveFilter[]): string {
    if (!filters || filters.length === 0) return '';
    let params = '';
    for (const f of filters) {
      if (f.column && f.column.startsWith('fecha')) {
        if (f.dateFrom) params += `&${f.column}_desde=${encodeURIComponent(f.dateFrom)}`;
        if (f.dateTo) params += `&${f.column}_hasta=${encodeURIComponent(f.dateTo)}`;
      } else if (f.column === 'no_expd' || f.column === 'expediente') {
        params += `&filtro_expediente=${encodeURIComponent(f.value)}`;
      } else if (f.column === 'tipo_documento') {
        params += `&tipo_documento=${encodeURIComponent(f.value)}`;
      } else if (f.column === 'no_documento') {
        params += `&filtro_documento=${encodeURIComponent(f.value)}`;
      } else if (f.column === 'no_tarjeta') {
        params += `&filtro_no_tarjeta=${encodeURIComponent(f.value)}`;
      } else if (f.column === 'resolucion') {
        params += `&filtro_resolucion=${encodeURIComponent(f.value)}`;
      } else if (f.column === 'acta_jcc') {
        params += `&filtro_acta_jcc=${encodeURIComponent(f.value)}`;
      } else if (f.column === 'correo') {
        params += `&filtro_correo=${encodeURIComponent(f.value)}`;
      } else if (f.column === 'estado_tarjeta') {
        params += `&estado_tarjeta=${encodeURIComponent(f.value)}`;
      } else if (f.column === 'estado_contador') {
        params += `&estado_contador=${encodeURIComponent(f.value)}`;
      } else if (f.column === 'tipo_asociado') {
        params += `&tipo_asociado=${encodeURIComponent(f.value)}`;
      } else if (f.value) {
        params += `&${f.column}=${encodeURIComponent(f.value)}`;
      }
    }
    return params;
  }

  cargarTarjetas(): void {
    this.loading = true;
    this.currentError = null;

    let url = `${API_BASE}/tarjetas/list?tipo_tarjeta=contadores&client_id=${this.clientId}&page=${this.currentPage}&page_size=${this.pageSize}`;
    url += this.buildFilterQueryParams(this.multiFilters);

    const q = this.searchQuery ? this.searchQuery.trim() : '';
    if (q) {
      url += `&texto=${encodeURIComponent(q)}`;
    }

    if (this.filterColumn && this.filterValue) {
      const val = encodeURIComponent(this.filterValue.trim());
      if (this.filterColumn === 'no_documento') {
        url += `&filtro_documento=${val}`;
      } else if (this.filterColumn === 'no_tarjeta') {
        url += `&filtro_no_tarjeta=${val}`;
      } else if (this.filterColumn === 'nombre_completo') {
        url += `&texto=${val}`;
      } else if (this.filterColumn === 'no_expd') {
        url += `&filtro_expediente=${val}`;
      } else if (this.filterColumn === 'correo') {
        url += `&filtro_correo=${val}`;
      }
    }

    const ts = new Date().getTime();
    if (this.sortColumn) {
      url += `&order_by=${encodeURIComponent(String(this.sortColumn))}&order_dir=${this.sortDirection.toUpperCase()}`;
    }
    url += `&_t=${ts}`;

    this.http.get<any>(url)
      .subscribe({
        next: (res) => {
          const rawList = Array.isArray(res) ? res : (res && Array.isArray(res.data) ? res.data : []);
          this.totalRecordsCount = Array.isArray(res) ? rawList.length : (res?.total ?? rawList.length);
          this.totalPagesCount = Array.isArray(res)
            ? Math.ceil(this.totalRecordsCount / this.pageSize)
            : (res?.total_pages ?? Math.ceil(this.totalRecordsCount / this.pageSize));

          this.tarjetas = rawList.map((item: any) => ({
            id: item.id,
            client_id: this.clientId,
            tipo_tarjeta: item.tipo_tarjeta ?? 'contadores',
            no_tarjeta: item.no_tarjeta ?? '',
            no_expd: item.no_expd ?? 0,
            nombre_completo: item.nombre_completo ?? '',
            nombres: item.nombres ?? '',
            primer_apellido: item.primer_apellido ?? '',
            segundo_apellido: item.segundo_apellido ?? '',
            tipo_documento: normalizeTipoDocumentoCode(item.tipo_documento),
            no_documento: String(item.no_documento ?? ''),
            correo: item.correo ?? '',
            universidad: item.universidad ?? '',
            estado_tarjeta: item.estado_tarjeta ?? 'Emitida',
            tipo_asociado: item.tipo_asociado ?? 'primeraVez',
            estado_contador: item.estado_contador ?? 'ACTIVO',
            resolucion: item.resolucion ?? '',
            fecha_resolucion: item.fecha_resolucion ?? '',
            acta_jcc: item.acta_jcc ?? '',
            fecha_estado: item.fecha_estado ?? '',
            fecha_radicacion: item.fecha_radicacion ?? '',
            fecha_grado: item.fecha_grado ?? '',
            seccional: item.seccional ?? '',
            fecha_emision: item.fecha_emision ?? '',
            fecha_activacion: item.fecha_activacion ?? '',
            version_firma: Number(item.version_firma || 1),
            foto: item.foto ?? null,
            hash_sha256: item.hash_sha256 ?? null
          }));
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Error al cargar tarjetas de contadores:', err);
          this.currentError = this.errorHandler.parseError(err, 'MS_3830_TARJETAS_GET', `${API_BASE}/tarjetas/list`);
          this.loading = false;
          this.cdr.detectChanges();
        }
      });
  }

  readonly filterColumnsConfig: FilterColumnConfig[] = [
    { key: 'no_tarjeta', label: 'Tarjeta profesional', tipo: 'string' },
    { key: 'nombre_completo', label: 'Nombre completo', tipo: 'string' },
    { key: 'no_expd', label: 'Expediente', tipo: 'number' },
    { key: 'tipo_asociado', label: 'Tipo', tipo: 'select', options: ['Primera vez', 'Duplicado', 'Sustitución'] },
    { key: 'fecha_emision', label: 'Fecha emisión', tipo: 'date' },
    { key: 'tipo_documento', label: 'Tipo documento', tipo: 'select', options: ['CC', 'CE', 'PPT'] },
    { key: 'no_documento', label: 'Documento', tipo: 'string' },
    { key: 'correo', label: 'Correo', tipo: 'string' },
    { key: 'universidad', label: 'Universidad', tipo: 'string' },
    { key: 'estado_tarjeta', label: 'Estado tarjeta', tipo: 'select', options: ['Activa', 'Cancelada', 'Fallecido', 'Emitida'] },
    { key: 'estado_contador', label: 'Estado registro', tipo: 'select', options: ['Activo', 'Inactivo'] },
    { key: 'resolucion', label: 'Resolución', tipo: 'string' },
    { key: 'fecha_estado', label: 'Fecha del estado', tipo: 'date' },
    { key: 'fecha_radicacion', label: 'Fecha de radicación', tipo: 'date' },
    { key: 'fecha_resolucion', label: 'Fecha de resolución', tipo: 'date' },
    { key: 'acta_jcc', label: 'Acta JCC', tipo: 'string' },
    { key: 'fecha_grado', label: 'Fecha de grado', tipo: 'date' },
    { key: 'seccional', label: 'Seccional', tipo: 'string' },
    { key: 'fecha_activacion', label: 'Fecha activación', tipo: 'date' },
    { key: 'version_firma', label: 'Versión firma', tipo: 'number' }
  ];

  onApplyMultiFilters(filters: ActiveFilter[]): void {
    this.multiFilters = filters;
    this.currentPage = 1;
    this.cargarTarjetas();
  }

  onClearMultiFilters(): void {
    this.multiFilters = [];
    this.currentPage = 1;
    this.cargarTarjetas();
  }

  get filteredTarjetas(): TarjetaContador[] {
    return this.tarjetas;
  }
  get sortedTarjetas(): TarjetaContador[] {
    return this.filteredTarjetas;
  }

  get paginatedTarjetas(): TarjetaContador[] {
    return this.tarjetas;
  }

  get totalRecords(): number {
    return this.totalRecordsCount;
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalRecords / this.pageSize));
  }

  get recordRangeStart(): number {
    if (this.totalRecords === 0) return 0;
    return (this.currentPage - 1) * this.pageSize + 1;
  }

  get recordRangeEnd(): number {
    return Math.min(this.currentPage * this.pageSize, this.totalRecords);
  }

  get pagesArray(): number[] {
    const pages: number[] = [];
    const maxVisible = 5;
    let start = Math.max(1, this.currentPage - Math.floor(maxVisible / 2));
    let end = Math.min(this.totalPages, start + maxVisible - 1);

    if (end - start + 1 < maxVisible) {
      start = Math.max(1, end - maxVisible + 1);
    }
    start = Math.max(1, start);

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }

  ordenarPor(columna: keyof TarjetaContador | 'id'): void {
    if (this.sortColumn === columna) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = columna;
      this.sortDirection = 'asc';
    }
    this.currentPage = 1;
    this.cargarTarjetas();
  }

  cambiarPagina(p: number): void {
    if (p >= 1 && p <= this.totalPages && p !== this.currentPage) {
      this.currentPage = p;
      this.cargarTarjetas();
    }
  }

  cambiarTamanoPagina(nuevoTamano: number): void {
    this.pageSize = Number(nuevoTamano);
    this.currentPage = 1;
    this.cargarTarjetas();
  }

  onSearchChange(): void {
    this.currentPage = 1;
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
    }
    this.searchTimeout = setTimeout(() => {
      this.cargarTarjetas();
    }, 300);
  }

  trackByTarjetaId(index: number, item: TarjetaContador): number | string {
    return item.id || item.no_tarjeta || index;
  }

  abrirDetalle(t: TarjetaContador): void {
    this.selectedTarjeta = t;
    this.isDetailModalOpen = true;
  }

  cerrarDetalle(): void {
    this.isDetailModalOpen = false;
    this.selectedTarjeta = null;
  }

  abrirTarjeta(t: TarjetaContador): void {
    this.selectedTarjeta = t;
    this.qrSeed = Math.random();
    this.isCardModalOpen = true;
    this.cargarBrandingPublicado();
  }

  async descargarConstanciaActivacion(tarjeta: TarjetaContador): Promise<void> {
    if (!tarjeta || !tarjeta.id) return;
    try {
      this.loading = true;
      this.currentError = null;
      await this.pdfService.descargarConstanciaActivacion(tarjeta.id, 'contador');
      this.mensajeExito = 'Constancia de activación generada y descargada correctamente.';
      setTimeout(() => { this.mensajeExito = ''; }, 4000);
    } catch (err: any) {
      console.error('Error descargando constancia de activación:', err);
      this.currentError = this.errorHandler.parseError(
        err,
        'MS_3850_CONSTANCIA_ACTIVACION_ERROR',
        `${API_BASE}/tarjetas/${tarjeta.id}/constancia-activacion`
      );
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  cerrarTarjeta(): void {
    this.isCardModalOpen = false;
    this.selectedTarjeta = null;
  }

  getQrDot(x: number, y: number): boolean {
    return ((x * 17 + this.qrSeed * 13 + x * y * 5) % 11) < 5;
  }

  volver(): void {
    if (this.vistaActiva !== 'listado') {
      this.router.navigate(['/tarjetas-contadores']);
    } else if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    }
  }

  abrirNuevaTarjeta(): void {
    this.nuevaIdentificacion = '';
    this.busquedaRealizada = false;
    this.datosConsulta = null;
    this.mensajeExito = '';
    this.mensajeError = '';
    this.router.navigate(['/tarjetas-contadores/nueva']);
  }

  cerrarNuevaTarjeta(): void {
    this.nuevaIdentificacion = '';
    this.busquedaRealizada = false;
    this.datosConsulta = null;
    this.mensajeExito = '';
    this.mensajeError = '';
    this.router.navigate(['/tarjetas-contadores']);
  }

  abrirEmisionMasiva(): void {
    this.bulkFile = null;
    this.bulkResultText = '';
    this.bulkResultClass = 'bulk-result';
    this.router.navigate(['/tarjetas-contadores/emision-masiva']);
  }

  cerrarEmisionMasiva(): void {
    this.bulkFile = null;
    this.bulkResultText = '';
    this.bulkResultClass = 'bulk-result';
    this.router.navigate(['/tarjetas-contadores']);
  }

  seleccionarArchivo(event: any): void {
    const files = event.target.files;
    if (files && files.length > 0) {
      this.bulkFile = files[0];
      this.bulkResultText = '';
      this.bulkResultClass = 'bulk-result';
    } else {
      this.bulkFile = null;
    }
    this.cdr.detectChanges();
  }

  descargarPlantillaCSV(): void {
    const header = "numero_identificacion\n";
    const example = "1023456789\n";
    const blob = new Blob([header + example], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "plantilla_emision_contadores.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  procesarEmisionMasiva(): void {
    if (!this.bulkFile) {
      this.bulkResultText = "Seleccione un archivo CSV o TXT antes de procesar.";
      this.bulkResultClass = "bulk-result visible error";
      return;
    }

    if (!/\.(csv|txt)$/i.test(this.bulkFile.name)) {
      this.bulkResultText = "El archivo debe tener extensión .csv o .txt.";
      this.bulkResultClass = "bulk-result visible error";
      return;
    }

    this.bulkResultText = "Leyendo archivo y extrayendo identificaciones...";
    this.bulkResultClass = "bulk-result visible";

    const reader = new FileReader();
    reader.onload = () => {
      const fileContent = reader.result as string;
      const lines = fileContent.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);

      const identificaciones: string[] = [];
      for (const line of lines) {
        const val = line.split(/[,;\t]/)[0].replace(/["']/g, '').trim();
        if (val && !val.toLowerCase().includes('numero_identificacion') && !val.toLowerCase().includes('documento') && !val.toLowerCase().includes('identificacion')) {
          identificaciones.push(val);
        }
      }

      if (identificaciones.length === 0) {
        this.bulkResultText = "La plantilla no contiene registros o números de identificación válidos para procesar.";
        this.bulkResultClass = "bulk-result visible error";
        this.cdr.detectChanges();
        return;
      }

      this.bulkResultText = `Procesando lote de ${identificaciones.length} contadores en el servidor...`;
      this.cdr.detectChanges();

      const payload = {
        tipo_tarjeta: "contadores",
        tipo_tramite: this.bulkTipoTramite || "primeraVez",
        identificaciones: identificaciones,
        archivo_nombre: this.bulkFile?.name || "emision_contadores.csv",
        asincrono: identificaciones.length > 30,
        creado_por: "Administrador"
      };

      this.http.post<any>(`${API_BASE}/tarjetas/emision-masiva?client_id=${this.clientId}`, payload)
        .subscribe({
          next: (res) => {
            if (res.asincrono) {
              const count = res.total || identificaciones.length;
              const regText = count === 1 ? '1 registro' : `${count} registros`;
              this.bulkResultText = res.mensaje || `Archivo con ${regText} recibido correctamente. La información será procesada en segundo plano.`;
              this.bulkResultClass = "bulk-result visible";
            } else {
              const r = res.resumen || {};
              let msg = `Lote #${res.lote_id} procesado: ${r.creados || 0} emitidos con éxito, ${r.omitidos_duplicados || 0} omitidos por duplicado, ${r.no_aptos || 0} no encontrados en JCC`;
              if (r.errores_conexion > 0) {
                msg += `, ${r.errores_conexion} fallas de conexión con JCC (verifique VPN)`;
              }
              if (r.errores > 0) {
                msg += `, ${r.errores} errores`;
              }
              if (r.abortado_por_conexion) {
                msg += `. [ATENCIÓN: Proceso detenido automáticamente tras detectar corte de conexión con JCC / VPN].`;
              }
              this.bulkResultText = msg;
              this.bulkResultClass = (r.creados > 0 && !r.abortado_por_conexion) ? "bulk-result visible" : "bulk-result visible error";
            }
            this.cdr.detectChanges();
          },
          error: (err) => {
            const errorMsg = err.error?.detail || err.message || "Error al procesar el lote en el servidor.";
            this.bulkResultText = `Error de procesamiento: ${errorMsg}`;
            this.bulkResultClass = "bulk-result visible error";
            this.cdr.detectChanges();
          }
        });
    };
    reader.onerror = () => {
      this.bulkResultText = "No fue posible leer el archivo seleccionado.";
      this.bulkResultClass = "bulk-result visible error";
      this.cdr.detectChanges();
    };
    reader.readAsText(this.bulkFile);
  }

  consultarMatricula(): void {
    this.errorTipoSolicitud = '';
    this.errorIdentificacion = '';
    this.mensajeError = '';
    this.mensajeExito = '';
    this.puedeConfirmarEmision = true;
    this.avisoTransicion = '';
    this.esTransicionTipo = false;

    let hasError = false;
    if (!this.tipoSolicitud) {
      this.errorTipoSolicitud = 'Seleccione el tipo de solicitud.';
      hasError = true;
    }
    const identification = (this.nuevaIdentificacion || '').replace(/\D/g, '').trim();
    if (!identification) {
      this.errorIdentificacion = 'Ingrese el documento.';
      hasError = true;
    } else if (identification.length < 3) {
      this.errorIdentificacion = 'El documento debe contener al menos 3 dígitos.';
      hasError = true;
    }
    if (hasError) {
      return;
    }
    this.nuevaIdentificacion = identification;
    this.cargandoBusqueda = true;

    this.http.get<any>(`${API_BASE}/tarjetas/consult-registry?documento=${encodeURIComponent(identification)}&tipo_tarjeta=contadores&tipo=${encodeURIComponent(this.tipoSolicitud)}&client_id=${this.clientId}`)
      .subscribe({
        next: (res) => {
          this.cargandoBusqueda = false;
          this.busquedaRealizada = true;

          const item = res && res.status === 'success' ? res.data : (res && res.disponibles && res.disponibles.length > 0 ? res.disponibles[0] : null);

          if (item) {
            const nombres = item.nombre_completo ?? [item.nombres, item.primer_apellido, item.segundo_apellido].filter(Boolean).join(' ').trim();
            const docNum = item.no_documento ?? identification;

            this.datosConsulta = {
              solicitante: nombres || '',
              tipo_documento: normalizeTipoDocumentoCode(item.tipo_documento),
              documento: String(docNum),
              matricula: item.no_tarjeta ?? '',
              expediente: item.no_expd ?? '',
              correo: item.correo ?? '',
              universidad: item.universidad ?? '',
              estado: item.estado_contador ?? item.estado_registro ?? '',
              seccional: item.seccional ?? '',
              resolucion: item.resolucion ?? '',
              fecha_resolucion: item.fecha_resolucion ?? '',
              foto: item.foto ?? item.pdf ?? null
            };

            const validacion = res?.validacion_existente;
            if (validacion && validacion.encontrada) {
              if (validacion.elegible) {
                this.puedeConfirmarEmision = true;
                this.esTransicionTipo = true;
                const tipoActualLbl = validacion.tipo_actual_label || validacion.tipo_actual;
                const tipoDestinoLbl = validacion.tipo_destino_label || validacion.tipo_destino;
                this.avisoTransicion = validacion.tipo_actual === validacion.tipo_destino
                  ? `Esta tarjeta ya se encuentra registrada como ${tipoActualLbl} (estado Activa). Al confirmar, se registrará un nuevo ${tipoDestinoLbl} y se actualizarán sus datos personales, fotografía y la última versión de firma publicada.`
                  : `Esta tarjeta ya se encuentra registrada como ${tipoActualLbl} (estado Activa). Al confirmar, pasará a ${tipoDestinoLbl} y se actualizarán sus datos personales, fotografía y la última versión de firma publicada.`;
              } else if (validacion.motivo === 'estado_no_activo') {
                this.puedeConfirmarEmision = false;
                this.esTransicionTipo = false;
                this.tipoAlerta = 'warning';
                this.mensajeError = `El registro ya existe como ${validacion.tipo_actual_label || validacion.tipo_actual} (estado: ${validacion.estado_actual || 'desconocido'}). Para actualizar a ${validacion.tipo_destino_label || validacion.tipo_destino} la tarjeta debe estar en estado Activa.`;
              } else {
                this.puedeConfirmarEmision = false;
                this.esTransicionTipo = false;
                this.tipoAlerta = 'warning';
                this.mensajeError = 'El registro que intenta ingresar ya se encuentra registrado en el sistema.';
              }
            }
          } else {
            this.datosConsulta = null;
            this.tipoAlerta = 'warning';
            this.mensajeError = "No se encontró ningún registro oficial para el documento especificado en la JCC.";
          }
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Error al consultar registro en la JCC:', err);
          this.cargandoBusqueda = false;
          this.busquedaRealizada = true;
          this.datosConsulta = null;
          const appErr = this.errorHandler.parseError(err, 'MS_3834_CONSULTA_MATRICULA', `${API_BASE}/tarjetas/consult-registry`);
          let userMsg = appErr.mensaje_base || appErr.message;
          userMsg = userMsg.replace(/^Error\s+\d+\s*-\s*[A-Z_]+:\s*/i, '');
          userMsg = userMsg.split('Tabla afectada:')[0].trim();
          userMsg = userMsg.split('Detalle técnico:')[0].trim();
          this.tipoAlerta = 'danger';
          this.mensajeError = userMsg || 'No se pudo consultar el registro de matrícula.';
          this.cdr.detectChanges();
        }
      });
  }

  confirmarEmision(): void {
    if (!this.datosConsulta) return;

    this.loading = true;
    this.mensajeError = '';
    this.mensajeExito = '';

    const doc = (this.nuevaIdentificacion || (this.datosConsulta.documento ? this.datosConsulta.documento.replace(/\D/g, '') : '')).trim();
    const payload = {
      documento: doc,
      tipo: this.tipoSolicitud || "primeraVez"
    };

    this.http.post<any>(`${API_BASE}/tarjetas/contador/create?client_id=${this.clientId}`, payload)
      .subscribe({
        next: (res) => {
          const successMsg = res?.message || "Tarjeta digital de contador emitida exitosamente.";
          TarjetasContadoresComponent.pendingSuccessMessage = successMsg;
          this.mensajeExito = successMsg;
          this.loading = false;
          this.busquedaRealizada = false;
          this.datosConsulta = null;
          this.nuevaIdentificacion = '';
          this.vistaActiva = 'listado';
          this.cargarTarjetas();
          this.router.navigate(['/tarjetas-contadores'], { state: { mensajeExito: successMsg } });
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Error al emitir tarjeta:', err);
          const appErr = this.errorHandler.parseError(err, 'MS_3831_TARJETAS_CREATE', `${API_BASE}/tarjetas/contador/create`);
          this.mensajeError = appErr.message;
          this.loading = false;
          this.cdr.detectChanges();
        }
      });
  }

  toggleActionsMenu(event: Event, id: number): void {
    event.stopPropagation();
    this.activeMenuId = this.activeMenuId === id ? null : id;
  }

  abrirHistorial(t: TarjetaContador): void {
    this.selectedTarjeta = t;
    this.router.navigate(['/tarjetas-contadores/historial', t.id]);
  }

  regenerarTarjeta(t: TarjetaContador): void {
    if (!t || this.regenerandoRowId === t.id) return;
    if (String(t.estado_tarjeta || '').trim().toLowerCase() !== 'emitida') return;

    this.regenerandoRowId = t.id;
    this.currentError = null;
    this.mensajeExito = '';
    this.cdr.detectChanges();

    const url = `${API_BASE}/tarjetas/${t.id}/regenerar?tipo_tarjeta=contadores&client_id=${this.clientId}`;
    this.http.post<any>(url, {}).subscribe({
      next: (res) => {
        this.regenerandoRowId = null;
        this.mensajeExito = res?.message || 'Correo de activación reenviado correctamente.';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.regenerandoRowId = null;
        this.currentError = this.errorHandler.parseError(err, 'MS_3831_TARJETAS_REGENERAR', url);
        this.cdr.detectChanges();
      }
    });
  }

  abrirModalActualizarDatos(t: TarjetaContador): void {
    if (!t || this.actualizandoRowId === t.id) return;
    this.registroActualizarDatos = t;
    this.estadoActualizarDatos = 'confirm';
    this.auditoriaActualizarDatos = null;
    this.errorActualizarDatosMsg = '';
    this.isActualizarDatosModalOpen = true;
    this.cdr.detectChanges();
  }

  cerrarModalActualizarDatos(): void {
    if (this.estadoActualizarDatos === 'loading') return;
    this.isActualizarDatosModalOpen = false;
    this.registroActualizarDatos = null;
    this.auditoriaActualizarDatos = null;
    this.errorActualizarDatosMsg = '';
    this.cdr.detectChanges();
  }

  confirmarActualizarDatos(): void {
    if (!this.registroActualizarDatos || this.estadoActualizarDatos === 'loading') return;
    const targetId = this.registroActualizarDatos.id;
    this.estadoActualizarDatos = 'loading';
    this.actualizandoRowId = targetId;
    this.errorActualizarDatosMsg = '';
    this.cdr.detectChanges();

    this.http
      .post<any>(
        `${API_BASE}/tarjetas/${targetId}/actualizar-datos-personales?tipo_tarjeta=contadores&client_id=${this.clientId}`,
        {}
      )
      .subscribe({
        next: (res) => {
          this.actualizandoRowId = null;
          this.auditoriaActualizarDatos = res?.auditoria || null;
          this.estadoActualizarDatos = 'success';

          if (res?.data) {
            const item = res.data;
            const actualizado: TarjetaContador = {
              id: item.id,
              client_id: this.clientId,
              tipo_tarjeta: item.tipo_tarjeta ?? 'contadores',
              no_tarjeta: item.no_tarjeta ?? '',
              no_expd: item.no_expd ?? 0,
              nombre_completo:
                item.nombre_completo ||
                [item.nombres, item.primer_apellido, item.segundo_apellido].filter(Boolean).join(' ').trim(),
              nombres: item.nombres ?? '',
              primer_apellido: item.primer_apellido ?? '',
              segundo_apellido: item.segundo_apellido ?? '',
              tipo_documento: normalizeTipoDocumentoCode(item.tipo_documento),
              no_documento: String(item.no_documento ?? ''),
              correo: item.correo ?? '',
              universidad: item.universidad ?? '',
              estado_tarjeta: item.estado_tarjeta ?? 'Emitida',
              tipo_asociado: item.tipo_asociado ?? 'primeraVez',
              estado_contador: item.estado_contador ?? 'ACTIVO',
              resolucion: item.resolucion ?? '',
              fecha_resolucion: item.fecha_resolucion ?? '',
              acta_jcc: item.acta_jcc ?? '',
              fecha_estado: item.fecha_estado ?? '',
              fecha_radicacion: item.fecha_radicacion ?? '',
              fecha_grado: item.fecha_grado ?? '',
              seccional: item.seccional ?? '',
              fecha_emision: item.fecha_emision ?? '',
              fecha_activacion: item.fecha_activacion ?? '',
              version_firma: Number(item.version_firma || 1),
              foto: item.foto ?? null,
              hash_sha256: item.hash_sha256 ?? null
            };

            this.registroActualizarDatos = actualizado;
            const idx = this.tarjetas.findIndex(r => r.id === targetId);
            if (idx !== -1) {
              this.tarjetas[idx] = { ...this.tarjetas[idx], ...actualizado };
              this.tarjetas = [...this.tarjetas];
            }
            if (this.selectedTarjeta && this.selectedTarjeta.id === targetId) {
              this.selectedTarjeta = { ...this.selectedTarjeta, ...actualizado };
            }
            if (this.selectedTarjetaHistorial && this.selectedTarjetaHistorial.tarjeta?.id === targetId) {
              this.selectedTarjetaHistorial.tarjeta = {
                ...this.selectedTarjetaHistorial.tarjeta,
                ...actualizado
              };
              if (res.auditoria) {
                const acts = Array.isArray(this.selectedTarjetaHistorial.actualizaciones)
                  ? this.selectedTarjetaHistorial.actualizaciones
                  : [];
                this.selectedTarjetaHistorial.actualizaciones = [res.auditoria, ...acts];
              }
            }
          }
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.actualizandoRowId = null;
          const etapa = err?.error?.error?.etapa || err?.error?.etapa || '';
          const status = err?.status || 500;
          if (status === 404 || etapa === 'SIN_INFORMACION_MYJCC') {
            this.estadoActualizarDatos = 'not_found';
          } else {
            this.estadoActualizarDatos = 'error';
            this.errorActualizarDatosMsg =
              err?.error?.error?.mensaje ||
              err?.error?.detail ||
              'No fue posible consultar el servicio MYJCC en este momento. La información del registro se conserva sin cambios.';
          }
          this.cdr.detectChanges();
        }
      });
  }

  cargarHistorialPorId(id: number): void {
    this.vistaActiva = 'historial';
    this.selectedTarjetaHistorial = null;
    if (id <= 0) return;

    this.http.get(`${API_BASE}/tarjetas/historial/${id}?client_id=${this.clientId}&tipo=contador`)
      .subscribe({
        next: (res: any) => {
          this.selectedTarjetaHistorial = res;
          if (res && res.tarjeta) {
            this.selectedTarjeta = res.tarjeta;
          }
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Error al cargar historial de la tarjeta:', err);
          this.currentError = this.errorHandler.parseError(err, 'MS_3832_TARJETAS_HISTORIAL', `${API_BASE}/tarjetas/historial/${id}`);
          this.cdr.detectChanges();
        }
      });
  }

  cerrarHistorial(): void {
    this.selectedTarjeta = null;
    this.selectedTarjetaHistorial = null;
    this.router.navigate(['/tarjetas-contadores']);
  }

  exportarCSV(): void {
    if (this.exportandoCSV) {
      console.warn('[TarjetasContadores] Exportación CSV ya en proceso.');
      return;
    }
    const visibleCols = this.availableColumns.filter(c => c.visible);
    if (visibleCols.length === 0) {
      alert('Debe tener al menos una columna visible para exportar');
      return;
    }

    let url = `${API_BASE}/tarjetas/list?tipo_tarjeta=contadores&client_id=${this.clientId}&page=1&page_size=50000`;
    url += this.buildFilterQueryParams(this.multiFilters);
    const q = this.searchQuery ? this.searchQuery.trim() : '';
    if (q) {
      url += `&texto=${encodeURIComponent(q)}`;
    }
    if (this.filterColumn && this.filterValue) {
      const val = encodeURIComponent(this.filterValue.trim());
      if (this.filterColumn === 'no_documento') {
        url += `&filtro_documento=${val}`;
      } else if (this.filterColumn === 'no_tarjeta') {
        url += `&filtro_no_tarjeta=${val}`;
      } else if (this.filterColumn === 'nombre_completo') {
        url += `&texto=${val}`;
      } else if (this.filterColumn === 'no_expd') {
        url += `&filtro_expediente=${val}`;
      } else if (this.filterColumn === 'correo') {
        url += `&filtro_correo=${val}`;
      }
    }
    if (this.sortColumn) {
      url += `&order_by=${encodeURIComponent(String(this.sortColumn))}&order_dir=${this.sortDirection.toUpperCase()}`;
    }

    this.loading = true;
    this.exportandoCSV = true;
    this.http.get<any>(url).subscribe({
      next: (res) => {
        this.loading = false;
        this.exportandoCSV = false;
        const rawList: any[] = Array.isArray(res) ? res : (res && Array.isArray(res.data) ? res.data : []);
        let dataset = rawList.map((item: any) => ({
          id: item.id,
          tipo_tarjeta: item.tipo_tarjeta ?? 'contadores',
          no_tarjeta: item.no_tarjeta ?? '',
          no_expd: item.no_expd ?? 0,
          nombre_completo: item.nombre_completo || `${item.nombres || ''} ${item.primer_apellido || ''} ${item.segundo_apellido || ''}`.trim(),
          nombres: item.nombres ?? '',
          primer_apellido: item.primer_apellido ?? '',
          segundo_apellido: item.segundo_apellido ?? '',
          tipo_documento: normalizeTipoDocumentoCode(item.tipo_documento),
          no_documento: String(item.no_documento ?? ''),
          correo: item.correo ?? '',
          universidad: item.universidad ?? '',
          estado_tarjeta: item.estado_tarjeta ?? 'Emitida',
          tipo_asociado: item.tipo_asociado ?? 'primeraVez',
          estado_contador: item.estado_contador ?? 'ACTIVO',
          resolucion: item.resolucion ?? '',
          fecha_resolucion: item.fecha_resolucion ?? '',
          acta_jcc: item.acta_jcc ?? '',
          fecha_estado: item.fecha_estado ?? '',
          fecha_radicacion: item.fecha_radicacion ?? '',
          fecha_grado: item.fecha_grado ?? '',
          seccional: item.seccional ?? '',
          fecha_emision: item.fecha_emision ?? '',
          fecha_activacion: item.fecha_activacion ?? '',
          version_firma: Number(item.version_firma || 1)
        }));

        if (this.multiFilters && this.multiFilters.length > 0) {
          dataset = dataset.filter(item => {
            return this.multiFilters.every(f => {
              const val = (item as any)[f.column];
              if (f.column.startsWith('fecha')) {
                const rowDate = String(val || '').slice(0, 10);
                return (!f.dateFrom || rowDate >= f.dateFrom) && (!f.dateTo || rowDate <= f.dateTo);
              }
              if (f.column === 'no_expd' || f.column === 'expediente') {
                return String(val || '') === f.value;
              }
              if (f.column === 'tipo_documento') {
                return String(val || '').toUpperCase() === f.value.toUpperCase();
              }
              if (f.column === 'estado_tarjeta') {
                return String(val || '').toLowerCase() === f.value.toLowerCase();
              }
              if (f.column === 'estado_contador') {
                return String(val || '').toLowerCase() === f.value.toLowerCase();
              }
              return String(val || '').toLowerCase().includes(f.value.toLowerCase());
            });
          });
        }

        if (dataset.length === 0) {
          alert('No hay registros que coincidan con los filtros aplicados para exportar');
          this.cdr.detectChanges();
          return;
        }

        this.descargarArchivoCSV(dataset, visibleCols, 'reporte_contadores');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.exportandoCSV = false;
        console.error('Error al exportar CSV de contadores:', err);
        if (this.filteredTarjetas && this.filteredTarjetas.length > 0) {
          this.descargarArchivoCSV(this.filteredTarjetas, visibleCols, 'reporte_contadores');
        } else {
          alert('No fue posible exportar los registros.');
        }
        this.cdr.detectChanges();
      }
    });
  }

  private descargarArchivoCSV(dataset: any[], visibleCols: TableColumn[], prefix: string): void {
    const headers = visibleCols.map(c => `"${c.label.replace(/"/g, '""')}"`);
    const rows = dataset.map(t => {
      return visibleCols.map(c => {
        let val = (t as any)[c.key];
        if (c.key === 'nombre_completo' && !val) {
          val = `${t.nombres || ''} ${t.primer_apellido || ''} ${t.segundo_apellido || ''}`.trim();
        }
        if (c.key === 'tipo_asociado' && val) {
          val = formatTipoSolicitud(val);
        }
        if (c.key === 'version_firma' && val) {
          const s = String(val).trim();
          val = s.toLowerCase().startsWith('v') ? s : `v${s}`;
        }
        if (val === undefined || val === null) val = '';
        return `"${String(val).replace(/"/g, '""')}"`;
      }).join(';');
    });
    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${prefix}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}
