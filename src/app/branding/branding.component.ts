import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, ActivatedRoute, NavigationEnd } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { API_BASE, CLIENT_ID } from '../core/config/api.config';
import { ErrorHandlerService, AppError } from '../core/services/error-handler.service';
import { NxAlertComponent } from '../shared/components/alert/alert.component';
import { NxFieldErrorComponent } from '../shared/components/field-error/field-error.component';
import { PHOTO_CARD_PATH, DEFAULT_AVATAR_PATH, getFotoContadorOrDefault } from '../core/constants/assets.constants';
import { TarjetaCredencialComponent, CredencialDatos, CredencialBranding } from '../shared/components/tarjeta-credencial/tarjeta-credencial.component';
import { HasPermissionDirective } from '../shared/directives/has-permission.directive';
import { PERMISSIONS } from '../core/constants/permissions.constants';

export interface BrandingHistoryItem {
  id?: number;
  version: number;
  stamp?: string;
  created_at?: string;
  published: boolean;
  color_fondo: string;
  color_letra: string;
  color_letra_impresion?: string;
  logo?: string;
  patron?: string;
  logo_impresion?: string;
  patron_impresion?: string;
  nombre_director?: string;
  firma_director?: string;
  observacion?: string | null;
}

@Component({
  selector: 'app-branding',
  standalone: true,
  imports: [CommonModule, FormsModule, NxAlertComponent, TarjetaCredencialComponent, NxFieldErrorComponent, HasPermissionDirective],
  templateUrl: './branding.component.html',
  styleUrls: ['./branding.component.css']
})
export class BrandingComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private cdr = inject(ChangeDetectorRef);
  private errorHandler = inject(ErrorHandlerService);

  private routerSubscription?: Subscription;
  private currentUrl: string = '';

  clientId: number = CLIENT_ID;
  tipoId: number = 1; // 1: Contadores, 2: Sociedades
  moduleName: string = 'contadores';
  label: string = 'Contadores';

  get permisoGuardar(): string {
    return this.moduleName === 'sociedades' ? PERMISSIONS.BRAND_SOC_GUARDAR : PERMISSIONS.BRAND_CONT_GUARDAR;
  }

  get permisoPublicar(): string {
    return this.moduleName === 'sociedades' ? PERMISSIONS.BRAND_SOC_PUBLICAR : PERMISSIONS.BRAND_CONT_PUBLICAR;
  }

  loading: boolean = false;
  saving: boolean = false;
  publishing: boolean = false;
  currentError: AppError | null = null;
  mensajeExito: string = '';

  // Validaciones inline
  errorLogo: string = '';
  errorPatron: string = '';
  errorColorFondo: string = '';
  errorColorLetra: string = '';
  errorLogoImpresion: string = '';
  errorPatronImpresion: string = '';

  publishedVersion: number | null = null;
  publishedObservacion: string = '';
  selectedVersionNumber: number | null = null;
  selectedVersionObservacion: string = '';

  // Modal de justificación de publicación
  isPublishModalOpen: boolean = false;
  versionToPublish: number | null = null;
  observacionPublicacion: string = '';
  errorObservacionPublicacion: string = '';


  // Form / Draft fields
  modoPreview: 'digital' | 'impresion' = 'digital';
  colorFondo: string = '#14275f';
  colorLetra: string = '#ffffff';
  colorLetraImpresion: string = '#0f172a';

  logoFile: File | null = null;
  logoPreviewUrl: string | null = null;
  logoSourceText: string = '';

  patronFile: File | null = null;
  patronPreviewUrl: string | null = null;
  patronSourceText: string = '';

  logoImpresionFile: File | null = null;
  logoImpresionPreviewUrl: string | null = null;
  logoImpresionSourceText: string = '';

  patronImpresionFile: File | null = null;
  patronImpresionPreviewUrl: string | null = null;
  patronImpresionSourceText: string = '';

  selectedVersionBase: {
    color_fondo: string;
    color_letra: string;
    color_letra_impresion: string;
    logo: string | null;
    patron: string | null;
    logo_impresion: string | null;
    patron_impresion: string | null;
  } | null = null;

  get hasFormChanges(): boolean {
    if (this.logoFile !== null) return true;
    if (this.patronFile !== null) return true;
    if (this.logoImpresionFile !== null) return true;
    if (this.patronImpresionFile !== null) return true;
    if (!this.selectedVersionBase) return true;

    const bgChanged = (this.colorFondo || '').toLowerCase() !== (this.selectedVersionBase.color_fondo || '').toLowerCase();
    const textChanged = (this.colorLetra || '').toLowerCase() !== (this.selectedVersionBase.color_letra || '').toLowerCase();
    const textImpChanged = (this.colorLetraImpresion || '').toLowerCase() !== (this.selectedVersionBase.color_letra_impresion || '').toLowerCase();
    const logoChanged = (this.logoPreviewUrl || null) !== (this.selectedVersionBase.logo || null);
    const patronChanged = (this.patronPreviewUrl || null) !== (this.selectedVersionBase.patron || null);
    const logoImpChanged = (this.logoImpresionPreviewUrl || null) !== (this.selectedVersionBase.logo_impresion || null);
    const patronImpChanged = (this.patronImpresionPreviewUrl || null) !== (this.selectedVersionBase.patron_impresion || null);

    return bgChanged || textChanged || textImpChanged || logoChanged || patronChanged || logoImpChanged || patronImpChanged;
  }

  // Sample data for preview depending on module
  samplePhotoUrl: string = PHOTO_CARD_PATH;

  registrationLabel: string = 'Tarjeta profesional';
  registrationValue: string = '492031-T';
  dateLabel: string = 'Fecha Res. Inscripción';
  dateValue: string = '06 - Feb - 2026';
  expedientValue: string = '621948';
  holderLabel: string = 'Nombre y apellido';
  holderValue: string = 'Andrés Felipe Torres Cárdenas';
  documentLabel: string = 'Cédula de ciudadanía';
  documentValue: string = '1.053.892.146';
  extraLabel: string = 'Institución de Educación Superior';
  extraValue: string = 'Universidad de La Salle';
  resolutionValue: string = '289';

  get previewDatos(): CredencialDatos {
    return {
      matricula: this.registrationValue,
      fecha_resolucion: this.dateValue,
      resolucion: this.resolutionValue,
      expediente: this.expedientValue,
      solicitante: this.holderValue,
      documento: this.documentValue,
      universidad: this.extraValue,
      foto: this.samplePhotoUrl
    };
  }

  get previewBranding(): CredencialBranding {
    return {
      color_fondo: this.colorFondo,
      color_letra: this.colorLetra,
      color_letra_impresion: this.colorLetraImpresion,
      logo_url: this.logoPreviewUrl,
      logo_impresion_url: this.logoImpresionPreviewUrl,
      patron_url: this.patronPreviewUrl,
      patron_impresion_url: this.patronImpresionPreviewUrl
    };
  }

  historyVersions: BrandingHistoryItem[] = [];

  get latestVersionNumber(): number | null {
    if (!this.historyVersions.length) return null;
    return Math.max(...this.historyVersions.map((v) => v.version));
  }

  canPublishVersion(item: BrandingHistoryItem): boolean {
    return !item.published && this.latestVersionNumber !== null && item.version === this.latestVersionNumber;
  }

  ngOnInit(): void {
    this.currentUrl = this.router.url;
    this.detectModule();
    this.cargarDatos();

    this.routerSubscription = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event: NavigationEnd) => {
        if (this.currentUrl !== event.urlAfterRedirects) {
          this.currentUrl = event.urlAfterRedirects;
          this.detectModule();
          this.cargarDatos();
        }
      });
  }

  ngOnDestroy(): void {
    this.routerSubscription?.unsubscribe();
  }

  detectModule(): void {
    const url = this.router.url;
    this.logoFile = null;
    this.logoPreviewUrl = null;
    this.patronFile = null;
    this.patronPreviewUrl = null;
    this.logoImpresionFile = null;
    this.logoImpresionPreviewUrl = null;
    this.patronImpresionFile = null;
    this.patronImpresionPreviewUrl = null;
    this.colorLetraImpresion = '#0f172a';
    this.selectedVersionNumber = null;
    this.selectedVersionObservacion = '';
    this.publishedObservacion = '';
    this.isPublishModalOpen = false;
    this.versionToPublish = null;
    this.observacionPublicacion = '';
    this.errorObservacionPublicacion = '';

    if (url.includes('sociedades')) {
      this.tipoId = 2;
      this.moduleName = 'sociedades';
      this.label = 'Sociedades';

      // Custom card fields for Sociedades
      this.registrationLabel = 'NIT / Registro Sociedad';
      this.registrationValue = '5892';
      this.holderLabel = 'Razón social';
      this.holderValue = 'AUDITORES Y ASESORES S.A.S.';
      this.documentLabel = 'NIT';
      this.documentValue = '900.123.456-7';
      this.extraLabel = 'Tipo de Sociedad';
      this.extraValue = 'Sociedad de Contadores';
      this.resolutionValue = '1042';
      this.colorFondo = '#134567';
      this.colorLetra = '#ffffff';
    } else {
      this.tipoId = 1;
      this.moduleName = 'contadores';
      this.label = 'Contadores';

      // Custom card fields for Contadores
      this.registrationLabel = 'Tarjeta profesional';
      this.registrationValue = '492031-T';
      this.holderLabel = 'Nombre y apellido';
      this.holderValue = 'Andrés Felipe Torres Cárdenas';
      this.documentLabel = 'Cédula de ciudadanía';
      this.documentValue = '1.053.892.146';
      this.extraLabel = 'Institución de Educación Superior';
      this.extraValue = 'Universidad de La Salle';
      this.resolutionValue = '289';
      this.expedientValue = '621948';
      this.colorFondo = '#14275f';
      this.colorLetra = '#ffffff';
    }
  }

  cargarDatos(): void {
    this.loading = true;
    this.currentError = null;
    this.mensajeExito = '';

    // Fetch Published Info
    this.http
      .get<any>(`${API_BASE}/tarjetas/branding-credentials/info-published/${this.tipoId}?client_id=${this.clientId}`)
      .subscribe({
        next: (res) => {
          if (res) {
            const data = Array.isArray(res) ? res[0] : res;
            if (data && (data.color_fondo || data.logo || data.patron || data.version || data.version_publicada)) {
              const pubV = data.version !== undefined && data.version !== null
                ? Number(data.version)
                : (data.version_publicada ? Number(data.version_publicada) : null);
              this.publishedVersion = pubV;
              this.publishedObservacion = data.observacion || '';
              this.selectedVersionObservacion = data.observacion || '';
              if (data.color_fondo) this.colorFondo = data.color_fondo;
              if (data.color_letra) this.colorLetra = data.color_letra;
              if (data.color_letra_impresion) this.colorLetraImpresion = data.color_letra_impresion;
              if (data.logo) this.logoPreviewUrl = data.logo;
              if (data.patron) this.patronPreviewUrl = data.patron;
              if (data.logo_impresion) this.logoImpresionPreviewUrl = data.logo_impresion;
              if (data.patron_impresion) this.patronImpresionPreviewUrl = data.patron_impresion;

              this.selectedVersionBase = {
                color_fondo: this.colorFondo,
                color_letra: this.colorLetra,
                color_letra_impresion: this.colorLetraImpresion,
                logo: this.logoPreviewUrl,
                patron: this.patronPreviewUrl,
                logo_impresion: this.logoImpresionPreviewUrl,
                patron_impresion: this.patronImpresionPreviewUrl
              };

              this.cargarHistorial();
              return;
            }
          }
          this.cargarConfiguracionBase();
        },
        error: () => {
          // Si info-published devuelve 404 o falla, cargar la configuración general de info/{tipoId}
          this.cargarConfiguracionBase();
        }
      });
  }

  private cargarConfiguracionBase(): void {
    this.http
      .get<any>(`${API_BASE}/tarjetas/branding-credentials/info/${this.tipoId}?client_id=${this.clientId}`)
      .subscribe({
        next: (res) => {
          if (res) {
            const data = Array.isArray(res) ? res[0] : res;
            if (data) {
              if (data.version_publicada) this.publishedVersion = Number(data.version_publicada);
              if (data.observacion) {
                this.publishedObservacion = data.observacion;
                this.selectedVersionObservacion = data.observacion;
              }
              if (data.color_fondo) this.colorFondo = data.color_fondo;
              if (data.color_letra) this.colorLetra = data.color_letra;
              if (data.color_letra_impresion) this.colorLetraImpresion = data.color_letra_impresion;
              if (data.logo) this.logoPreviewUrl = data.logo;
              if (data.patron) this.patronPreviewUrl = data.patron;
              if (data.logo_impresion) this.logoImpresionPreviewUrl = data.logo_impresion;
              if (data.patron_impresion) this.patronImpresionPreviewUrl = data.patron_impresion;

              this.selectedVersionBase = {
                color_fondo: this.colorFondo,
                color_letra: this.colorLetra,
                color_letra_impresion: this.colorLetraImpresion,
                logo: this.logoPreviewUrl,
                patron: this.patronPreviewUrl,
                logo_impresion: this.logoImpresionPreviewUrl,
                patron_impresion: this.patronImpresionPreviewUrl
              };
            }
          }
          this.cargarHistorial();
        },
        error: () => {
          this.cargarHistorial();
        }
      });
  }

  private formatDate(rawDate?: string): string {
    if (!rawDate) return 'Fecha no disponible';
    try {
      const formattedInput = rawDate.includes('Z') || rawDate.includes('T') ? rawDate : rawDate.replace(' ', 'T');
      const date = new Date(formattedInput);
      if (isNaN(date.getTime())) return rawDate;

      const pad = (n: number) => (n < 10 ? '0' + n : n);
      const year = date.getFullYear();
      const month = pad(date.getMonth() + 1);
      const day = pad(date.getDate());
      const hours = pad(date.getHours());
      const minutes = pad(date.getMinutes());

      return `${year}-${month}-${day} ${hours}:${minutes}`;
    } catch {
      return rawDate;
    }
  }

  cargarHistorial(preferredVersionNumber?: number): void {
    this.http
      .get<any>(`${API_BASE}/tarjetas/branding-credentials/list-history-versions/${this.tipoId}?client_id=${this.clientId}`)
      .subscribe({
        next: (res) => {
          this.loading = false;
          const rawItems = Array.isArray(res) ? res : (res && Array.isArray(res.data) ? res.data : []);
          if (rawItems) {
            this.historyVersions = rawItems.map((item: any) => {
              const vNum = Number(item.version || item.version_actual || 1);
              const isItemPublished = item.publicado === true || item.publicado === 1 || item.publicado === '1' || item.publicado === 'Publicada';
              if (isItemPublished) {
                this.publishedVersion = vNum;
                this.publishedObservacion = item.observacion || '';
              }

              const isPublished = isItemPublished || (this.publishedVersion !== null && vNum === Number(this.publishedVersion));

              return {
                id: item.id || item.configuracion_branding_id,
                version: vNum,
                stamp: this.formatDate(item.created_at || item.created_at_formatted || item.fecha_creacion),
                published: isPublished,
                color_fondo: item.color_fondo,
                color_letra: item.color_letra,
                color_letra_impresion: item.color_letra_impresion,
                logo: item.logo,
                patron: item.patron,
                logo_impresion: item.logo_impresion,
                patron_impresion: item.patron_impresion,
                nombre_director: item.nombre_director,
                firma_director: item.firma_director,
                observacion: item.observacion || null
              };
            });

            // Re-evaluar published para asegurar concordancia exacta con la versión publicada
            if (this.publishedVersion !== null) {
              const pVer = Number(this.publishedVersion);
              this.historyVersions.forEach(hv => {
                hv.published = (hv.version === pVer);
              });
            }

            // Seleccionar la versión deseada: preferencia explicita -> publicada -> primera disponible
            let targetItem: BrandingHistoryItem | undefined;
            if (preferredVersionNumber !== undefined && preferredVersionNumber !== null) {
              targetItem = this.historyVersions.find(v => v.version === Number(preferredVersionNumber));
            }
            if (!targetItem && this.publishedVersion !== null) {
              targetItem = this.historyVersions.find(v => v.version === Number(this.publishedVersion));
            }
            if (!targetItem && this.historyVersions.length > 0) {
              targetItem = this.historyVersions[0];
            }

            if (targetItem) {
              this.seleccionarVersionHistorial(targetItem);
            }
          }
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Error al cargar historial de versiones:', err);
          this.loading = false;
          this.cdr.detectChanges();
        }
      });
  }

  onLogoSelected(event: any): void {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 300 * 1024) {
      event.target.value = '';
      this.errorLogo = 'El archivo de logo supera el tamaño máximo permitido de 300 KB.';
      return;
    }

    if (!this.isValidBrandingImageFile(file)) {
      event.target.value = '';
      this.errorLogo = 'Seleccione un formato de imagen válido para el logo (PNG, JPG, SVG o WEBP).';
      return;
    }

    this.errorLogo = '';
    this.logoFile = file;
    this.logoSourceText = `Archivo: ${file.name}`;
    this.currentError = null;

    const reader = new FileReader();
    reader.onload = (e: any) => {
      this.logoPreviewUrl = e.target.result;
      this.cdr.detectChanges();
    };
    reader.readAsDataURL(file);
  }

  quitarLogo(): void {
    this.logoFile = null;
    this.logoPreviewUrl = null;
    this.logoSourceText = '';
    this.errorLogo = '';
    const input = document.getElementById('brandingLogo') as HTMLInputElement;
    if (input) input.value = '';
    this.cdr.detectChanges();
  }

  onPatronSelected(event: any): void {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      event.target.value = '';
      this.errorPatron = 'El archivo de patrón supera el tamaño máximo permitido de 3 MB.';
      return;
    }

    if (!this.isValidBrandingImageFile(file)) {
      event.target.value = '';
      this.errorPatron = 'Seleccione un formato de imagen válido para el patrón de fondo (PNG, JPG, SVG o WEBP).';
      return;
    }

    this.errorPatron = '';
    this.patronFile = file;
    this.patronSourceText = `Archivo: ${file.name}`;
    this.currentError = null;

    const reader = new FileReader();
    reader.onload = (e: any) => {
      this.patronPreviewUrl = e.target.result;
      this.cdr.detectChanges();
    };
    reader.readAsDataURL(file);
  }

  quitarPatron(): void {
    this.patronFile = null;
    this.patronPreviewUrl = null;
    this.patronSourceText = '';
    this.errorPatron = '';
    const input = document.getElementById('brandingPatron') as HTMLInputElement;
    if (input) input.value = '';
    this.cdr.detectChanges();
  }

  onLogoImpresionSelected(event: any): void {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 300 * 1024) {
      event.target.value = '';
      this.errorLogoImpresion = 'El archivo de logo de impresión supera el tamaño máximo permitido de 300 KB.';
      return;
    }

    if (!this.isValidBrandingImageFile(file)) {
      event.target.value = '';
      this.errorLogoImpresion = 'Seleccione un formato de imagen válido para el logo de impresión (PNG, JPG, SVG o WEBP).';
      return;
    }

    this.errorLogoImpresion = '';
    this.logoImpresionFile = file;
    this.logoImpresionSourceText = `Archivo: ${file.name}`;
    this.currentError = null;

    const reader = new FileReader();
    reader.onload = (e: any) => {
      this.logoImpresionPreviewUrl = e.target.result;
      this.cdr.detectChanges();
    };
    reader.readAsDataURL(file);
  }

  quitarLogoImpresion(): void {
    this.logoImpresionFile = null;
    this.logoImpresionPreviewUrl = null;
    this.logoImpresionSourceText = '';
    this.errorLogoImpresion = '';
    const input = document.getElementById('brandingLogoImpresion') as HTMLInputElement;
    if (input) input.value = '';
    this.cdr.detectChanges();
  }

  onPatronImpresionSelected(event: any): void {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      event.target.value = '';
      this.errorPatronImpresion = 'El archivo de patrón de impresión supera el tamaño máximo permitido de 3 MB.';
      return;
    }

    if (!this.isValidBrandingImageFile(file)) {
      event.target.value = '';
      this.errorPatronImpresion = 'Seleccione un formato de imagen válido para el patrón de fondo de impresión (PNG, JPG, SVG o WEBP).';
      return;
    }

    this.errorPatronImpresion = '';
    this.patronImpresionFile = file;
    this.patronImpresionSourceText = `Archivo: ${file.name}`;
    this.currentError = null;

    const reader = new FileReader();
    reader.onload = (e: any) => {
      this.patronImpresionPreviewUrl = e.target.result;
      this.cdr.detectChanges();
    };
    reader.readAsDataURL(file);
  }

  private isValidBrandingImageFile(file: File): boolean {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];
    if (allowedTypes.includes(file.type)) {
      return true;
    }
    const name = (file.name || '').toLowerCase();
    return name.endsWith('.png') || name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.svg') || name.endsWith('.webp');
  }

  quitarPatronImpresion(): void {
    this.patronImpresionFile = null;
    this.patronImpresionPreviewUrl = null;
    this.patronImpresionSourceText = '';
    this.errorPatronImpresion = '';
    const input = document.getElementById('brandingPatronImpresion') as HTMLInputElement;
    if (input) input.value = '';
    this.cdr.detectChanges();
  }

  private dataURLtoFile(dataurl: string, filename: string): File {
    const arr = dataurl.split(',');
    const mimeMatch = arr[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, { type: mime });
  }

  guardarNuevaVersion(): void {
    this.currentError = null;
    this.mensajeExito = '';
    this.errorLogo = '';
    this.errorPatron = '';
    this.errorColorFondo = '';
    this.errorColorLetra = '';

    let hasErrors = false;

    if (!this.logoFile && !this.logoPreviewUrl) {
      this.errorLogo = 'El logo institucional es obligatorio.';
      hasErrors = true;
    }

    if (!this.patronFile && !this.patronPreviewUrl) {
      this.errorPatron = 'La imagen de patrón de fondo es obligatoria.';
      hasErrors = true;
    }

    if (!this.colorFondo) {
      this.errorColorFondo = 'El color de fondo es obligatorio.';
      hasErrors = true;
    }

    if (!this.colorLetra) {
      this.errorColorLetra = 'El color de letra es obligatorio.';
      hasErrors = true;
    }

    if (hasErrors) {
      setTimeout(() => {
        const firstInvalid = document.querySelector('.is-invalid, nx-field-error') as HTMLElement;
        if (firstInvalid) {
          firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 60);
      return;
    }

    if (!this.hasFormChanges) {
      this.currentError = {
        code: 'MS-3803',
        title: 'Sin cambios detectados',
        message: 'No se han modificado los parámetros con respecto a la versión seleccionada.',
        httpStatus: 400,
        timestamp: new Date()
      };
      return;
    }

    this.saving = true;

    const nextVersion = this.historyVersions.length
      ? Math.max(...this.historyVersions.map((v) => v.version)) + 1
      : 1;


    const formData = new FormData();
    formData.append('idCliente', this.clientId.toString());
    formData.append('version_actual', nextVersion.toString());
    formData.append('color_fondo', this.colorFondo);
    formData.append('color_letra', this.colorLetra);
    formData.append('color_letra_impresion', this.colorLetraImpresion || '#0f172a');
    formData.append('usuario_creacion_id', '141');
    formData.append('tipo_id', this.tipoId.toString());

    if (this.logoFile) {
      formData.append('logo', this.logoFile);
    } else if (this.logoPreviewUrl && this.logoPreviewUrl.startsWith('data:')) {
      try {
        const fileFromPreview = this.dataURLtoFile(this.logoPreviewUrl, `logo_v${nextVersion}.png`);
        formData.append('logo', fileFromPreview);
      } catch (err) {
        console.warn('No se pudo convertir logoPreviewUrl a File:', err);
      }
    }

    if (this.patronFile) {
      formData.append('patron', this.patronFile);
    } else if (this.patronPreviewUrl && this.patronPreviewUrl.startsWith('data:')) {
      try {
        const fileFromPreview = this.dataURLtoFile(this.patronPreviewUrl, `patron_v${nextVersion}.png`);
        formData.append('patron', fileFromPreview);
      } catch (err) {
        console.warn('No se pudo convertir patronPreviewUrl a File:', err);
      }
    }

    if (this.logoImpresionFile) {
      formData.append('logo_impresion', this.logoImpresionFile);
    } else if (this.logoImpresionPreviewUrl) {
      if (this.logoImpresionPreviewUrl.startsWith('data:')) {
        try {
          const fileFromPreview = this.dataURLtoFile(this.logoImpresionPreviewUrl, `logo_imp_v${nextVersion}.png`);
          formData.append('logo_impresion', fileFromPreview);
        } catch (err) {
          console.warn('No se pudo convertir logoImpresionPreviewUrl a File:', err);
        }
      }
      formData.append('logo_impresion_base64', this.logoImpresionPreviewUrl);
    }

    if (this.patronImpresionFile) {
      formData.append('patron_impresion', this.patronImpresionFile);
    } else if (this.patronImpresionPreviewUrl) {
      if (this.patronImpresionPreviewUrl.startsWith('data:')) {
        try {
          const fileFromPreview = this.dataURLtoFile(this.patronImpresionPreviewUrl, `patron_imp_v${nextVersion}.png`);
          formData.append('patron_impresion', fileFromPreview);
        } catch (err) {
          console.warn('No se pudo convertir patronImpresionPreviewUrl a File:', err);
        }
      }
      formData.append('patron_impresion_base64', this.patronImpresionPreviewUrl);
    }

    this.http
      .post(`${API_BASE}/tarjetas/branding-credentials/create?client_id=${this.clientId}`, formData)
      .subscribe({
        next: (res: any) => {
          this.saving = false;
          this.logoFile = null;
          this.patronFile = null;
          this.logoImpresionFile = null;
          this.patronImpresionFile = null;
          this.mensajeExito = `Versión v${nextVersion} guardada correctamente para ${this.label}. Aún no está publicada.`;
          this.cargarHistorial(nextVersion);
          this.cdr.detectChanges();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          const contentArea = document.querySelector('.content-area');
          if (contentArea) contentArea.scrollTo({ top: 0, behavior: 'smooth' });
        },
        error: (err) => {
          console.error('Error al guardar versión de branding:', err);
          this.saving = false;
          this.currentError = this.errorHandler.parseError(
            err,
            'MS_3805_CONFIG_ERROR',
            `${API_BASE}/tarjetas/branding-credentials/create`
          );
          this.cdr.detectChanges();
        }
      });
  }

  seleccionarVersionHistorial(v: BrandingHistoryItem): void {
    this.errorLogo = '';
    this.errorPatron = '';
    this.errorColorFondo = '';
    this.errorColorLetra = '';
    this.errorLogoImpresion = '';
    this.errorPatronImpresion = '';

    this.selectedVersionNumber = v.version;
    this.selectedVersionObservacion = v.observacion || '';
    if (v.color_fondo) this.colorFondo = v.color_fondo;
    if (v.color_letra) this.colorLetra = v.color_letra;
    this.colorLetraImpresion = v.color_letra_impresion || '#0f172a';


    if (v.logo !== undefined) {
      this.logoFile = null;
      this.logoPreviewUrl = v.logo ? v.logo : null;
      this.logoSourceText = v.logo ? `Versión v${v.version}` : '';
    }

    if (v.patron !== undefined) {
      this.patronFile = null;
      this.patronPreviewUrl = v.patron ? v.patron : null;
      this.patronSourceText = v.patron ? `Versión v${v.version}` : '';
    }

    if (v.logo_impresion !== undefined) {
      this.logoImpresionFile = null;
      this.logoImpresionPreviewUrl = v.logo_impresion ? v.logo_impresion : null;
      this.logoImpresionSourceText = v.logo_impresion ? `Versión v${v.version}` : '';
    }

    if (v.patron_impresion !== undefined) {
      this.patronImpresionFile = null;
      this.patronImpresionPreviewUrl = v.patron_impresion ? v.patron_impresion : null;
      this.patronImpresionSourceText = v.patron_impresion ? `Versión v${v.version}` : '';
    }

    this.selectedVersionBase = {
      color_fondo: this.colorFondo,
      color_letra: this.colorLetra,
      color_letra_impresion: this.colorLetraImpresion,
      logo: this.logoPreviewUrl,
      patron: this.patronPreviewUrl,
      logo_impresion: this.logoImpresionPreviewUrl,
      patron_impresion: this.patronImpresionPreviewUrl
    };

    this.cdr.detectChanges();
  }

  abrirModalPublicar(item: BrandingHistoryItem, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    if (!this.canPublishVersion(item)) {
      return;
    }
    this.seleccionarVersionHistorial(item);
    this.versionToPublish = item.version;
    this.observacionPublicacion = item.observacion || '';
    this.errorObservacionPublicacion = '';
    this.isPublishModalOpen = true;
    this.cdr.detectChanges();
  }

  cerrarModalPublicar(): void {
    if (this.publishing) return;
    this.isPublishModalOpen = false;
    this.versionToPublish = null;
    this.observacionPublicacion = '';
    this.errorObservacionPublicacion = '';
    this.cdr.detectChanges();
  }

  onObservacionPublicacionChange(val: string): void {
    this.observacionPublicacion = val;
    if (val && val.length > 500) {
      this.errorObservacionPublicacion = 'La observación no debe superar los 500 caracteres.';
    } else if (this.errorObservacionPublicacion && val && val.trim().length >= 5) {
      this.errorObservacionPublicacion = '';
    }
  }

  confirmarPublicarVersion(): void {
    const targetVersion = this.versionToPublish || this.selectedVersionNumber;
    if (!targetVersion) return;

    const obs = (this.observacionPublicacion || '').trim();
    if (!obs) {
      this.errorObservacionPublicacion = 'La observación o justificación es obligatoria para publicar la versión.';
      return;
    }
    if (obs.length < 5) {
      this.errorObservacionPublicacion = 'Ingrese una justificación válida de al menos 5 caracteres.';
      return;
    }
    if (obs.length > 500) {
      this.errorObservacionPublicacion = 'La observación no debe superar los 500 caracteres.';
      return;
    }

    this.publishing = true;
    this.currentError = null;
    this.mensajeExito = '';
    this.errorObservacionPublicacion = '';

    const payload = {
      version_publicada: targetVersion,
      observacion: obs
    };

    this.http
      .put(
        `${API_BASE}/tarjetas/branding-credentials/update/change-version/${this.tipoId}?client_id=${this.clientId}`,
        payload
      )
      .subscribe({
        next: (res: any) => {
          this.publishing = false;
          this.isPublishModalOpen = false;
          this.versionToPublish = null;
          this.observacionPublicacion = '';
          this.publishedVersion = targetVersion;
          this.publishedObservacion = obs;
          this.selectedVersionObservacion = obs;
          this.mensajeExito = `Versión v${targetVersion} publicada correctamente para ${this.label}.`;
          this.cargarHistorial(targetVersion);
          this.cdr.detectChanges();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          const contentArea = document.querySelector('.content-area');
          if (contentArea) contentArea.scrollTo({ top: 0, behavior: 'smooth' });
        },
        error: (err) => {
          console.error('Error al publicar versión:', err);
          this.publishing = false;
          this.currentError = this.errorHandler.parseError(
            err,
            'MS_3805_CONFIG_ERROR',
            `${API_BASE}/tarjetas/branding-credentials/update/change-version/${this.tipoId}`
          );
          this.cdr.detectChanges();
        }
      });
  }
}
