import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environment/environment';

export interface ApiResponse<T> {
  success: boolean;
  status: number;
  message: string;
  data: T;
}

export interface CategoriaNegocio {
  id: number;
  nombre: string;
  icono: string | null;
}

export interface Negocio {
  id: number;
  usuario_id: number;
  nombre: string;
  eslogan: string | null;
  descripcion: string | null;
  telefono: string | null;
  direccion: string | null;
  ciudad: string | null;
  logo_url: string | null;
  portada_url: string | null;
  activo: boolean;
  creado_en?: string;
  actualizado_en?: string;
}

export interface NegocioPublico {
  id: number;
  nombre: string;
  eslogan: string | null;
  descripcion: string | null;
  telefono: string | null;
  direccion: string | null;
  ciudad: string | null;
  logo_url: string | null;
  portada_url: string | null;
  categorias: CategoriaNegocio[];
}

export interface DatosNegocio {
  nombre: string;
  eslogan?: string;
  descripcion?: string;
  telefono?: string;
  direccion?: string;
  ciudad?: string;
}

export interface DashboardNegocio {
  negocio_id: number;
  negocio_nombre: string;
  citas_totales: number;
  citas_pendientes: number;
  citas_confirmadas: number;
  citas_completadas: number;
  citas_canceladas: number;
  citas_no_asistidas: number;
  citas_expiradas: number;
  ingresos_generados: number | string;
  ingresos_mes: number | string;
  ticket_promedio: number | string;
  tasa_confirmacion: number;
  ingresos_mensuales: {
    mes: string;
    ingresos: number | string;
  }[];
  servicios_activos: number;
  total_resenas: number;
  calificacion_promedio: number;
  resenas_sin_responder: number;
}

export interface ImagenNegocioResponse {
  id: number;
  nombre: string;
  logo_url: string | null;
  portada_url: string | null;
}

@Injectable({ providedIn: 'root' })
export class NegocioService {

  private readonly http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/businesses`;

  // Obtener las sucursales del propietario autenticado
  obtenerMisNegocios(): Observable<ApiResponse<Negocio[]>> {
    return this.http.get<ApiResponse<Negocio[]>>(
      `${this.API_URL}/my`
    );
  }

  // Registrar una nueva sucursal
  crearNegocio(datos: DatosNegocio): Observable<ApiResponse<Negocio>> {
    return this.http.post<ApiResponse<Negocio>>(
      this.API_URL,
      datos
    );
  }

  // Actualizar los datos de una sucursal
  actualizarNegocio(
    id: number,
    datos: DatosNegocio
  ): Observable<ApiResponse<Negocio>> {
    return this.http.put<ApiResponse<Negocio>>(
      `${this.API_URL}/my/${id}`,
      datos
    );
  }

  // Consultar información pública y categorías
  obtenerNegocioPorId(
    id: number
  ): Observable<ApiResponse<NegocioPublico>> {
    return this.http.get<ApiResponse<NegocioPublico>>(
      `${this.API_URL}/${id}`
    );
  }

  // Actualizar las categorías del negocio
  actualizarCategorias(
    id: number,
    categorias: number[]
  ): Observable<ApiResponse<{
    negocio_id: number;
    categorias: CategoriaNegocio[];
  }>> {
    return this.http.put<ApiResponse<{
      negocio_id: number;
      categorias: CategoriaNegocio[];
    }>>(
      `${this.API_URL}/my/${id}/categories`,
      { categorias }
    );
  }

  // Obtener las estadísticas del negocio
  obtenerDashboard(
    id: number
  ): Observable<ApiResponse<DashboardNegocio>> {
    return this.http.get<ApiResponse<DashboardNegocio>>(
      `${this.API_URL}/my/${id}/dashboard`
    );
  }

  // Actualizar fotografía de perfil del negocio
  subirFotoPerfil(
    id: number,
    archivo: File
  ): Observable<ApiResponse<ImagenNegocioResponse>> {
    const formData = new FormData();
    formData.append('imagen', archivo);

    return this.http.post<ApiResponse<ImagenNegocioResponse>>(
      `${this.API_URL}/my/${id}/profile-photo`,
      formData
    );
  }

  // Actualizar fotografía de portada del negocio
  subirFotoPortada(
    id: number,
    archivo: File
  ): Observable<ApiResponse<ImagenNegocioResponse>> {
    const formData = new FormData();
    formData.append('imagen', archivo);

    return this.http.post<ApiResponse<ImagenNegocioResponse>>(
      `${this.API_URL}/my/${id}/cover-photo`,
      formData
    );
  }
}