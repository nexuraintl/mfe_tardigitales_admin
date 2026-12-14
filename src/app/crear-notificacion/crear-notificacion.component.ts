import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { API_BASE, CLIENT_ID } from '../core/config/api.config';
import { ErrorHandlerService, AppError } from '../core/services/error-handler.service';
import { NxAlertComponent } from '../shared/components/alert/alert.component';
import { NxFieldErrorComponent } from '../shared/components/field-error/field-error.component';

@Component({
  selector: 'app-crear-notificacion',
  standalone: true,
  imports: [CommonModule, FormsModule, NxAlertComponent, NxFieldErrorComponent],
  templateUrl: './crear-notificacion.component.html',
  styleUrl: './crear-notificacion.component.css'
})
export class CrearNotificacionComponent {
  private http = inject(HttpClient);
  private router = inject(Router);
  private errorHandler = inject(ErrorHandlerService);
  clientId: number = CLIENT_ID;
  currentError: AppError | null = null;
  warningMsg: string = '';
  successMsg: string = '';

  // Validaciones inline por campo
  errorTitulo: string = '';
  errorMensaje: string = '';
  errorCanales: string = '';
  errorMaxDaily: string = '';
  errorHoras: string = '';
  errorFecha: string = '';

  // Form Fields
  startTime: string = '07:00';
  endTime: string = '17:00';
  maxDaily: number = 2;

  pushActive: boolean = false;
  standardActive: boolean = false;
  internalActive: boolean = false;

  notificationTitle: string = '';
  notificationMessage: string = '';
  notificationType: string = 'Informativa';
  audience: string = 'Todos';

  sendMode: 'now' | 'scheduled' = 'scheduled';
  sendDate: string = '';
  sendTime: string = '09:00';
  recurrence: string = 'No repetir';
  respectRange: boolean = true;

  loading: boolean = false;

  get minDate(): string {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  validarHoras(): boolean {
    if (this.startTime && this.endTime) {
      if (this.startTime >= this.endTime) {
        this.errorHoras = 'La hora de inicio debe ser menor que la hora de fin.';
        return false;
      }
    }
    this.errorHoras = '';
    return true;
  }

  validarFecha(): boolean {
    if (this.sendMode === 'scheduled') {
      if (!this.sendDate) {
        this.errorFecha = 'Ingrese la fecha de envío.';
        return false;
      }
      if (this.sendDate < this.minDate) {
        this.errorFecha = 'La fecha de envío no puede ser anterior a la fecha actual.';
        return false;
      }
    }
    this.errorFecha = '';
    return true;
  }

  constructor() {
    // Establecer fecha por defecto a mañana
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    this.sendDate = tomorrow.toISOString().substring(0, 10);
  }

  // Activa / desactiva tarjetas de canales
  toggleChannel(channel: 'push' | 'standard' | 'internal'): void {
    if (channel === 'push') this.pushActive = !this.pushActive;
    if (channel === 'standard') this.standardActive = !this.standardActive;
    if (channel === 'internal') this.internalActive = !this.internalActive;
    if (this.pushActive || this.standardActive || this.internalActive) {
      this.errorCanales = '';
    }
  }

  onTituloChange(val: string): void {
    this.notificationTitle = val;
    if (val && val.length > 255) {
      this.errorTitulo = 'El título de la alerta no debe superar los 255 caracteres.';
    } else if (this.errorTitulo && val && val.trim()) {
      this.errorTitulo = '';
    }
  }

  onMensajeChange(val: string): void {
    this.notificationMessage = val;
    if (val && val.length > 1000) {
      this.errorMensaje = 'El mensaje de la alerta no debe superar los 1000 caracteres.';
    } else if (this.errorMensaje && val && val.trim()) {
      this.errorMensaje = '';
    }
  }

  onMaxDailyChange(val: any): void {
    this.maxDaily = val;
    const num = Number(val);
    if (!isNaN(num) && num >= 1 && num <= 99) {
      this.errorMaxDaily = '';
    }
  }

  // Helper para dar formato de fecha 24h compatible con el MS (AAAA-MM-DD HH:mm)
  formatDateTime(dateStr: string, timeStr: string): string {
    const today = new Date();
    let year = today.getFullYear();
    let month = String(today.getMonth() + 1).padStart(2, '0');
    let day = String(today.getDate()).padStart(2, '0');

    if (dateStr) {
      const parts = dateStr.split('-');
      year = parseInt(parts[0], 10);
      month = parts[1];
      day = parts[2];
    }

    let hour = 9;
    let min = 0;
    if (timeStr) {
      const parts = timeStr.split(':');
      hour = parseInt(parts[0], 10);
      min = parseInt(parts[1], 10);
    }

    return `${year}-${month}-${day} ${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  // Helper para mostrar fecha legible (DD/MM/AAAA HH:mm) a partir de YYYY-MM-DD HH:mm(:ss)
  private formatReadableDateTime(isoDateTime?: string): string {
    if (!isoDateTime) return '';
    const match = isoDateTime.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!match) return isoDateTime;
    const [, year, month, day, hour, min] = match;
    return `${day}/${month}/${year} ${hour}:${min}`;
  }

  guardarConfiguracion(): void {
    this.currentError = null;
    this.warningMsg = '';
    this.errorTitulo = '';
    this.errorMensaje = '';
    this.errorCanales = '';
    this.errorMaxDaily = '';

    let hasErrors = false;

    if (!this.validarHoras()) {
      hasErrors = true;
    }

    if (!this.validarFecha()) {
      hasErrors = true;
    }

    const maxDailyNum = Number(this.maxDaily);
    if (!this.maxDaily || isNaN(maxDailyNum) || maxDailyNum < 1 || maxDailyNum > 99) {
      this.errorMaxDaily = 'El número máximo diario debe estar entre 1 y 99.';
      hasErrors = true;
    }

    const canales = [];
    if (this.pushActive) canales.push('Push');
    if (this.standardActive) canales.push('Alerta estándar');
    if (this.internalActive) canales.push('Notificación interna');

    if (canales.length === 0) {
      this.errorCanales = 'Debe seleccionar al menos un canal de envío.';
      hasErrors = true;
    }

    if (!this.notificationTitle || !this.notificationTitle.trim()) {
      this.errorTitulo = 'El título de la alerta es obligatorio.';
      hasErrors = true;
    } else if (this.notificationTitle.length > 255) {
      this.errorTitulo = 'El título de la alerta no debe superar los 255 caracteres.';
      hasErrors = true;
    }

    if (!this.notificationMessage || !this.notificationMessage.trim()) {
      this.errorMensaje = 'El mensaje de la alerta es obligatorio.';
      hasErrors = true;
    } else if (this.notificationMessage.length > 1000) {
      this.errorMensaje = 'El mensaje de la alerta no debe superar los 1000 caracteres.';
      hasErrors = true;
    }

    if (hasErrors) {
      setTimeout(() => {
        const firstInvalid = document.querySelector('.is-invalid, .nx-field-error') as HTMLElement;
        if (firstInvalid) {
          firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (typeof firstInvalid.focus === 'function') {
            firstInvalid.focus();
          }
        }
      }, 60);
      return;
    }

    this.loading = true;

    // Generar la fecha de envío formateada
    let fechaEnvio = '';
    let estadoEnvio = 'Programada';

    if (this.sendMode === 'now') {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      fechaEnvio = this.formatDateTime('', timeStr);
      estadoEnvio = 'Entregada';
    } else {
      fechaEnvio = this.formatDateTime(this.sendDate, this.sendTime);
      estadoEnvio = 'Programada';
    }

    // Crear peticiones para cada canal seleccionado (destinatarios lo calcula el MS con tarjetas activas reales)
    const requests = canales.map(canal => {
      const payload = {
        client_id: this.clientId,
        titulo: this.notificationTitle,
        canal: canal,
        audiencia: this.audience,
        fecha: fechaEnvio,
        estado: estadoEnvio,
        creadoPor: 'Administrador',
        mensaje: this.notificationMessage,
        tipo: this.notificationType,
        hora_inicio: this.startTime,
        hora_fin: this.endTime,
        max_diario: this.maxDaily,
        recurrencia: this.sendMode === 'now' ? 'No repetir' : this.recurrence,
        respetar_rango: this.sendMode === 'now' ? false : this.respectRange
      };

      return this.http.post(`${API_BASE}/notificaciones/create?client_id=${this.clientId}`, payload);
    });

    forkJoin(requests).subscribe({
      next: (responses: any[]) => {
        this.loading = false;
        const anyFailed = responses.some(r => r?.data?.estado === 'Fallida');
        const adjustedResp = responses.find(r => r?.message && r.message !== 'Notificación registrada exitosamente.');
        const alertType: 'success' | 'warning' = (anyFailed || !!adjustedResp) ? 'warning' : 'success';

        let finalMsg: string;
        if (anyFailed) {
          finalMsg = 'La notificación se registró, pero el envío Push presentó un fallo. Revise el historial.';
        } else if (adjustedResp) {
          const adjustedDate = this.formatReadableDateTime(adjustedResp?.data?.proxima_ejecucion);
          finalMsg = adjustedDate
            ? `Notificación programada para el ${adjustedDate}. ${adjustedResp.message}`
            : `Notificación programada. ${adjustedResp.message}`;
        } else {
          finalMsg = this.sendMode === 'now'
            ? 'Notificación enviada exitosamente.'
            : 'Notificación programada exitosamente.';
        }

        if (alertType === 'warning') {
          this.warningMsg = `${finalMsg} Redirigiendo al historial...`;
        } else {
          this.successMsg = `${finalMsg} Redirigiendo al historial...`;
        }

        setTimeout(() => {
          this.router.navigate(['/historial'], { state: { successMsg: finalMsg, alertType } });
        }, 1200);
      },
      error: (err) => {
        console.error('Error al guardar notificaciones:', err);
        this.currentError = this.errorHandler.parseError(err, 'MS_3821_NOTIFICACIONES_CREATE', `${API_BASE}/notificaciones/create`);
        this.loading = false;
      }
    });
  }

  cancelar(): void {
    this.router.navigate(['/historial']);
  }
}
