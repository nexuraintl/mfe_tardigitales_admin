import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, switchMap } from 'rxjs/operators';
import { CertificadosService } from '../core/services/certificados.service';
import { PermissionsService } from '../core/services/permissions.service';
import { PERMISSIONS } from '../core/constants/permissions.constants';
import { CertificadoItem, FiltroCertificados } from '../core/models/certificados.models';
import { ModalDetalleCertificadoComponent } from './components/modal-detalle-certificado/modal-detalle-certificado.component';
import { HasPermissionDirective } from '../shared/directives/has-permission.directive';

@Component({
  selector: 'app-certificados',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalDetalleCertificadoComponent, HasPermissionDirective],
  templateUrl: './certificados.component.html'
})
export class CertificadosComponent implements OnInit, OnDestroy {
  private certificadosService = inject(CertificadosService);
  private permissionsService = inject(PermissionsService);
  private cdr = inject(ChangeDetectorRef);

  // Filtros
  searchQuery = '';
  holderType: 'todos' | 'contador' | 'sociedad' = 'todos';

  // Paginación servidor
  pageSize = 20;
  pageSizeOptions: number[] = [10, 20, 50, 100];
  currentPage = 1;
  totalRecords = 0;

  // Datos
  certificados: CertificadoItem[] = [];
  isLoading = false;
  exportandoCSV = false;

  // Modal
  selectedCertificado: CertificadoItem | null = null;
  isModalOpen = false;

  // Estado de descarga
  descargandoId: string | null = null;
  mensajeExito: string | null = null;
  mensajeError: string | null = null;

  private searchTrigger$ = new Subject<void>();
  private loadTrigger$ = new Subject<void>();
  private subscriptions = new Subscription();

  ngOnInit(): void {
    this.subscriptions.add(
      this.searchTrigger$.pipe(debounceTime(300)).subscribe(() => {
        this.currentPage = 1;
        this.cargarCertificados();
      })
    );

    this.subscriptions.add(
      this.loadTrigger$
        .pipe(
          switchMap(() => {
            this.isLoading = true;
            this.cdr.detectChanges();
            const filtros: FiltroCertificados = {
              search: this.searchQuery,
              holderType: this.holderType,
              page: this.currentPage,
              pageSize: this.pageSize
            };
            return this.certificadosService.getCertificados(filtros);
          })
        )
        .subscribe({
          next: (res) => {
            this.certificados = res?.items || [];
            this.totalRecords = res?.total ?? this.certificados.length;
            this.isLoading = false;
            this.cdr.detectChanges();
          },
          error: () => {
            this.isLoading = false;
            this.cdr.detectChanges();
          }
        })
    );

    this.cargarCertificados();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  cargarCertificados(): void {
    this.loadTrigger$.next();
  }

  onSearchChange(): void {
    this.searchTrigger$.next();
  }

  onHolderTypeChange(tipo: 'todos' | 'contador' | 'sociedad'): void {
    this.holderType = tipo;
    this.currentPage = 1;
    this.cargarCertificados();
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalRecords / this.pageSize));
  }

  get recordRangeStart(): number {
    return this.totalRecords ? (this.currentPage - 1) * this.pageSize + 1 : 0;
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

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }

  cambiarTamanoPagina(nuevoTamano: any): void {
    this.pageSize = Number(nuevoTamano);
    this.currentPage = 1;
    this.cargarCertificados();
  }

  cambiarPagina(p: number): void {
    if (p >= 1 && p <= this.totalPages && p !== this.currentPage) {
      this.currentPage = p;
      this.cargarCertificados();
    }
  }

  abrirDetalle(certificado: CertificadoItem): void {
    this.selectedCertificado = certificado;
    this.isModalOpen = true;
    this.cdr.detectChanges();
  }

  cerrarModal(): void {
    this.selectedCertificado = null;
    this.isModalOpen = false;
    this.cdr.detectChanges();
  }

  descargarCertificado(certificado: CertificadoItem): void {
    this.descargandoId = certificado.certificateNumber;
    this.mensajeExito = null;
    this.mensajeError = null;
    this.cdr.detectChanges();

    this.certificadosService.descargarCertificadoPdf(certificado.certificateNumber).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `certificado-${certificado.certificateNumber}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        this.descargandoId = null;
        this.mensajeExito = `Certificado ${certificado.certificateNumber} descargado exitosamente.`;
        this.cdr.detectChanges();

        setTimeout(() => {
          this.mensajeExito = null;
          this.cdr.detectChanges();
        }, 4000);
      },
      error: (err) => {
        console.error('[CertificadosComponent] Error descargando PDF desde backend:', err);
        this.descargandoId = null;
        this.mensajeError = `No fue posible descargar el certificado ${certificado.certificateNumber}. Intente nuevamente.`;
        this.cdr.detectChanges();

        setTimeout(() => {
          this.mensajeError = null;
          this.cdr.detectChanges();
        }, 6000);
      }
    });
  }

  limpiarFiltros(): void {
    this.searchQuery = '';
    this.holderType = 'todos';
    this.currentPage = 1;
    this.cargarCertificados();
  }

  exportarCSV(): void {
    if (!this.permissionsService.hasPermission(PERMISSIONS.CERT_EXPORTAR_CSV)) {
      return;
    }
    if (this.exportandoCSV) {
      return;
    }

    this.mensajeExito = null;
    this.mensajeError = null;
    this.exportandoCSV = true;
    this.cdr.detectChanges();

    this.certificadosService
      .getTodosCertificados({
        search: this.searchQuery,
        holderType: this.holderType
      })
      .subscribe({
        next: (todos) => {
          this.exportandoCSV = false;

          if (!todos.length) {
            this.mensajeError = 'No hay certificados disponibles para exportar con los filtros actuales.';
            this.cdr.detectChanges();
            setTimeout(() => {
              this.mensajeError = null;
              this.cdr.detectChanges();
            }, 4000);
            return;
          }

          const separador = ';';
          const csvValue = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;

          const cabeceras = [
            'Tipo',
            'Número de certificado',
            'NIT / Número de documento',
            'Nombre completo / Razón social',
            'Tarjeta profesional / Código',
            'Fecha de generación',
            'Fecha de firma',
            'Estado',
            'Cantidad de antecedentes'
          ];

          const lineas = [
            cabeceras.map(csvValue).join(separador),
            ...todos.map((cert) => [
              csvValue(cert.type),
              csvValue(cert.certificateNumber),
              csvValue(cert.identifier),
              csvValue(cert.holder),
              csvValue(cert.type === 'Contador' ? (cert.professionalCard || '') : (cert.companyCode || '')),
              csvValue(cert.generatedAt || ''),
              csvValue(cert.signedAt || 'No disponible'),
              csvValue(cert.status || ''),
              csvValue(cert.antecedents?.length ?? 0)
            ].join(separador))
          ];

          const csvContent = '\uFEFF' + lineas.join('\r\n');
          const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          const fecha = new Date().toISOString().slice(0, 10);
          link.href = url;
          link.download = `certificados_${fecha}.csv`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.URL.revokeObjectURL(url);

          this.mensajeExito = `Se exportaron ${todos.length} certificado${todos.length === 1 ? '' : 's'} en formato CSV.`;
          this.cdr.detectChanges();
          setTimeout(() => {
            this.mensajeExito = null;
            this.cdr.detectChanges();
          }, 4000);
        },
        error: (err) => {
          console.error('[CertificadosComponent] Error exportando certificados a CSV:', err);
          this.exportandoCSV = false;
          this.mensajeError = 'No fue posible exportar los certificados en formato CSV. Intente nuevamente.';
          this.cdr.detectChanges();
          setTimeout(() => {
            this.mensajeError = null;
            this.cdr.detectChanges();
          }, 6000);
        }
      });
  }
}
