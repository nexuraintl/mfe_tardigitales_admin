import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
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
export class CertificadosComponent implements OnInit {
  private certificadosService = inject(CertificadosService);
  private permissionsService = inject(PermissionsService);
  private cdr = inject(ChangeDetectorRef);

  // Filtros
  searchQuery = '';
  holderType: 'todos' | 'contador' | 'sociedad' = 'todos';

  // Datos
  certificados: CertificadoItem[] = [];
  isLoading = false;

  // Modal
  selectedCertificado: CertificadoItem | null = null;
  isModalOpen = false;

  // Estado de descarga
  descargandoId: string | null = null;
  mensajeExito: string | null = null;
  mensajeError: string | null = null;

  ngOnInit(): void {
    this.cargarCertificados();
  }

  cargarCertificados(): void {
    this.isLoading = true;
    const filtros: FiltroCertificados = {
      search: this.searchQuery,
      holderType: this.holderType
    };

    this.certificadosService.getCertificados(filtros).subscribe({
      next: (data) => {
        this.certificados = data || [];
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  onSearchChange(): void {
    this.cargarCertificados();
  }

  onHolderTypeChange(tipo: 'todos' | 'contador' | 'sociedad'): void {
    this.holderType = tipo;
    this.cargarCertificados();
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
    this.cargarCertificados();
  }

  exportarCSV(): void {
    if (!this.permissionsService.hasPermission(PERMISSIONS.CERT_EXPORTAR_CSV)) {
      return;
    }
    this.mensajeExito = null;
    this.mensajeError = null;

    if (!this.certificados.length) {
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
      ...this.certificados.map((cert) => [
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

    this.mensajeExito = `Se exportaron ${this.certificados.length} certificado${this.certificados.length === 1 ? '' : 's'} en formato CSV.`;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.mensajeExito = null;
      this.cdr.detectChanges();
    }, 4000);
  }
}
