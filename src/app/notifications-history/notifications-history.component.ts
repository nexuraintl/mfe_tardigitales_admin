import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef, Renderer2 } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterModule } from '@angular/router';
import { API_BASE, CLIENT_ID } from '../core/config/api.config';
import { ErrorHandlerService, AppError } from '../core/services/error-handler.service';
import { NxAlertComponent } from '../shared/components/alert/alert.component';

interface NotificationItem {
  id: number;
  client_id?: number;
  titulo: string;
  canal: string;
  audiencia: string;
  destinatarios: number;
  fecha: string;
  estado: 'Entregada' | 'Programada' | 'Fallida' | 'En proceso';
  creadoPor: string;
  mensaje?: string;
}

@Component({
  selector: 'app-notifications-history',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NxAlertComponent],
  templateUrl: './notifications-history.component.html',
  styleUrl: './notifications-history.component.css'
})
export class NotificationsHistoryComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private errorHandler = inject(ErrorHandlerService);
  private renderer = inject(Renderer2);
  clientId: number = CLIENT_ID;

  notificaciones: NotificationItem[] = [];
  currentError: AppError | null = null;
  successMsg: string = '';
  alertType: 'success' | 'warning' = 'success';
  loading: boolean = false;

  // Filtros y Búsqueda
  searchQuery: string = '';
  selectedChannel: string = '';
  selectedStatus: string = '';
  dateFrom: string = '';
  dateTo: string = '';

  // Paginación y Ordenamiento Nativo en Angular
  currentPage: number = 1;
  pageSize: number = 10;
  pageSizeOptions: number[] = [5, 10, 25, 50];
  sortColumn: keyof NotificationItem | 'id' = 'fecha';
  sortDirection: 'asc' | 'desc' = 'desc';

  // Detalle de Notificación (Modal)
  selectedNotification: NotificationItem | null = null;
  isModalOpen: boolean = false;

  irACrearNotificacion(): void {
    this.router.navigate(['/crear-notificacion']);
  }

  ngOnInit(): void {
    const navState = history.state;
    if (navState && navState.successMsg) {
      this.successMsg = navState.successMsg;
      this.alertType = navState.alertType === 'warning' ? 'warning' : 'success';
    }
    this.cargarNotificaciones();
  }

  cargarNotificaciones(): void {
    this.loading = true;
    this.currentError = null;

    const ts = new Date().getTime();
    this.http.get<NotificationItem[]>(`${API_BASE}/notificaciones/list?client_id=${this.clientId}&_t=${ts}`)
      .subscribe({
        next: (data: any) => {
          this.notificaciones = Array.isArray(data) ? data : (data?.data || []);
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Error al cargar notificaciones de la API:', err);
          this.currentError = this.errorHandler.parseError(err, 'MS_3820_NOTIFICACIONES_GET', `${API_BASE}/notificaciones/list`);
          this.loading = false;
          this.cdr.detectChanges();
        }
      });
  }

  private parseDateToIso(fechaStr?: string): string {
    if (!fechaStr) return '';
    const dmy = fechaStr.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (dmy) {
      const [, day, month, year] = dmy;
      return `${year}-${month}-${day}`;
    }
    const iso = fechaStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
      return `${iso[1]}-${iso[2]}-${iso[3]}`;
    }
    return '';
  }

  private parseDateToTimestamp(fechaStr?: string): number {
    if (!fechaStr) return 0;
    const dmy = fechaStr.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (dmy) {
      const [, day, month, year, hour = '0', min = '0', sec = '0'] = dmy;
      return new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(min), Number(sec)).getTime();
    }
    const parsed = Date.parse(fechaStr.replace(' ', 'T'));
    return isNaN(parsed) ? 0 : parsed;
  }

  // Filtrado reactivo puro
  get filteredNotifications(): NotificationItem[] {
    return this.notificaciones.filter(n => {
      const q = this.searchQuery.toLowerCase().trim();
      const matchSearch = !q ||
        (n.titulo && n.titulo.toLowerCase().includes(q)) ||
        (n.creadoPor && n.creadoPor.toLowerCase().includes(q)) ||
        (n.audiencia && n.audiencia.toLowerCase().includes(q)) ||
        (n.id && n.id.toString().includes(q));

      const matchChannel = !this.selectedChannel || n.canal === this.selectedChannel;
      const matchStatus = !this.selectedStatus || n.estado === this.selectedStatus;

      let matchDate = true;
      if (this.dateFrom || this.dateTo) {
        const nDateIso = this.parseDateToIso(n.fecha);
        if (this.dateFrom && (!nDateIso || nDateIso < this.dateFrom)) matchDate = false;
        if (this.dateTo && (!nDateIso || nDateIso > this.dateTo)) matchDate = false;
      }

      return matchSearch && matchChannel && matchStatus && matchDate;
    });
  }

  get sortedNotifications(): NotificationItem[] {
    const list = [...this.filteredNotifications];
    const col = this.sortColumn;
    const dir = this.sortDirection === 'asc' ? 1 : -1;

    return list.sort((a, b) => {
      if (col === 'fecha') {
        const tsA = this.parseDateToTimestamp(a.fecha);
        const tsB = this.parseDateToTimestamp(b.fecha);
        if (tsA !== tsB) return (tsA - tsB) * dir;
        return ((a.id || 0) - (b.id || 0)) * dir;
      }

      const valA = (a as any)[col];
      const valB = (b as any)[col];

      if (valA === valB) return 0;
      if (valA === undefined || valA === null) return 1 * dir;
      if (valB === undefined || valB === null) return -1 * dir;

      if (typeof valA === 'number' && typeof valB === 'number') {
        return (valA - valB) * dir;
      }
      return String(valA).localeCompare(String(valB), 'es', { numeric: true }) * dir;
    });
  }

  get pagedNotifications(): NotificationItem[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.sortedNotifications.slice(start, start + this.pageSize);
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredNotifications.length / this.pageSize));
  }

  get totalRecords(): number {
    return this.filteredNotifications.length;
  }

  get startRecord(): number {
    if (this.totalRecords === 0) return 0;
    return (this.currentPage - 1) * this.pageSize + 1;
  }

  get endRecord(): number {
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

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }

  ordenarPor(columna: keyof NotificationItem | 'id'): void {
    if (this.sortColumn === columna) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = columna;
      this.sortDirection = 'desc';
    }
    this.currentPage = 1;
  }

  cambiarPagina(p: number): void {
    if (p >= 1 && p <= this.totalPages) {
      this.currentPage = p;
    }
  }

  cambiarTamanoPagina(nuevoTamano: number): void {
    this.pageSize = Number(nuevoTamano);
    this.currentPage = 1;
  }

  onFilterChange(): void {
    this.currentPage = 1;
  }

  limpiarFiltros(): void {
    this.searchQuery = '';
    this.selectedChannel = '';
    this.selectedStatus = '';
    this.dateFrom = '';
    this.dateTo = '';
    this.currentPage = 1;
    this.cdr.detectChanges();
  }

  // Estadísticas calculadas de manera global
  get totalCount(): number {
    return this.notificaciones.length;
  }

  get deliveredCount(): number {
    return this.notificaciones.filter(n => n.estado === 'Entregada').length;
  }

  get scheduledCount(): number {
    return this.notificaciones.filter(n => n.estado === 'Programada').length;
  }

  get failedCount(): number {
    return this.notificaciones.filter(n => n.estado === 'Fallida').length;
  }

  trackByNotifId(index: number, item: NotificationItem): number | string {
    return item.id || index;
  }

  ngOnDestroy(): void {
    this.releaseScrollLock();
  }

  private handleScrollLock(lock: boolean): void {
    if (typeof document === 'undefined') return;
    if (lock) {
      this.renderer.addClass(document.body, 'modal-open');
      this.renderer.setStyle(document.body, 'overflow', 'hidden');
      const content = document.querySelector('.content-area') as HTMLElement;
      if (content) this.renderer.setStyle(content, 'overflow', 'hidden');
    } else {
      this.releaseScrollLock();
    }
  }

  private releaseScrollLock(): void {
    if (typeof document === 'undefined') return;
    this.renderer.removeClass(document.body, 'modal-open');
    this.renderer.removeStyle(document.body, 'overflow');
    const content = document.querySelector('.content-area') as HTMLElement;
    if (content) this.renderer.removeStyle(content, 'overflow');
  }

  verDetalle(notificacion: NotificationItem): void {
    this.selectedNotification = notificacion;
    this.isModalOpen = true;
    this.handleScrollLock(true);
  }

  cerrarModal(): void {
    this.isModalOpen = false;
    this.selectedNotification = null;
    this.handleScrollLock(false);
  }

  exportarCSV(): void {
    if (!this.filteredNotifications || this.filteredNotifications.length === 0) {
      alert('No hay registros para exportar');
      return;
    }
    const headers = ['ID', 'Título', 'Canal', 'Audiencia', 'Destinatarios', 'Fecha', 'Estado', 'Creado Por'];
    const rows = this.filteredNotifications.map((n: NotificationItem) => [
      n.id,
      `"${(n.titulo || '').replace(/"/g, '""')}"`,
      `"${n.canal}"`,
      `"${n.audiencia}"`,
      n.destinatarios,
      `"${n.fecha}"`,
      `"${n.estado}"`,
      `"${n.creadoPor}"`
    ]);
    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((e: any[]) => e.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `historial_notificaciones_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}
