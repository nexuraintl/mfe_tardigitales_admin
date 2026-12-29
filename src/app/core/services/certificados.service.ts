import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, from, forkJoin } from 'rxjs';
import { map, catchError, switchMap, bufferCount, concatMap, toArray } from 'rxjs/operators';
import {
  CertificadoItem,
  CertificadosPaginatedResponse,
  FiltroCertificados
} from '../models/certificados.models';
import { API_BASE, getClientId } from '../config/api.config';

@Injectable({
  providedIn: 'root'
})
export class CertificadosService {
  private http = inject(HttpClient);
  private readonly baseUrl = `${API_BASE}/certificados`;
  private readonly maxPageSize = 100;

  /**
   * Obtiene la lista paginada de certificados expedidos desde el Microservicio (BD).
   */
  getCertificados(filtros?: FiltroCertificados): Observable<CertificadosPaginatedResponse> {
    const page = Math.max(1, filtros?.page ?? 1);
    const pageSize = Math.min(this.maxPageSize, Math.max(1, filtros?.pageSize ?? 20));

    let params = new HttpParams()
      .set('client_id', String(getClientId()))
      .set('page', String(page))
      .set('page_size', String(pageSize))
      .set('_t', Date.now().toString());

    if (filtros?.search && filtros.search.trim()) {
      params = params.set('search', filtros.search.trim());
    }
    if (filtros?.holderType && filtros.holderType !== 'todos') {
      params = params.set('tipo', filtros.holderType);
    }

    return this.http.get<any>(this.baseUrl, { params }).pipe(
      map((res: any): CertificadosPaginatedResponse => {
        if (!res) return { total: 0, items: [] };
        if (Array.isArray(res)) return { total: res.length, items: res };
        if (Array.isArray(res.items)) {
          return {
            total: typeof res.total === 'number' ? res.total : res.items.length,
            items: res.items
          };
        }
        if (Array.isArray(res.data)) {
          return {
            total: typeof res.total === 'number' ? res.total : res.data.length,
            items: res.data
          };
        }
        if (res.data && Array.isArray(res.data.items)) {
          return {
            total: typeof res.data.total === 'number' ? res.data.total : res.data.items.length,
            items: res.data.items
          };
        }
        return { total: 0, items: [] };
      }),
      catchError(err => {
        console.error('[CertificadosService] Error al consultar certificados desde el servidor:', err);
        return of({ total: 0, items: [] });
      })
    );
  }

  /**
   * Obtiene todos los certificados que coinciden con los filtros actuales recorriendo
   * las páginas del backend (page_size=100) para exportación completa a CSV.
   */
  getTodosCertificados(filtros?: Pick<FiltroCertificados, 'search' | 'holderType'>): Observable<CertificadoItem[]> {
    const baseFiltros: FiltroCertificados = {
      search: filtros?.search ?? '',
      holderType: filtros?.holderType ?? 'todos',
      page: 1,
      pageSize: this.maxPageSize
    };

    return this.getCertificados(baseFiltros).pipe(
      switchMap((firstPage) => {
        const totalPages = Math.ceil(firstPage.total / this.maxPageSize);
        if (totalPages <= 1) {
          return of(firstPage.items);
        }

        const remainingPages = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
        return from(remainingPages).pipe(
          bufferCount(5),
          concatMap((batch) =>
            forkJoin(
              batch.map((page) =>
                this.getCertificados({ ...baseFiltros, page }).pipe(map((res) => res.items))
              )
            )
          ),
          toArray(),
          map((batches) => {
            const extraItems = batches.reduce<CertificadoItem[]>(
              (acc, batch) => acc.concat(...batch),
              []
            );
            return [...firstPage.items, ...extraItems];
          })
        );
      })
    );
  }

  /**
   * Obtiene el detalle real de un certificado por número de certificado desde el Microservicio.
   */
  getCertificadoPorId(nCertificado: string): Observable<CertificadoItem | undefined> {
    const params = new HttpParams().set('client_id', String(getClientId()));
    return this.http.get<any>(`${this.baseUrl}/${nCertificado}`, { params }).pipe(
      map((res: any) => {
        if (res && res.certificateNumber) return res;
        if (res && res.data && res.data.certificateNumber) return res.data;
        return undefined;
      }),
      catchError(err => {
        console.error('[CertificadosService] Error al obtener detalle desde el servidor:', err);
        return of(undefined);
      })
    );
  }

  /**
   * Descarga el flujo binario del PDF oficial del certificado generado por el backend.
   */
  descargarCertificadoPdf(nCertificado: string): Observable<Blob> {
    const params = new HttpParams().set('client_id', String(getClientId()));
    return this.http.get(`${this.baseUrl}/${nCertificado}/pdf`, {
      params,
      responseType: 'blob'
    });
  }
}
