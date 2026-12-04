import { Injectable, OnDestroy, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ConexionService implements OnDestroy {

  private readonly estado = signal(navigator.onLine);
  private readonly aviso = signal(false);
  private readonly avisoOffline = signal(true);

  readonly enLinea = this.estado.asReadonly();
  readonly restablecida = this.aviso.asReadonly();
  readonly mostrarOffline = this.avisoOffline.asReadonly();

  private temporizador: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    window.addEventListener('online', this.actualizarConexion);
    window.addEventListener('offline', this.actualizarConexion);
  }

  // Detectar cambios en la conexión a internet
  private readonly actualizarConexion = (): void => {
    const anterior = this.estado();
    const actual = navigator.onLine;

    if (anterior === actual) return;

    this.estado.set(actual);
    this.cerrarAviso();
    this.avisoOffline.set(!actual);

    if (actual) {
      this.aviso.set(true);
      this.temporizador = setTimeout(() => this.cerrarAviso(), 5000);
    }
  };

  // Cerrar manualmente la alerta sin conexión
  cerrarOffline(): void {
    this.avisoOffline.set(false);
  }

  // Cerrar la alerta de conexión restablecida
  cerrarAviso(): void {
    if (this.temporizador !== null) {
      clearTimeout(this.temporizador);
    }

    this.temporizador = null;
    this.aviso.set(false);
  }

  // Limpiar eventos y temporizadores
  ngOnDestroy(): void {
    window.removeEventListener('online', this.actualizarConexion);
    window.removeEventListener('offline', this.actualizarConexion);

    this.cerrarAviso();
  }
}