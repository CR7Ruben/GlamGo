import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environment/environment';

export type EstadoCitaApi =
  | 'pendiente'
  | 'confirmada'
  | 'cancelada'
  | 'completada'
  | 'no_asistio'
  | 'expirada';

export interface CitaApi {
  id: number;
  cliente_id: number;
  cliente_nombre: string | null;
  cliente_telefono: string | null;
  negocio_id: number;
  servicio_id: number;
  servicio_nombre: string;
  estilista_id: number | null;
  estilista_nombre: string | null;
  inicio: string;
  fin: string;
  estado: EstadoCitaApi;
  estado_pago: string;
  metodo_pago: string | null;
  precio_snapshot: number | string;
  duracion_snapshot: number;
  nota: string | null;
  creado_en: string;
  actualizado_en: string;
}

interface RespuestaApi<T> {
  success: boolean;
  status?: number;
  message: string;
  data: T;
}

@Injectable({
  providedIn: 'root'
})
export class CitasService {

  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/appointments`;

  obtenerCitas(businessId: number) {
    return this.http.get<RespuestaApi<CitaApi[]>>(
      `${this.api}/business/my/${businessId}`
    );
  }

  confirmarCita(id: number) {
    return this.http.patch<RespuestaApi<unknown>>(
      `${this.api}/business/${id}/confirm`, {}
    );
  }

  completarCita(id: number) {
    return this.http.patch<RespuestaApi<unknown>>(
      `${this.api}/business/${id}/complete`, {}
    );
  }

  cancelarCita(id: number) {
    return this.http.patch<RespuestaApi<unknown>>(
      `${this.api}/business/${id}/cancel`, {}
    );
  }

  marcarInasistencia(id: number) {
    return this.http.patch<RespuestaApi<unknown>>(
      `${this.api}/business/${id}/no-show`, {}
    );
  }
}