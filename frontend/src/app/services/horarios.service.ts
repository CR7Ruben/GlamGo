
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environment/environment';

export interface HorarioInput {
  dia_semana: number;
  abre: string | null;
  cierra: string | null;
  cerrado: boolean;
}

export interface HorarioNegocio extends HorarioInput {
  id: number;
  negocio_id: number;
}

interface ApiResponse<T> {
  success: boolean;
  status: number;
  message: string;
  data: T;
}

@Injectable({
  providedIn: 'root'
})
export class HorariosService {
  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/business-schedules`;

  obtenerHorarios(negocioId: number) {
    return this.http.get<ApiResponse<HorarioNegocio[]>>(
      `${this.api}/business/${negocioId}`
    );
  }

  guardarHorario(negocioId: number, horario: HorarioInput) {
    return this.http.put<ApiResponse<HorarioNegocio>>(
      `${this.api}/business/${negocioId}`,
      horario
    );
  }
}
