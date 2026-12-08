import { Injectable, signal } from '@angular/core';

interface EventoInstalacion extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

@Injectable({ providedIn: 'root' })
export class InstalacionService {
  private evento: EventoInstalacion | null = null;
  private readonly modoStandalone = window.matchMedia('(display-mode: standalone)');
  readonly instalada = signal(this.modoStandalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
  readonly disponible = signal(false);
  readonly instalando = signal(false);
  readonly mensaje = signal('');

  constructor() {
    window.addEventListener('beforeinstallprompt', (event: Event) => {
      event.preventDefault();
      this.evento = event as EventoInstalacion;
      this.disponible.set(true);
    });
    window.addEventListener('appinstalled', () => {
      this.evento = null;
      this.disponible.set(false);
      this.instalada.set(true);
      this.mensaje.set('GlamGo se instaló correctamente.');
    });
    this.modoStandalone.addEventListener('change', event => {
      this.instalada.set(event.matches);
    });
  }

  async instalar(): Promise<void> {
    if (!this.evento || this.instalando() || this.instalada()) return;
    const evento = this.evento;
    this.evento = null;
    this.disponible.set(false);
    this.instalando.set(true);
    this.mensaje.set('');
    try {
      await evento.prompt();
      const resultado = await evento.userChoice;
      if (!this.instalada()) this.mensaje.set(resultado.outcome === 'accepted' ? 'Solicitud de instalación aceptada.' : 'Instalación cancelada. Puedes usar el menú del navegador.');
    } catch {
      this.mensaje.set('No se pudo abrir la instalación. Usa las instrucciones de tu navegador.');
    } finally {
      this.instalando.set(false);
    }
  }
}
