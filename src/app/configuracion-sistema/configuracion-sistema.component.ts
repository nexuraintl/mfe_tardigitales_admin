import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { API_BASE, getClientId } from '../core/config/api.config';
import { PermissionsService } from '../core/services/permissions.service';
import { NxAlertComponent } from '../shared/components/alert/alert.component';
import { NxFieldErrorComponent } from '../shared/components/field-error/field-error.component';

export interface SystemConfigItem {
  variable: string;
  valor: string;
  activo: boolean;
  is_encrypted: boolean;
}

interface SystemConfigListResponse {
  status: string;
  data?: {
    items?: SystemConfigItem[];
    dev_emails_var?: string;
  };
}

interface SystemConfigSaveResponse {
  status: string;
  message?: string;
  data?: SystemConfigItem;
}

@Component({
  selector: 'app-configuracion-sistema',
  standalone: true,
  imports: [CommonModule, FormsModule, NxAlertComponent, NxFieldErrorComponent],
  templateUrl: './configuracion-sistema.component.html',
  styleUrls: ['./configuracion-sistema.component.css'],
})
export class ConfiguracionSistemaComponent implements OnInit {
  private http = inject(HttpClient);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  public permissionsService = inject(PermissionsService);

  private readonly emailRegex = /^[^@\s;]+@[^@\s;]+\.[^@\s;]+$/;
  private readonly varNameRegex = /^[A-Za-z0-9_.-]{2,100}$/;

  loading = false;
  savingVar = false;
  savingDevEmails = false;

  searchTerm = '';
  devEmailsVarName = 'CORREOS_DESARROLLO';

  allItems: SystemConfigItem[] = [];
  devEmailsValue = '';
  devEmailsOriginal = '';
  devEmailsExpanded = false;
  devEmailsError = '';
  confirmSelfRemoval = false;

  alertType: 'success' | 'danger' | 'warning' | 'info' = 'info';
  alertMessage = '';

  // Estado del modal de creación / edición
  modalOpen = false;
  isEditMode = false;
  formVariable = '';
  formValor = '';
  formActivo = true;
  formEncrypt = false;
  formWasEncrypted = false;
  formErrors: { variable?: string; valor?: string } = {};

  ngOnInit(): void {
    this.loadConfig();
  }

  get currentUserEmail(): string {
    return (this.permissionsService.user()?.email || '').trim().toLowerCase();
  }

  get regularItems(): SystemConfigItem[] {
    const term = this.searchTerm.trim().toLowerCase();
    return this.allItems
      .filter((item) => item.variable !== this.devEmailsVarName)
      .filter((item) => {
        if (!term) return true;
        return (
          item.variable.toLowerCase().includes(term) ||
          (!item.is_encrypted && item.valor.toLowerCase().includes(term))
        );
      });
  }

  get parsedDevEmails(): string[] {
    return this.devEmailsValue
      .split(';')
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.length > 0);
  }

  get isRemovingSelf(): boolean {
    const me = this.currentUserEmail;
    if (!me) return false;
    const list = this.parsedDevEmails;
    return list.length > 0 && !list.includes(me);
  }

  get devEmailsDirty(): boolean {
    return this.devEmailsValue.trim() !== this.devEmailsOriginal.trim();
  }

  private buildConfigUrl(): string {
    const cid = getClientId();
    return `${API_BASE}/colas/configuracion?scope=system_config&client_id=${encodeURIComponent(String(cid))}`;
  }

  loadConfig(): void {
    this.loading = true;
    this.clearAlert();
    this.http.get<SystemConfigListResponse>(this.buildConfigUrl()).subscribe({
      next: (res) => {
        const items = Array.isArray(res?.data?.items) ? res.data!.items! : [];
        if (res?.data?.dev_emails_var) {
          this.devEmailsVarName = res.data.dev_emails_var;
        }
        this.allItems = items;
        const devItem = items.find((i) => i.variable === this.devEmailsVarName);
        this.devEmailsValue = devItem?.valor || '';
        this.devEmailsOriginal = this.devEmailsValue;
        this.devEmailsError = '';
        this.confirmSelfRemoval = false;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err: HttpErrorResponse) => {
        this.loading = false;
        this.showAlert('danger', this.extractErrorMessage(err, 'No fue posible cargar las variables de configuración.'));
        this.cdr.markForCheck();
      },
    });
  }

  toggleDevEmailsPanel(): void {
    this.devEmailsExpanded = !this.devEmailsExpanded;
    if (!this.devEmailsExpanded) {
      this.devEmailsError = '';
      this.confirmSelfRemoval = false;
    }
  }

  onDevEmailsInputChange(): void {
    this.devEmailsError = '';
    if (!this.isRemovingSelf) {
      this.confirmSelfRemoval = false;
    }
  }

  saveDevEmails(): void {
    this.devEmailsError = '';
    const emails = this.parsedDevEmails;

    if (emails.length === 0) {
      this.devEmailsError = 'Debe registrar al menos un correo autorizado separado por punto y coma (;).';
      return;
    }

    const invalid = emails.filter((e) => !this.emailRegex.test(e));
    if (invalid.length > 0) {
      this.devEmailsError = `Formato de correo inválido: ${invalid.join(', ')}.`;
      return;
    }

    if (this.isRemovingSelf && !this.confirmSelfRemoval) {
      this.devEmailsError = 'Debe confirmar que desea retirar su propio correo de la lista.';
      return;
    }

    const normalized = Array.from(new Set(emails)).join(';');
    this.savingDevEmails = true;
    this.clearAlert();

    this.http
      .put<SystemConfigSaveResponse>(this.buildConfigUrl(), {
        variable: this.devEmailsVarName,
        valor: normalized,
        activo: true,
        encrypt: false,
      })
      .subscribe({
        next: () => {
          this.savingDevEmails = false;
          this.devEmailsValue = normalized;
          this.devEmailsOriginal = normalized;
          this.confirmSelfRemoval = false;
          this.showAlert('success', 'Lista de correos autorizados actualizada correctamente.');

          this.permissionsService.refreshDevAccess().subscribe((stillDev) => {
            if (!stillDev) {
              const fallback = this.permissionsService.getFirstAllowedRoute() || '/sin-permisos';
              this.router.navigateByUrl(fallback);
            } else {
              this.loadConfig();
            }
          });
          this.cdr.markForCheck();
        },
        error: (err: HttpErrorResponse) => {
          this.savingDevEmails = false;
          this.showAlert('danger', this.extractErrorMessage(err, 'No fue posible actualizar los correos autorizados.'));
          this.cdr.markForCheck();
        },
      });
  }

  openCreateModal(): void {
    this.isEditMode = false;
    this.formVariable = '';
    this.formValor = '';
    this.formActivo = true;
    this.formEncrypt = false;
    this.formWasEncrypted = false;
    this.formErrors = {};
    this.modalOpen = true;
  }

  openEditModal(item: SystemConfigItem): void {
    this.isEditMode = true;
    this.formVariable = item.variable;
    this.formValor = item.is_encrypted ? '' : item.valor;
    this.formActivo = item.activo;
    this.formEncrypt = item.is_encrypted;
    this.formWasEncrypted = item.is_encrypted;
    this.formErrors = {};
    this.modalOpen = true;
  }

  closeModal(): void {
    if (this.savingVar) return;
    this.modalOpen = false;
    this.formErrors = {};
  }

  saveVariable(): void {
    this.formErrors = {};
    const varName = this.formVariable.trim();
    const val = this.formValor.trim();

    if (!this.isEditMode) {
      if (!varName) {
        this.formErrors.variable = 'El nombre de la variable es obligatorio.';
      } else if (!this.varNameRegex.test(varName)) {
        this.formErrors.variable = 'Use entre 2 y 100 caracteres (letras, números, guion bajo, guion o punto).';
      } else if (varName.toUpperCase() === this.devEmailsVarName) {
        this.formErrors.variable = 'Administre esta variable desde la sección de correos autorizados.';
      }
    }

    if (this.formEncrypt && !this.formWasEncrypted && !val) {
      this.formErrors.valor = 'Debe ingresar un valor para cifrar la variable.';
    }

    if (this.formErrors.variable || this.formErrors.valor) {
      return;
    }

    this.savingVar = true;
    this.clearAlert();

    const payload = {
      variable: varName,
      valor: val,
      activo: this.formActivo,
      encrypt: this.formEncrypt,
      keep_existing_secret: this.formWasEncrypted && val.length === 0,
    };

    this.http.put<SystemConfigSaveResponse>(this.buildConfigUrl(), payload).subscribe({
      next: (res) => {
        this.savingVar = false;
        this.modalOpen = false;
        this.showAlert('success', res?.message || `Variable '${varName}' guardada correctamente.`);
        this.loadConfig();
        this.cdr.markForCheck();
      },
      error: (err: HttpErrorResponse) => {
        this.savingVar = false;
        this.showAlert('danger', this.extractErrorMessage(err, 'No fue posible guardar la variable.'));
        this.cdr.markForCheck();
      },
    });
  }

  clearAlert(): void {
    this.alertMessage = '';
  }

  private showAlert(type: 'success' | 'danger' | 'warning' | 'info', message: string): void {
    this.alertType = type;
    this.alertMessage = message;
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    return (
      err?.error?.detail ||
      err?.error?.error?.mensaje ||
      err?.error?.message ||
      fallback
    );
  }
}
