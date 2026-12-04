import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environment/environment';

export interface ResenaApi {
  id: number;
  cita_id: number;
  negocio_id: number;
  cliente_nombre: string;
  oculta: boolean;
  calificacion: number;
  comentario: string | null;
  respuesta: string | null;
  respondido_en: string | null;
  creado_en: string;
  fotos: {
    id: number | string;
    imagen_url: string;
    creado_en: string;
  }[];
}

interface Resultado<T> {
  success: boolean;
  status?: number;
  message: string;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class ResenasService {
  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/reviews`;

  listar(id: number) {
    return this.http.get<Resultado<ResenaApi[]>>(`${this.api}/business/${id}/manage`);
  }

  responder(id: number, respuesta: string) {
    return this.http.patch<Resultado<Partial<ResenaApi>>>(`${this.api}/business/${id}/respond`, { respuesta });
  }

  eliminar(id: number) {
    return this.http.delete<Resultado<Partial<ResenaApi>>>(`${this.api}/business/${id}/respond`);
  }

  ocultar(id: number, oculta: boolean) {
    return this.http.patch<Resultado<Partial<ResenaApi>>>(`${this.api}/business/${id}/hide`, { oculta });
  }

  publicar(cita_id: number, calificacion: number, comentario: string) {
    return this.http.post<Resultado<unknown>>(this.api, { cita_id, calificacion, comentario });
  }
}
