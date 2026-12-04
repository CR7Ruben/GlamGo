import { CommonModule } from '@angular/common';
import { Component, Input, Output, EventEmitter, OnChanges, OnDestroy, SimpleChanges, HostListener, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ResenasService, ResenaApi } from '../../services/reseñas.service';

@Component({
  selector: 'app-feedback',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './feedback.component.html',
  styleUrl: './feedback.component.scss'
})
export class FeedbackComponent implements OnChanges, OnDestroy {

  @Input() modo: 'cliente' | 'negocio' = 'negocio';
  @Input() negocioId: number | string | null = null;
  @Input() nombreNegocio = 'Mi negocio';
  @Input() clienteActual = 'Cliente';
  @Input() servicioActual = 'Servicio recibido';
  @Input() citaId: number | null = null;
  @Input() citas: { id: number; servicio: string; }[] = [];
  @Output() actualizado = new EventEmitter<number>();

  private api = inject(ResenasService);
  private cdr = inject(ChangeDetectorRef);
  private version = 0;
  private activo = true;
  private timer: ReturnType<typeof setTimeout> | undefined;

  // Reseñas
  resenas: ResenaApi[] = [];
  enLinea = typeof navigator === 'undefined' || navigator.onLine;
  cargando = false;
  ocupado = false;
  listo = false;
  fallo = false;

  // Filtros y búsqueda
  filtro = 'Todas';
  estado = 'todos';
  visibilidad = 'todas';
  busqueda = '';

  // Paginación
  paginaActual = 1;
  readonly porPagina = 5;
  readonly estrellas = [5, 4, 3, 2, 1];

  // Mensajes de aviso
  aviso = '';
  tipo: 'exito' | 'error' | 'atencion' = 'exito';

  // Respuesta a reseña
  editandoRespuestaId: number | null = null;
  textoRespuesta = '';
  confirmacion: {
    resena: ResenaApi;
    accion: 'eliminar' | 'visibilidad';
  } | null = null;
  foto: string | null = null;

  // Formulario de publicación de reseña
  calificacionNueva = 5;
  comentarioNuevo = '';
  publicada = false;

  ngOnChanges(c: SimpleChanges) {
    if (c['negocioId'] || c['modo']) {
      this.version++;
      this.resenas = [];
      this.listo = false;
      this.fallo = false;
      this.ocupado = false;
      this.cargando = false;
      this.confirmacion = null;
      this.foto = null;
      this.reiniciarPagina();
      this.cerrarAviso();
      if (this.modo === 'negocio') {
        void this.cargar();
      }
    }
    if (c['citaId']) {
      this.publicada = false;
    }
  }

  ngOnDestroy() {
    this.activo = false;
    this.version++;
    clearTimeout(this.timer);
  }
  @HostListener('window:online')
  @HostListener('window:offline')

  conexion() {
    this.enLinea = navigator.onLine;
    if (this.enLinea && this.modo === 'negocio' && !this.ocupado) {
      void this.cargar();
    }
    this.cdr.markForCheck();
  }
  @HostListener('document:keydown.escape')

  escape() {
    this.confirmacion = null;
    this.foto = null;
  }

  cerrarAviso() {
    clearTimeout(this.timer);
    this.aviso = '';
  }

  notificar(texto: string, tipo: 'exito' | 'error' | 'atencion' = 'exito') {
    this.cerrarAviso();
    this.aviso = texto;
    this.tipo = tipo;
    this.timer = setTimeout(() => {
      this.aviso = '';
      this.cdr.markForCheck();
    }, 5000);
    this.cdr.markForCheck();
  }

  private vigente(v: number) {
    return this.activo && v === this.version;
  }

  private error(e: any) {
    return e?.error?.message || e?.message || 'No se pudo completar la operación.';
  }

  // Consulta de reseñas
  async cargar(manual = false) {
    const id = Number(this.negocioId);
    if (!Number.isSafeInteger(id) || id <= 0 || !this.enLinea || this.ocupado) {
      return;
    }
    const v = ++this.version;
    this.cargando = true;
    this.fallo = false;
    this.cdr.markForCheck();
    try {
      const r = await firstValueFrom(this.api.listar(id));
      if (!r.success) {
        throw new Error(r.message);
      }

      if (!this.vigente(v)) {
        return;
      }

      this.resenas = r.data;
      this.listo = true;
      this.ajustarPagina();
      if (manual) {
        this.notificar('Reseñas actualizadas correctamente.');
      }
    }

    catch (e) {
      if (this.vigente(v)) {
        this.fallo = true;
        this.notificar(this.error(e), 'error');
      }
    }

    finally {
      if (this.vigente(v)) {
        this.cargando = false;
        this.cdr.markForCheck();
      }
    }
  }

  // Estadísticas
  get promedio() {
    return this.resenas.length ? this.resenas.reduce((s, r) => s + Number(r.calificacion), 0) / this.resenas.length : 0;
  }

  get sinResponder() {
    return this.resenas.filter(r => !r.respuesta).length;
  }

  get respondidas() {
    return this.resenas.length - this.sinResponder;
  }

  cantidad(n: number) {
    return this.resenas.filter(r => Number(r.calificacion) === n).length;
  }

  porcentaje(n: number) {
    return this.resenas.length ? 100 * this.cantidad(n) / this.resenas.length : 0;
  }

  servicio(r: ResenaApi) {
    return this.citas.find(c => Number(c.id) === Number(r.cita_id))?.servicio || `Cita #${r.cita_id}`;
  }

  // Filtros y búsqueda
  private normalizarTexto(texto: string): string {
    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es')
      .trim();
  }

  get filtradas() {
    const q = this.normalizarTexto(this.busqueda);

    return this.resenas.filter(r =>
      (this.filtro === 'Todas' || Number(r.calificacion) === Number(this.filtro)) &&
      (this.estado === 'todos' || !!r.respuesta === (this.estado === 'respondidas')) &&
      (this.visibilidad === 'todas' || r.oculta === (this.visibilidad === 'ocultas')) &&
      this.normalizarTexto(`${r.cliente_nombre} ${this.servicio(r)} ${r.comentario ?? ''}`).includes(q)
    );
  }

  // Paginación
  get totalPaginas() {
    return Math.ceil(this.filtradas.length / this.porPagina);
  }

  get paginadas() {
    return this.filtradas.slice((this.paginaActual - 1) * this.porPagina, this.paginaActual * this.porPagina);
  }

  get paginas() {
    return Array.from({ length: this.totalPaginas }, (_, i) => i + 1);
  }

  ajustarPagina() {
    this.paginaActual = Math.min(this.paginaActual, Math.max(1, this.totalPaginas));
  }

  cambiarPagina(p: number) {
    if (p >= 1 && p <= this.totalPaginas) {
      this.paginaActual = p;
      this.cancelarRespuesta();
    }
  }

  reiniciarPagina() {
    this.paginaActual = 1;
    this.cancelarRespuesta();
  }

  get bloqueado() {
    return !this.enLinea || this.ocupado || this.cargando || !this.listo || this.fallo;
  }

  responder(r: ResenaApi) {
    if (this.bloqueado) {
      return;
    }
    this.editandoRespuestaId = r.id;
    this.textoRespuesta = r.respuesta ?? '';
  }

  cancelarRespuesta() {
    this.editandoRespuestaId = null;
    this.textoRespuesta = '';
  }

  // Gestión de reseñas
  async guardarRespuesta(r: ResenaApi) {
    const texto = this.textoRespuesta.trim();
    if (!texto || texto.length > 1000) {
      this.notificar('Escribe una respuesta de 1 a 1000 caracteres.', 'atencion');
      return;
    }
    await this.mutar(r, 'responder', texto);
  }

  async confirmar() {
    const c = this.confirmacion;
    this.confirmacion = null;
    if (c) {
      await this.mutar(c.resena, c.accion);
    }
  }
  private async mutar(r: ResenaApi, accion: 'responder' | 'eliminar' | 'visibilidad', texto = '') {
    if (this.bloqueado || Number(r.negocio_id) !== Number(this.negocioId)) {
      return;
    }
    const v = this.version;
    const id = Number(this.negocioId);
    this.ocupado = true;
    this.cdr.markForCheck();
    try {
      const resultado = await firstValueFrom(accion === 'responder' ? this.api.responder(r.id, texto) : accion === 'eliminar' ? this.api.eliminar(r.id) : this.api.ocultar(r.id, !r.oculta));
      if (!resultado.success) {
        throw new Error(resultado.message);
      }
      if (!this.vigente(v)) {
        return;
      }
      this.resenas = this.resenas.map(x => x.id === r.id ? { ...x, ...resultado.data } : x);
      this.cancelarRespuesta();
      this.ajustarPagina();
      this.notificar(resultado.message);
      this.actualizado.emit(id);
    }
    catch (e) {
      if (this.vigente(v)) {
        this.notificar(this.error(e), 'error');
      }
    }
    finally {
      if (this.vigente(v)) {
        this.ocupado = false;
        this.cdr.markForCheck();
      }
    }
  }

  // Publicación de reseña
  async publicarResena() {
    if (this.modo !== 'cliente' || !this.enLinea || this.ocupado || this.publicada) {
      return;
    }
    const id = Number(this.citaId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      this.notificar('Selecciona una cita completada.', 'atencion');
      return;
    }
    const texto = this.comentarioNuevo.trim();
    if (texto.length < 10 || texto.length > 1000) {
      this.notificar('Escribe entre 10 y 1000 caracteres.', 'atencion');
      return;
    }
    this.ocupado = true;
    const v = this.version;
    try {
      const r = await firstValueFrom(this.api.publicar(id, this.calificacionNueva, texto));
      if (!r.success) {
        throw new Error(r.message);
      }
      if (this.vigente(v)) {
        this.publicada = true;
        this.comentarioNuevo = '';
        this.notificar(r.message);
      }
    }
    catch (e) {
      if (this.vigente(v)) {
        this.notificar(this.error(e), 'error');
      }
    }
    finally {
      if (this.vigente(v)) {
        this.ocupado = false;
        this.cdr.markForCheck();
      }
    }
  }
}
