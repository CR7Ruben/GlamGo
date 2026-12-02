import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environment/environment';
import { ApiResponse } from './negocio.service';

export interface ServicioApi {
  id: number;
  negocio_id: number;
  categoria_id: number;
  nombre: string;
  descripcion: string | null;
  precio: number | string;
  duracion_min: number;
  imagen_url: string | null;
  categoria_nombre?: string | null;
  destacado?: boolean;
  activo?: boolean;
  creado_en?: string;
}

export interface DatosServicio {
  categoria_id: number;
  nombre: string;
  descripcion?: string | null;
  precio: number;
  duracion_min: number;
  imagen_url?: string;
}

export interface ServiciosNegocio {
  negocio_id: number;
  negocio_nombre: string;
  servicios: ServicioApi[];
}

export interface FotoServicioResponse {
  id: number;
  nombre: string;
  imagen_url: string;
}

export interface ServicioDesactivado {
  id: number;
  negocio_id: number;
  nombre: string;
  activo: boolean;
}

@Injectable({ providedIn: 'root' })
export class ServiciosService {

  private readonly http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/services`;

  // Consultar los servicios de una sucursal
  obtenerServicios(
    negocioId: number
  ): Observable<ApiResponse<ServiciosNegocio>> {
    return this.http.get<ApiResponse<ServiciosNegocio>>(
      `${this.API_URL}/business/${negocioId}`
    );
  }

  // Crear un servicio
  crearServicio(
    negocioId: number,
    datos: DatosServicio
  ): Observable<ApiResponse<ServicioApi>> {
    return this.http.post<ApiResponse<ServicioApi>>(
      `${this.API_URL}/business/${negocioId}`,
      datos
    );
  }

  // Actualizar un servicio
  actualizarServicio(
    servicioId: number,
    datos: DatosServicio
  ): Observable<ApiResponse<ServicioApi>> {
    return this.http.put<ApiResponse<ServicioApi>>(
      `${this.API_URL}/business/${servicioId}`,
      datos
    );
  }

  // Desactivar un servicio
  eliminarServicio(
    servicioId: number
  ): Observable<ApiResponse<ServicioDesactivado>> {
    return this.http.patch<ApiResponse<ServicioDesactivado>>(
      `${this.API_URL}/business/${servicioId}/deactivate`,
      {}
    );
  }

  // Subir fotografía a Cloudinary
  subirFotoServicio(
    servicioId: number,
    archivo: File
  ): Observable<ApiResponse<FotoServicioResponse>> {
    const formData = new FormData();
    formData.append('imagen', archivo);

    return this.http.post<ApiResponse<FotoServicioResponse>>(
      `${this.API_URL}/business/${servicioId}/photo`,
      formData
    );
  }
}