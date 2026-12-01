import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.scss'
})
export class AuthComponent implements OnInit {

  mode: 'login' | 'register' = 'login';

  showPassword = false;
  cargando = false;

  error = '';
  exito = '';

  nombre = '';
  email = '';
  password = '';
  remember = false;

  // Reglas de contraseña
  private readonly reglas: {
    texto: string;
    cumple: (p: string) => boolean;
  }[] = [
      {
        texto: 'De 8 a 20 caracteres',
        cumple: p => p.length >= 8 && p.length <= 20
      },
      {
        texto: 'Una mayúscula',
        cumple: p => /\p{Lu}/u.test(p)
      },
      {
        texto: 'Una minúscula',
        cumple: p => /\p{Ll}/u.test(p)
      },
      {
        texto: 'Un número',
        cumple: p => /\d/.test(p)
      },
      {
        texto: 'Un carácter especial',
        cumple: p => /[^\p{L}\d\s]/u.test(p)
      }
    ];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private auth: AuthService,
    private cdr: ChangeDetectorRef
  ) { }

  get reglasPassword(): { texto: string; ok: boolean }[] {
    return this.reglas.map(r => ({
      texto: r.texto,
      ok: r.cumple(this.password)
    }));
  }

  get reglasCumplidas(): number {
    return this.reglasPassword.filter(r => r.ok).length;
  }

  get passwordValida(): boolean {
    return this.reglas.every(r => r.cumple(this.password));
  }

  ngOnInit(): void {
    this.auth.activarApi();
    this.route.queryParams.subscribe(params => {
      this.aplicarModo(
        params['mode'] === 'register' ? 'register' : 'login'
      );
    });
  }

  setMode(mode: 'login' | 'register'): void {
    if (this.cargando) return;

    this.aplicarModo(mode);
  }

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  submit(): void {
    if (this.cargando) return;

    this.error = '';
    this.exito = '';

    // Verificar conexión
    if (!navigator.onLine) {
      this.error = 'Necesitas conexión a internet para continuar.';
      return;
    }

    // Validar nombre en registro
    if (this.mode === 'register' && !this.nombre.trim()) {
      this.error = 'Escribe tu nombre.';
      return;
    }

    // Validar campos obligatorios
    if (!this.email.trim() || !this.password.trim()) {
      this.error = 'Escribe tu correo y contraseña.';
      return;
    }

    // Validar formato de correo
    const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!correoValido.test(this.email.trim())) {
      this.error = 'Escribe un correo electrónico válido.';
      return;
    }

    // Exigir reglas únicamente en el registro
    if (this.mode === 'register' && !this.passwordValida) {
      this.error = 'La contraseña no cumple con todos los requisitos.';
      return;
    }

    if (this.mode === 'register') {
      this.registrarUsuario();
    } else {
      this.iniciarSesion();
    }
  }

  // Inicio de sesión con la API
  private iniciarSesion(): void {
    this.cargando = true;
    this.error = '';

    this.auth.login(
      this.email,
      this.password,
      this.remember
    ).pipe(
      finalize(() => {
        this.cargando = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: () => {
        this.password = '';
        this.router.navigate(['/panel-negocio']);
      },
      error: (err) => {
        this.error = this.obtenerMensajeError(err);
        this.cargando = false;
        this.cdr.markForCheck();
      }
    });
  }

  // Registro con la API
  private registrarUsuario(): void {
    this.cargando = true;
    this.error = '';
    this.exito = '';

    this.auth.register(
      this.nombre,
      this.email,
      this.password
    ).pipe(
      finalize(() => {
        this.cargando = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: (res) => {
        if (!res.success) {
          this.error = res.message || 'No se pudo crear la cuenta.';
          return;
        }

        const correoRegistrado = this.email;

        this.aplicarModo('login');
        this.email = correoRegistrado;
        this.password = '';
        this.nombre = '';
        this.exito = 'Tu cuenta ha sido creada correctamente. Ahora puedes iniciar sesión.';

        this.cdr.markForCheck();
      },
      error: (err) => {
        this.exito = '';
        this.error = this.obtenerMensajeError(err);
        this.cdr.markForCheck();
      }
    });
  }

  // Manejo de errores de la API
  private obtenerMensajeError(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      switch (err.status) {
        case 0:
          return 'No se pudo conectar con el servidor.';

        case 400:
          return 'Verifica los datos ingresados.';

        case 401:
          return 'Correo electrónico o contraseña incorrectos.';

        case 403:
          return 'No tienes permisos para acceder.';

        case 409:
          return 'Este correo electrónico ya está registrado.';

        case 429:
          return 'Demasiados intentos. Inténtalo más tarde.';

        case 500:
          return 'Ocurrió un error en el servidor.';

        default:
          return err.error?.message || 'No se pudo completar la solicitud.';
      }
    }

    if (err instanceof Error) {
      return err.message;
    }

    return 'Ocurrió un error inesperado.';
  }

  // Cambiar entre login y registro
  private aplicarModo(mode: 'login' | 'register'): void {
    this.mode = mode;
    this.showPassword = false;

    this.error = '';
    this.exito = '';
    this.password = '';

    const recordado = this.auth.emailRecordado;

    if (mode === 'login') {
      if (!this.email.trim()) {
        this.email = recordado;
      }
      this.remember = recordado !== '';
    } else {
      if (this.email === recordado) {
        this.email = '';
      }
      this.remember = false;
    }
  }
}
