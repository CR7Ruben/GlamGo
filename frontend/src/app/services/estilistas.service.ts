import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environment/environment';
import { ApiResponse } from './negocio.service';
import { ServicioApi } from './servicios.service';
export interface Estilista { id: number; negocio_id: number; nombre: string; descripcion: string | null; foto_url: string | null; activo: boolean; total_servicios: number; }
export interface JornadaEstilista { dia_semana: number; inicio: string; fin: string; }
export interface AusenciaEstilista { id: number; fecha: string; motivo: string | null; }
@Injectable({ providedIn: 'root' })
export class EstilistasService {
    private http = inject(HttpClient);
    private base(b: number, e?: number) { return `${environment.apiUrl}/stylists/business/${b}${e === undefined ? '' : '/' + e}`; }
    listar(b: number) { return this.http.get<ApiResponse<{ estilistas: Estilista[] }>>(`${this.base(b)}/manage`); }
    crear(b: number, datos: { nombre: string; descripcion: string | null }) { return this.http.post<ApiResponse<Estilista>>(this.base(b), datos); }
    editar(b: number, e: number, datos: { nombre: string; descripcion: string | null }) { return this.http.patch<ApiResponse<Estilista>>(this.base(b, e), datos); }
    foto(b: number, e: number, archivo: File) { const f = new FormData(); f.append('imagen', archivo); return this.http.post<ApiResponse<unknown>>(`${this.base(b, e)}/photo`, f); }
    estado(b: number, e: number, activo: boolean) { return this.http.patch<ApiResponse<unknown>>(`${this.base(b, e)}/${activo ? 'reactivate' : 'deactivate'}`, {}); }
    servicios(b: number, e: number) { return this.http.get<ApiResponse<{ servicios: ServicioApi[] }>>(`${this.base(b, e)}/services`); }
    asignar(b: number, e: number, id: number) { return this.http.post<ApiResponse<unknown>>(`${this.base(b, e)}/services`, { servicio_id: id }); }
    quitar(b: number, e: number, id: number) { return this.http.delete<ApiResponse<unknown>>(`${this.base(b, e)}/services/${id}`); }
    horarios(b: number, e: number) { return this.http.get<ApiResponse<{ horarios: JornadaEstilista[] }>>(`${this.base(b, e)}/schedule`); }
    guardarHorarios(b: number, e: number, horarios: JornadaEstilista[]) { return this.http.put<ApiResponse<unknown>>(`${this.base(b, e)}/schedule`, { horarios }); }
    ausencias(b: number, e: number) { return this.http.get<ApiResponse<{ ausencias: AusenciaEstilista[] }>>(`${this.base(b, e)}/absences`); }
    crearAusencia(b: number, e: number, fecha: string, motivo: string) { return this.http.post<ApiResponse<unknown>>(`${this.base(b, e)}/absences`, { fecha, motivo }); }
    quitarAusencia(b: number, e: number, id: number) { return this.http.delete<ApiResponse<unknown>>(`${this.base(b, e)}/absences/${id}`); }
}
