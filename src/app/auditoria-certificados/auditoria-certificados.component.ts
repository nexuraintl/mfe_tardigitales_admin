import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { API_BASE, CLIENT_ID } from '../core/config/api.config';
import { ErrorHandlerService, AppError } from '../core/services/error-handler.service';
import { NxAlertComponent } from '../shared/components/alert/alert.component';
import { NxFieldErrorComponent } from '../shared/components/field-error/field-error.component';

export interface AuditoriaCertificadoLog {
  id: number;
  fecha_hora: string;
  canal: string;
  operacion: string;
  numero_certificado: string | null;
  tipo_persona: string | null;
  endpoint: string;
  metodo: string;
  codigo_http: number | null;
  duracion_ms: number | null;
  correlation_id: string | null;
  signature_code: string | null;
  url: string;
  parametros_peticion: any;
  cuerpo_respuesta_peticion: any;
}

export interface SelectOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-auditoria-certificados',
  standalone: true,
  imports: [CommonModule, FormsModule, NxAlertComponent, NxFieldErrorComponent],
  templateUrl: './auditoria-certificados.component.html',
  styleUrl: './auditoria-certificados.component.css'
})
export class AuditoriaCertificadosComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private errorHandler = inject(ErrorHandlerService);

  clientId: number = CLIENT_ID;
  logs: AuditoriaCertificadoLog[] = [];
  loading: boolean = false;
  currentError: AppError | null = null;
  dateRangeError: string = '';

  readonly canalOptions: SelectOption[] = [
    { value: 'MYJCC_IN', label: 'MyJCC (entrada)' },
    { value: 'CAMERCLOUD_OUT', label: 'CamerCloud (salida)' }
  ];

  readonly operacionOptions: SelectOption[] = [
    { value: 'procesar_certificado', label: 'Procesar certificado (MyJCC)' },
    { value: 'camercloud_token', label: 'Token OAuth2 (CamerCloud)' },
    { value: 'camercloud_certificados', label: 'Consultar certificados cliente (CamerCloud)' },
    { value: 'camercloud_crear_firma', label: 'Crear solicitud de firma (CamerCloud)' },
    { value: 'camercloud_ejecutar_firma', label: 'Ejecutar firma PAdES (CamerCloud)' },
    { value: 'camercloud_descargar', label: 'Descargar PDF firmado (CamerCloud)' }
  ];

  // Filtros
  filterFrom: string = '';
  filterTo: string = '';
  filterText: string = '';
  filterCanal: string = '';
  filterOperacion: string = '';
  filterMethod: string = '';
  filterHttp: string = '';

  // Ordenamiento
  sortDirection: 'asc' | 'desc' = 'desc';

  // Paginación servidor
  pageSize: number = 10;
  pageSizeOptions: number[] = [5, 10, 20, 50];
  currentPage: number = 1;
  totalRecordsCount: number = 0;
  totalPagesCount: number = 0;

  // Acordeón y estado de copiado
  expandedIds: Set<number> = new Set<number>();
  copiedKey: string | null = null;
  private copiedTimeout: any = null;

  ngOnInit(): void {
    this.cargarAuditoria();
  }

  validarRangoFechas(): boolean {
    if (this.filterFrom && this.filterTo && this.filterFrom > this.filterTo) {
      this.dateRangeError = 'La fecha "Desde" debe ser anterior o igual a "Hasta".';
      return false;
    }
    this.dateRangeError = '';
    return true;
  }

  aplicarFiltros(): void {
    if (!this.validarRangoFechas()) {
      return;
    }
    this.currentPage = 1;
    this.cargarAuditoria();
  }

  filtrarPorCorrelacion(correlationId: string): void {
    if (!correlationId) return;
    this.filterCanal = '';
    this.filterOperacion = '';
    this.filterMethod = '';
    this.filterHttp = '';
    this.filterText = correlationId;
    this.currentPage = 1;
    this.cargarAuditoria();
  }

  cargarAuditoria(): void {
    if (!this.validarRangoFechas()) {
      return;
    }

    this.loading = true;
    this.currentError = null;

    let url = `${API_BASE}/tarjetas/auditoria-certificados/list?client_id=${this.clientId}&page=${this.currentPage}&page_size=${this.pageSize}&sort_dir=${this.sortDirection}`;

    if (this.filterFrom) {
      url += `&fecha_desde=${encodeURIComponent(this.filterFrom.replace('T', ' '))}`;
    }
    if (this.filterTo) {
      url += `&fecha_hasta=${encodeURIComponent(this.filterTo.replace('T', ' '))}`;
    }
    if (this.filterCanal) {
      url += `&canal=${encodeURIComponent(this.filterCanal)}`;
    }
    if (this.filterOperacion) {
      url += `&operacion=${encodeURIComponent(this.filterOperacion)}`;
    }
    if (this.filterMethod) {
      url += `&metodo=${encodeURIComponent(this.filterMethod)}`;
    }
    if (this.filterHttp) {
      url += `&codigo_http=${encodeURIComponent(this.filterHttp)}`;
    }
    if (this.filterText && this.filterText.trim()) {
      url += `&texto=${encodeURIComponent(this.filterText.trim())}`;
    }

    url += `&_t=${Date.now()}`;

    this.http.get<any>(url).subscribe({
      next: (res) => {
        const rawList = Array.isArray(res) ? res : (res && Array.isArray(res.data) ? res.data : []);
        this.totalRecordsCount = Array.isArray(res) ? rawList.length : (res?.total ?? rawList.length);
        this.totalPagesCount = Array.isArray(res)
          ? Math.ceil(this.totalRecordsCount / this.pageSize)
          : (res?.total_pages ?? Math.ceil(this.totalRecordsCount / this.pageSize));

        this.logs = rawList.map((item: any, index: number) => ({
          id: item.id ?? ((this.currentPage - 1) * this.pageSize + index + 1),
          fecha_hora: item.fecha_hora || '',
          canal: item.canal || 'MYJCC_IN',
          operacion: item.operacion || 'procesar_certificado',
          numero_certificado: item.numero_certificado || null,
          tipo_persona: item.tipo_persona || null,
          endpoint: item.endpoint || item.url || '',
          metodo: (item.metodo || 'POST').toUpperCase(),
          codigo_http: item.codigo_http !== undefined && item.codigo_http !== null ? Number(item.codigo_http) : null,
          duracion_ms: item.duracion_ms !== undefined && item.duracion_ms !== null ? Number(item.duracion_ms) : null,
          correlation_id: item.correlation_id || null,
          signature_code: item.signature_code || null,
          url: item.url || item.endpoint || '',
          parametros_peticion: item.parametros_peticion ?? null,
          cuerpo_respuesta_peticion: item.cuerpo_respuesta_peticion ?? null
        }));
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar auditoría de certificados:', err);
        this.currentError = this.errorHandler.parseError(
          err,
          'MS_3854_AUDITORIA_CERTIFICADOS_GET',
          `${API_BASE}/tarjetas/auditoria-certificados/list`
        );
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  limpiarFiltros(): void {
    this.filterFrom = '';
    this.filterTo = '';
    this.filterText = '';
    this.filterCanal = '';
    this.filterOperacion = '';
    this.filterMethod = '';
    this.filterHttp = '';
    this.dateRangeError = '';
    this.currentPage = 1;
    this.cargarAuditoria();
  }

  get hasActiveFilters(): boolean {
    return Boolean(
      this.filterFrom ||
      this.filterTo ||
      this.filterText.trim() ||
      this.filterCanal ||
      this.filterOperacion ||
      this.filterMethod ||
      this.filterHttp
    );
  }

  get totalPages(): number {
    return Math.max(1, this.totalPagesCount || 1);
  }

  get totalRecords(): number {
    return this.totalRecordsCount;
  }

  get recordRangeStart(): number {
    return this.totalRecordsCount ? (this.currentPage - 1) * this.pageSize + 1 : 0;
  }

  get recordRangeEnd(): number {
    return Math.min(this.currentPage * this.pageSize, this.totalRecordsCount);
  }

  get pagesArray(): number[] {
    const pages: number[] = [];
    const maxVisible = 5;
    let start = Math.max(1, this.currentPage - Math.floor(maxVisible / 2));
    let end = Math.min(this.totalPages, start + maxVisible - 1);

    if (end - start + 1 < maxVisible) {
      start = Math.max(1, end - maxVisible + 1);
    }

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }

  cambiarTamanoPagina(nuevoTamano: any): void {
    this.pageSize = Number(nuevoTamano);
    this.currentPage = 1;
    this.cargarAuditoria();
  }

  cambiarPagina(p: number): void {
    if (p >= 1 && p <= this.totalPages && p !== this.currentPage) {
      this.currentPage = p;
      this.cargarAuditoria();
    }
  }

  toggleSortDate(): void {
    this.sortDirection = this.sortDirection === 'desc' ? 'asc' : 'desc';
    this.currentPage = 1;
    this.cargarAuditoria();
  }

  toggleExpand(id: number): void {
    if (this.expandedIds.has(id)) {
      this.expandedIds.delete(id);
    } else {
      this.expandedIds.add(id);
    }
  }

  isExpanded(id: number): boolean {
    return this.expandedIds.has(id);
  }

  getCanalBadge(canal: string): { label: string; cssClass: string; icon: string } {
    if (canal === 'CAMERCLOUD_OUT') {
      return {
        label: 'CamerCloud',
        cssClass: 'bg-warning-subtle text-warning-emphasis border border-warning-subtle',
        icon: 'fa-cloud-upload'
      };
    }
    return {
      label: 'MyJCC',
      cssClass: 'bg-primary-subtle text-primary border border-primary-subtle',
      icon: 'fa-arrow-down'
    };
  }

  getOperacionLabel(opKey: string): string {
    const found = this.operacionOptions.find(opt => opt.value === opKey);
    return found ? found.label : opKey;
  }

  getHttpBadge(log: AuditoriaCertificadoLog): { label: string; cssClass: string } {
    if (log.codigo_http === null || log.codigo_http === 0) {
      return { label: 'Sin respuesta', cssClass: 'bg-danger-subtle text-danger border border-danger-subtle' };
    }
    if (log.codigo_http >= 400) {
      return { label: String(log.codigo_http), cssClass: 'bg-danger-subtle text-danger border border-danger-subtle' };
    }
    return { label: String(log.codigo_http), cssClass: 'bg-success-subtle text-success border border-success-subtle' };
  }

  formatRequestPayload(log: AuditoriaCertificadoLog): string {
    const raw = log.parametros_peticion;
    if (!raw) {
      return JSON.stringify({ nota: log.metodo === 'GET' ? 'GET sin cuerpo' : 'Sin cuerpo registrado' }, null, 2);
    }
    return this.formatJson(raw);
  }

  formatResponsePayload(log: AuditoriaCertificadoLog): string {
    if (log.cuerpo_respuesta_peticion === null || log.cuerpo_respuesta_peticion === undefined) {
      return JSON.stringify({ nota: 'No se registró cuerpo de respuesta.' }, null, 2);
    }
    return this.formatJson(log.cuerpo_respuesta_peticion);
  }

  formatJson(obj: any): string {
    if (obj === null || obj === undefined) return 'Sin datos';
    let dataObj = obj;
    if (typeof obj === 'string') {
      try {
        dataObj = JSON.parse(obj);
      } catch {
        return obj;
      }
    }
    const masked = this.maskSensitiveKeys(JSON.parse(JSON.stringify(dataObj)));
    return JSON.stringify(masked, null, 2);
  }

  async copiarJson(key: string, content: string): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(content);
      }
      this.copiedKey = key;
      if (this.copiedTimeout) {
        clearTimeout(this.copiedTimeout);
      }
      this.copiedTimeout = setTimeout(() => {
        this.copiedKey = null;
        this.cdr.detectChanges();
      }, 1800);
      this.cdr.detectChanges();
    } catch {
      // Silencioso si el navegador restringe portapapeles sin HTTPS
    }
  }

  private maskSensitiveKeys(data: any): any {
    if (!data || typeof data !== 'object') return data;
    if (Array.isArray(data)) {
      return data.map(item => this.maskSensitiveKeys(item));
    }
    const sensitiveRegex = /^(authorization|access_token|refresh_token|client_secret|secret|password|bearer|api_key)$/i;
    for (const key of Object.keys(data)) {
      if (sensitiveRegex.test(key)) {
        data[key] = '********************';
      } else if (typeof data[key] === 'object') {
        data[key] = this.maskSensitiveKeys(data[key]);
      }
    }
    return data;
  }
}
