
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environment/environment';
export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: string;
  telefono: string | null;
  foto_url: string | null;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  data: {
    token: string;
    usuario: Usuario;
  };
}

export interface RegisterResponse {
  success: boolean;
  message: string;
  data?: unknown;
}

@Injectable({ providedIn: 'root' })
export class AuthService {

  private readonly http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/auth`;

  private readonly KEY = 'glamgo_usuario';
  private readonly KEY_TOKEN = 'glamgo_token';
  private readonly KEY_EMAIL = 'glamgo_email_recordado';

  // Obtener el usuario autenticado
  get usuario(): Usuario | null {
    try {
      const raw = localStorage.getItem(this.KEY);

      if (!raw || !this.token) {
        return null;
      }

      const usuario = JSON.parse(raw) as Usuario;

      return usuario.rol === 'negocio' ? usuario : null;

    } catch {
      return null;
    }
  }

  // Obtener el token JWT
  get token(): string | null {
    try {
      return localStorage.getItem(this.KEY_TOKEN);
    } catch {
      return null;
    }
  }

  // Verificar si existe una sesión local
  get estaLogueado(): boolean {
    return this.usuario !== null && this.token !== null;
  }

  // Obtener el correo recordado
  get emailRecordado(): string {
    try {
      return localStorage.getItem(this.KEY_EMAIL) ?? '';
    } catch {
      return '';
    }
  }

  activarApi(): void {
    this.http.get(`${environment.apiUrl}/health`).subscribe({
      next: () => { },
      error: () => { }
    });
  }

  // Inicio de sesión real
  login(
    email: string,
    password: string,
    recordarCorreo = false
  ): Observable<AuthResponse> {

    return this.http.post<AuthResponse>(
      `${this.API_URL}/login`,
      {
        email: email.trim(),
        password
      }
    ).pipe(
      tap(res => {

        if (!res.success || !res.data?.token || !res.data?.usuario) {
          throw new Error('No se pudo iniciar sesión.');
        }

        if (res.data.usuario.rol !== 'negocio') {
          throw new Error(
            'Esta plataforma es exclusiva para cuentas de negocio.'
          );
        }

        this.guardarSesion(
          res.data.usuario,
          res.data.token,
          recordarCorreo
        );
      })
    );
  }

  // Registro de una cuenta de negocio
  register(
    nombre: string,
    email: string,
    password: string
  ): Observable<RegisterResponse> {

    return this.http.post<RegisterResponse>(
      `${this.API_URL}/register`,
      {
        nombre: nombre.trim(),
        email: email.trim(),
        password,
        rol: 'negocio'
      }
    );
  }

  // Guardar sesión y token
  private guardarSesion(
    usuario: Usuario,
    token: string,
    recordarCorreo: boolean
  ): void {

    localStorage.setItem(this.KEY, JSON.stringify(usuario));
    localStorage.setItem(this.KEY_TOKEN, token);

    if (recordarCorreo) {
      localStorage.setItem(this.KEY_EMAIL, usuario.email);
    } else {
      localStorage.removeItem(this.KEY_EMAIL);
    }
  }

  // Cerrar sesión
  logout(): void {
    localStorage.removeItem(this.KEY);
    localStorage.removeItem(this.KEY_TOKEN);

    // El correo recordado se conserva.
    // Los servicios de IndexedDB también se conservan.
  }
}
