import { EstilistasService, Estilista, JornadaEstilista, AusenciaEstilista } from '../../services/estilistas.service';
import { HorariosService, HorarioInput } from '../../services/horarios.service';
import { CitasService, CitaApi } from '../../services/citas.service';
import { ChangeDetectorRef, Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { NegocioService, Negocio, DatosNegocio, DashboardNegocio } from '../../services/negocio.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import { ServiciosOfflineService } from '../../services/servicios-offline.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environment/environment';
import { ServiciosService, ServicioApi } from '../../services/servicios.service';
import { ApiResponse, CategoriaNegocio } from '../../services/negocio.service';
import { AuthService } from '../../services/auth.service';
import { FeedbackComponent } from '../../components/feedback/feedback.component';
import { InstalacionService } from '../../services/instalacion.service';
Chart.register(...registerables);

type Seccion = 'dashboard' | 'citas' | 'servicios' | 'horarios' | 'equipo' | 'feedback' | 'perfil';
type Estado = 'Confirmada' | 'Pendiente' | 'Cancelada' | 'Completada' | 'No asistió' | 'Expirada';
type FiltroEstado = Estado | 'Todas';
type VistaCitas = 'activas' | 'historial';

interface Cita {
  id: number;
  cliente: string;
  servicio: string;
  fecha: string;
  hora: string;
  estado: Estado;
  inicio: string;
  fin: string;
  creado: string;
  precio: number;
  duracion: number;
  pago: string;
}

interface Servicio {
  id: number;
  nombre: string;
  precio: number;
  duracion: number;
  imagen: string | null;
  localId?: string;
  remotoId?: number;
  categoriaId?: number;
  descripcion?: string | null;
  borrado?: boolean;
  altaIncierta?: boolean;
  pendiente?: boolean;
}

@Component({
  selector: 'app-panel-negocio',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, BaseChartDirective, FeedbackComponent],
  templateUrl: './panel-negocio.component.html',
  styleUrl: './panel-negocio.component.scss'
})
export class PanelNegocioComponent implements OnInit, OnDestroy {
  private readonly temporizadoresAvisos = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly avisos = new Map<string, string>();

  // Avisos temporales que se borran solos a los 5 segundos
  private asignarAviso(clave: string, valor: string): void {
    const anterior = this.temporizadoresAvisos.get(clave);
    if (anterior !== undefined) clearTimeout(anterior);
    this.temporizadoresAvisos.delete(clave);
    if (clave === 'errorServicio' && valor) {
      if (this.toastTimer !== null) clearTimeout(this.toastTimer);
      this.toastTimer = null;
      this.mensajeServicio = '';
      this.tituloToast = '';
      this.mostrarPendiente = false;
    }
    this.avisos.set(clave, valor);
    if (valor && this.activo) {
      this.temporizadoresAvisos.set(
        clave,
        setTimeout(() => {
          this.avisos.set(clave, '');
          this.temporizadoresAvisos.delete(clave);
          this.cdr.markForCheck();
        }, 5000)
      );
    }
    this.cdr.markForCheck();
  }

  // Estado de conexión y servicios
  enLinea = navigator.onLine;
  guardandoServicio = false;
  serviciosListos = false;
  mensajeServicio = '';

  get errorServicio(): string {
    return this.avisos.get('errorServicio') ?? '';
  }

  set errorServicio(valor: string) {
    this.asignarAviso('errorServicio', valor);
  }

  tituloToast = '';
  mostrarPendiente = false;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private cuenta = '';
  private claveServicios = '';
  categoriasServicios: CategoriaNegocio[] = [];
  categoriaServicio: number | null = null;
  private registros: Servicio[] = [];

  get totalSincronizados(): number {
    return this.servicios.filter(s => s.remotoId && !s.pendiente).length;
  }

  private activo = true;

  async ngOnInit(): Promise<void> {
    this.cuenta = this.auth.usuario?.email.trim().toLowerCase() ?? '';

    // Recuperar la última sección visitada
    const seccionGuardada = sessionStorage.getItem(`glamgo_seccion_${this.cuenta}`);
    const seccionesValidas: Seccion[] = ['dashboard', 'citas', 'servicios', 'horarios', 'equipo', 'feedback', 'perfil'];
    if (seccionGuardada && seccionesValidas.includes(seccionGuardada as Seccion)) {
      this.seccion = seccionGuardada as Seccion;
    }
    await this.cargarNegocios();
  }

  ngOnDestroy(): void {
    this.activo = false;
    this.temporizadoresAvisos.forEach(timer => clearTimeout(timer));
    this.temporizadoresAvisos.clear();
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
  }

  cerrarToast(): void {
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = null;
    this.mensajeServicio = '';
    this.errorServicio = '';
    this.tituloToast = '';
    this.mostrarPendiente = false;
    this.cdr.markForCheck();
  }

  mostrarToast(titulo: string, mensaje: string, pendiente = true): void {
    if (!this.activo) return;
    this.cerrarToast();
    this.tituloToast = titulo;
    this.mensajeServicio = mensaje;
    this.mostrarPendiente = pendiente;
    this.toastTimer = setTimeout(() => this.cerrarToast(), 5000);
    this.cdr.markForCheck();
  }

  @HostListener('window:online')
  @HostListener('window:offline')
  actualizarConexion(): void {
    const estabaSinConexion = !this.enLinea;

    this.enLinea = navigator.onLine;

    if (estabaSinConexion && this.enLinea) {
      this.imagenesNoDisponibles.clear();
      if (this.negocioId === null) void this.cargarNegocios();
      else {
        void this.sincronizarServicios();
        void this.cargarCitas();
        void this.actualizarDashboardResenas(this.negocioId);
        if (this.seccion === 'equipo') void this.cargarEquipo();
        if (this.seccion === 'horarios' && !this.horariosListos) void this.cargarHorarios();
      }
    }

    this.cdr.markForCheck();
  }

  seccion: Seccion = 'dashboard';
  menuMovilAbierto = false;

  nombreNegocio = 'Mi negocio';
  tipoNegocio = 'Sin categoría';
  negocios: Negocio[] = [];
  negocioActual: Negocio | null = null;
  dashboardNegocio: DashboardNegocio | null = null;
  cargandoNegocio = true;
  guardandoPerfil = false;
  subiendoImagen = false;
  errorCargaNegocio = '';

  get negocioId(): number | null {
    return this.negocioActual?.id ?? null;
  }

  // Perfil del negocio (datos temporales en memoria)
  editandoPerfil = false;
  telefonoNegocio = '';
  direccionNegocio = '';
  descripcionNegocio = '';
  fotoNegocio: string | null = null;
  portadaNegocio: string | null = null;

  get mensajePerfil(): string {
    return this.avisos.get('mensajePerfil') ?? '';
  }

  set mensajePerfil(valor: string) {
    this.asignarAviso('mensajePerfil', valor);
  }

  get errorPerfil(): string {
    return this.avisos.get('errorPerfil') ?? '';
  }

  set errorPerfil(valor: string) {
    this.asignarAviso('errorPerfil', valor);
  }

  perfilFormulario = {
    nombre: '',
    tipo: '',
    telefono: '',
    direccion: '',
    descripcion: ''
  };

  // Filtros de citas
  vistaCitas: VistaCitas = 'activas';
  busquedaCitas = '';
  estadoFiltro: FiltroEstado = 'Todas';
  fechaCitas = '';

  // Paginación de listados (6 elementos por página)
  readonly elementosPorPagina = 6;
  paginaCitas = 1;
  paginaServicios = 1;
  paginaActividad = 1;

  get totalPaginasCitas(): number {
    return Math.ceil(this.citasGestion.length / this.elementosPorPagina);
  }

  get citasPaginadas(): Cita[] {
    const pagina = Math.min(this.paginaCitas, Math.max(1, this.totalPaginasCitas));
    return this.citasGestion.slice((pagina - 1) * this.elementosPorPagina, pagina * this.elementosPorPagina);
  }

  get totalPaginasServicios(): number {
    return Math.ceil(this.servicios.length / this.elementosPorPagina);
  }

  get serviciosPaginados(): Servicio[] {
    const pagina = Math.min(this.paginaServicios, Math.max(1, this.totalPaginasServicios));
    return this.servicios.slice((pagina - 1) * this.elementosPorPagina, pagina * this.elementosPorPagina);
  }

  get totalPaginasActividad(): number {
    return Math.ceil(this.citas.length / this.elementosPorPagina);
  }

  get actividadPaginada(): Cita[] {
    const pagina = Math.min(this.paginaActividad, Math.max(1, this.totalPaginasActividad));
    return this.citas.slice((pagina - 1) * this.elementosPorPagina, pagina * this.elementosPorPagina);
  }

  paginas(total: number): number[] {
    return Array.from({ length: total }, (_, indice) => indice + 1);
  }

  cambiarPagina(tipo: 'citas' | 'servicios' | 'actividad', pagina: number): void {
    const total =
      tipo === 'citas' ? this.totalPaginasCitas : tipo === 'servicios' ? this.totalPaginasServicios : this.totalPaginasActividad;
    if (pagina < 1 || pagina > total) return;
    if (tipo === 'citas') this.paginaCitas = pagina;
    else if (tipo === 'servicios') this.paginaServicios = pagina;
    else this.paginaActividad = pagina;
  }

  reiniciarPaginacionCitas(): void {
    this.paginaCitas = 1;
  }

  // Formulario de servicios
  editandoServicioId: number | null = null;
  imagenServicio: string | null = null;

  get errorImagen(): string {
    return this.avisos.get('errorImagen') ?? '';
  }

  set errorImagen(valor: string) {
    this.asignarAviso('errorImagen', valor);
  }

  nuevoServicio = '';
  nuevoPrecio: number | null = null;
  nuevaDuracion: number | null = 30;

  readonly menu: {
    id: Seccion;
    label: string;
    icono: string;
  }[] = [
      { id: 'dashboard', label: 'Dashboard', icono: '▦' },
      { id: 'citas', label: 'Citas', icono: '◷' },
      { id: 'servicios', label: 'Servicios', icono: '✂' },
      { id: 'equipo', label: 'Equipo', icono: '♙' },
      { id: 'horarios', label: 'Horarios', icono: '◷' },
      { id: 'feedback', label: 'Feedback', icono: '★' },
      { id: 'perfil', label: 'Mi perfil', icono: '♙' }
    ];

  citas: Cita[] = [];
  cargandoCitas = false;
  guardandoCita = false;

  get errorCitas(): string {
    return this.avisos.get('errorCitas') ?? '';
  }

  set errorCitas(valor: string) {
    this.asignarAviso('errorCitas', valor);
  }

  get mensajeCitas(): string {
    return this.avisos.get('mensajeCitas') ?? '';
  }

  set mensajeCitas(valor: string) {
    this.asignarAviso('mensajeCitas', valor);
  }

  private solicitudCitas = 0;
  private readonly estadosActivos: Estado[] = ['Pendiente', 'Confirmada'];
  private readonly estadosHistorial: Estado[] = ['Completada', 'Cancelada', 'No asistió', 'Expirada'];

  get estadosCitas(): FiltroEstado[] {
    return ['Todas', ...(this.vistaCitas === 'activas' ? this.estadosActivos : this.estadosHistorial)];
  }

  get cantidadCitasActivas(): number {
    return this.citas.filter(c => this.estadosActivos.includes(c.estado)).length;
  }

  get cantidadCitasHistorial(): number {
    return this.citas.filter(c => this.estadosHistorial.includes(c.estado)).length;
  }

  cambiarVistaCitas(vista: VistaCitas): void {
    if (this.vistaCitas === vista) return;
    this.vistaCitas = vista;
    this.limpiarFiltrosCitas();
  }

  servicios: Servicio[] = [];


  // Configuración de las gráficas
  readonly opcionesGrafica: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#907b86' }
      },
      y: {
        beginAtZero: true,
        ticks: { color: '#907b86' }
      }
    }
  };

  readonly opcionesLinea: ChartConfiguration<'line'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#907b86' }
      },
      y: {
        beginAtZero: true,
        ticks: { precision: 0, color: '#907b86' }
      }
    }
  };

  readonly opcionesDona: ChartConfiguration<'doughnut'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '70%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          padding: 16
        }
      }
    }
  };

  constructor(
    public auth: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private offline: ServiciosOfflineService,
    private negocioService: NegocioService,
    private serviciosApi: ServiciosService,
    private citasApi: CitasService,
    private horariosApi: HorariosService,
    private equipoApi: EstilistasService,
    private http: HttpClient,
    public instalacion: InstalacionService
  ) { }

  // Fotografías no disponibles: conservar la URL original para reintentar.
  private readonly imagenesNoDisponibles = new Set<string>();

  imagenDisponible(url: string | null | undefined): boolean {
    return !!url && !this.imagenesNoDisponibles.has(url);
  }

  marcarImagenNoDisponible(url: string | null | undefined): void {
    if (!url) return;
    this.imagenesNoDisponibles.add(url);
    this.cdr.markForCheck();
  }

  get inicialesNegocio(): string {
    return this.inicialesCliente(this.nombreNegocio);
  }

  inicialesCliente(nombre: string): string {
    return nombre.trim().split(/\s+/).slice(0, 2).map(parte => parte.charAt(0).toUpperCase()).join('');
  }

  get tituloSeccion(): string {
    const titulos: Record<Seccion, string> = {
      dashboard: 'Resumen del negocio',
      citas: 'Gestión de citas',
      servicios: 'Mis servicios',
      horarios: 'Horarios del negocio',
      equipo: 'Mi equipo',
      feedback: 'Opiniones y reseñas',
      perfil: 'Mi perfil'
    };

    return titulos[this.seccion];
  }

  irA(seccion: Seccion): void {
    this.seccion = seccion;
    if (seccion === 'equipo') void this.cargarEquipo();
    if (seccion === 'horarios' && !this.horariosListos) void this.cargarHorarios();
    if (seccion === 'citas' || seccion === 'dashboard') void this.cargarCitas();
    if (seccion === 'dashboard' && this.negocioId !== null) void this.actualizarDashboardResenas(this.negocioId);

    // Guardar la sección seleccionada
    sessionStorage.setItem(`glamgo_seccion_${this.cuenta}`, seccion);
    this.paginaCitas = 1;
    this.paginaServicios = 1;
    this.paginaActividad = 1;
  }

  // Equipo de profesionales
  equipo: Estilista[] = [];
  ocupadoEquipo = false;
  equipoListo = false;
  filtroEquipo = 'todos';
  buscarEquipo = '';
  seleccionEquipo: Estilista | null = null;
  formEquipo = false;
  nombreEquipo = '';
  descripcionEquipo = '';
  confirmarEquipo: Estilista | null = null;
  serviciosEquipo: ServicioApi[] = [];
  catalogoEquipo: ServicioApi[] = [];
  servicioEquipoId: number | null = null;
  jornadasEquipo: (JornadaEstilista & { nombre: string; abierto: boolean })[] = [];
  ausenciasEquipo: AusenciaEstilista[] = [];
  fechaAusencia = '';
  motivoAusencia = '';
  detalleEquipoListo = false;

  private textoEquipo(v: string): string {
    return v.replaceAll('esta estilista', 'este profesional').replaceAll('la estilista', 'el profesional').replaceAll('una estilista', 'un profesional').replaceAll('Estilista desactivada', 'Profesional desactivado').replaceAll('Estilista reactivada', 'Profesional reactivado').replaceAll('Estilista actualizada', 'Profesional actualizado').replaceAll('Estilista creada', 'Profesional registrado');
  }

  get errorEquipo() {
    return this.avisos.get('errorEquipo') ?? '';
  }

  set errorEquipo(v: string) {
    this.asignarAviso('errorEquipo', this.textoEquipo(v));
  }

  get mensajeEquipo() {
    return this.avisos.get('mensajeEquipo') ?? '';
  }

  set mensajeEquipo(v: string) {
    this.asignarAviso('mensajeEquipo', this.textoEquipo(v));
  }

  get activosEquipo() {
    return this.equipo.filter(e => e.activo).length;
  }

  get equipoFiltrado() {
    return this.equipo.filter(e => (this.filtroEquipo === 'todos' || e.activo === (this.filtroEquipo === 'activos')) && e.nombre.toLowerCase().includes(this.buscarEquipo.trim().toLowerCase()));
  }

  get disponiblesEquipo() {
    return this.catalogoEquipo.filter(s => !this.serviciosEquipo.some(a => a.id === s.id));
  }

  get hoyEquipo() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Hermosillo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  }

  private async operacionEquipo(fn: (b: number) => Promise<void>): Promise<void> {
    const b = this.negocioId;
    if (b === null || this.ocupadoEquipo || !this.activo) return;
    if (!this.enLinea) return;

    this.ocupadoEquipo = true;
    this.errorEquipo = '';
    this.mensajeEquipo = '';
    this.cdr.markForCheck();
    try {
      await fn(b);
    } catch (e: any) {
      if (this.activo) this.errorEquipo = e.error?.message || e.message || 'No se pudo completar la operación.';
    } finally {
      this.ocupadoEquipo = false;
      if (this.activo) this.cdr.markForCheck();
    }
  }

  private async leerEquipo(b: number) {
    const r = await firstValueFrom(this.equipoApi.listar(b));
    this.equipo = r.data.estilistas;
    this.equipoListo = true;
    if (this.seleccionEquipo) this.seleccionEquipo = this.equipo.find(e => e.id === this.seleccionEquipo?.id) ?? null;
  }

  async cargarEquipo() {
    await this.operacionEquipo(async b => {
      this.equipoListo = false;
      await this.leerEquipo(b);
    });
  }

  abrirFormularioEquipo(e?: Estilista) {
    this.seleccionEquipo = e ?? null;
    this.detalleEquipoListo = false;
    this.nombreEquipo = e?.nombre ?? '';
    this.descripcionEquipo = e?.descripcion ?? '';
    this.formEquipo = true;
  }

  cerrarDetalleEquipo() {
    this.formEquipo = false;
    this.seleccionEquipo = null;
    this.detalleEquipoListo = false;
  }

  async guardarEquipo() {
    const nombre = this.nombreEquipo.trim();
    if (!nombre) {
      this.errorEquipo = 'Escribe el nombre.';
      return;
    }
    const e = this.seleccionEquipo;
    await this.operacionEquipo(async b => {
      const datos = { nombre, descripcion: this.descripcionEquipo.trim() || null };
      const r = await firstValueFrom(e ? this.equipoApi.editar(b, e.id, datos) : this.equipoApi.crear(b, datos));
      this.formEquipo = false;
      this.seleccionEquipo = null;
      await this.leerEquipo(b);
      this.mensajeEquipo = r.message;
    });
  }

  async subirFotoEquipo(e: Estilista, event: Event) {
    const input = event.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024) {
      this.errorEquipo = 'Selecciona JPG, PNG o WEBP de hasta 5 MB.';
      return;
    }
    await this.operacionEquipo(async b => {
      const r = await firstValueFrom(this.equipoApi.foto(b, e.id, f));
      await this.leerEquipo(b);
      this.mensajeEquipo = r.message;
    });
  }

  async cambiarEstadoEquipo() {
    const e = this.confirmarEquipo;
    if (!e) return;
    this.confirmarEquipo = null;
    await this.operacionEquipo(async b => {
      const r = await firstValueFrom(this.equipoApi.estado(b, e.id, !e.activo));
      this.cerrarDetalleEquipo();
      await this.leerEquipo(b);
      this.mensajeEquipo = r.message;
    });
  }

  async abrirDetalleEquipo(e: Estilista) {
    await this.operacionEquipo(async b => {
      this.formEquipo = false;
      this.seleccionEquipo = e;
      this.detalleEquipoListo = false;
      this.servicioEquipoId = null;
      this.fechaAusencia = '';
      this.motivoAusencia = '';
      const [a, c, j, x] = await Promise.all([
        firstValueFrom(this.equipoApi.servicios(b, e.id)),
        firstValueFrom(this.serviciosApi.obtenerServicios(b)),
        firstValueFrom(this.equipoApi.horarios(b, e.id)),
        firstValueFrom(this.equipoApi.ausencias(b, e.id))
      ]);
      this.serviciosEquipo = a.data.servicios;
      this.catalogoEquipo = c.data.servicios;
      this.ausenciasEquipo = x.data.ausencias;
      this.jornadasEquipo = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map(
        (nombre, i) => {
          const dia_semana = (i + 1) % 7;
          const d = j.data.horarios.find(v => v.dia_semana === dia_semana);
          return {
            nombre,
            dia_semana,
            abierto: !!d,
            inicio: d?.inicio.slice(0, 5) ?? '09:00',
            fin: d?.fin.slice(0, 5) ?? '18:00'
          };
        }
      );
      this.detalleEquipoListo = true;
    });
  }

  async asignarEquipo(id: number | null, quitar = false) {
    const e = this.seleccionEquipo;
    if (!e?.activo || id === null) return;
    await this.operacionEquipo(async b => {
      const r = await firstValueFrom(quitar ? this.equipoApi.quitar(b, e.id, id) : this.equipoApi.asignar(b, e.id, id));
      this.serviciosEquipo = (await firstValueFrom(this.equipoApi.servicios(b, e.id))).data.servicios;
      this.servicioEquipoId = null;
      await this.leerEquipo(b);
      this.mensajeEquipo = r.message;
    });
  }

  async guardarJornadasEquipo() {
    const e = this.seleccionEquipo;
    if (!e?.activo) return;
    const horarios = this.jornadasEquipo.filter(d => d.abierto).map(({ dia_semana, inicio, fin }) => ({ dia_semana, inicio, fin }));
    if (horarios.some(d => !d.inicio || !d.fin || d.inicio >= d.fin)) {
      this.errorEquipo = 'Revisa las horas de entrada y salida.';
      return;
    }
    await this.operacionEquipo(async b => {
      const r = await firstValueFrom(this.equipoApi.guardarHorarios(b, e.id, horarios));
      this.mensajeEquipo = r.message;
    });
  }

  async gestionarAusenciaEquipo(id?: number) {
    const e = this.seleccionEquipo;
    if (!e?.activo) return;
    if (id === undefined && (!this.fechaAusencia || this.fechaAusencia < this.hoyEquipo)) {
      this.errorEquipo = 'Selecciona una fecha actual o futura.';
      return;
    }
    await this.operacionEquipo(async b => {
      const r = await firstValueFrom(id === undefined ? this.equipoApi.crearAusencia(b, e.id, this.fechaAusencia, this.motivoAusencia.trim()) : this.equipoApi.quitarAusencia(b, e.id, id));
      this.ausenciasEquipo = (await firstValueFrom(this.equipoApi.ausencias(b, e.id))).data.ausencias;
      this.fechaAusencia = '';
      this.motivoAusencia = '';
      this.mensajeEquipo = r.message;
    });
  }

  // Horarios semanales por sucursal
  horarios: (HorarioInput & { nombre: string; configurado: boolean })[] = [];
  horariosListos = false;
  cargandoHorarios = false;
  guardandoHorarios = false;
  private solicitudHorarios = 0;
  private horariosGuardados = new Map<number, string>();

  get mensajeHorarios(): string {
    return this.avisos.get('mensajeHorarios') ?? '';
  }

  set mensajeHorarios(v: string) {
    this.asignarAviso('mensajeHorarios', v);
  }

  get errorHorarios(): string {
    return this.avisos.get('errorHorarios') ?? '';
  }

  set errorHorarios(v: string) {
    this.asignarAviso('errorHorarios', v);
  }

  get diasAbiertos(): number {
    return this.horarios.filter(d => !d.cerrado).length;
  }

  private datosHorario(d: HorarioInput): HorarioInput {
    return {
      dia_semana: d.dia_semana,
      cerrado: d.cerrado,
      abre: d.cerrado ? null : d.abre,
      cierra: d.cerrado ? null : d.cierra
    };
  }

  private claveHorario(d: HorarioInput): string {
    return JSON.stringify(this.datosHorario(d));
  }

  get cambiosHorarios(): boolean {
    return this.horarios.some(d => this.horariosGuardados.get(d.dia_semana) !== this.claveHorario(d));
  }

  async cargarHorarios(): Promise<void> {
    const id = this.negocioId;
    if (id === null || this.guardandoHorarios || !this.activo) return;
    const solicitud = ++this.solicitudHorarios;
    this.horariosListos = false;
    this.cargandoHorarios = true;
    this.errorHorarios = '';
    this.cdr.markForCheck();
    try {
      if (!this.enLinea) return;
      const r = await firstValueFrom(this.horariosApi.obtenerHorarios(id));
      if (!r.success) throw new Error(r.message);
      if (!this.activo || id !== this.negocioId || solicitud !== this.solicitudHorarios) return;
      this.horarios = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((nombre, i) => {
        const dia_semana = (i + 1) % 7;
        const d = r.data.find(h => Number(h.dia_semana) === dia_semana);
        return {
          nombre,
          dia_semana,
          configurado: !!d,
          cerrado: d?.cerrado ?? true,
          abre: d?.abre?.slice(0, 5) ?? '09:00',
          cierra: d?.cierra?.slice(0, 5) ?? '20:00'
        };
      });
      this.horariosGuardados = new Map(this.horarios.map(d => [d.dia_semana, this.claveHorario(d)]));
      this.horariosListos = true;
    } catch (e: any) {
      if (solicitud === this.solicitudHorarios)
        this.errorHorarios = e.error?.message || e.message || 'No se pudieron consultar los horarios.';
    } finally {
      if (solicitud === this.solicitudHorarios) {
        this.cargandoHorarios = false;
        this.cdr.markForCheck();
      }
    }
  }

  copiarHorario(dia: HorarioInput): void {
    if (!this.enLinea || this.guardandoHorarios || !this.horariosListos || dia.cerrado) return;
    for (const d of this.horarios)
      if (!d.cerrado) {
        d.abre = dia.abre;
        d.cierra = dia.cierra;
      }
  }

  async guardarHorarios(): Promise<void> {
    const id = this.negocioId;
    if (id === null || !this.enLinea || !this.horariosListos || this.guardandoHorarios) return;
    const cambios = this.horarios.filter(d => this.horariosGuardados.get(d.dia_semana) !== this.claveHorario(d));
    const patron = /^([01]\d|2[0-3]):[0-5]\d$/;
    const invalido = cambios.find(d => !d.cerrado && (!d.abre || !d.cierra || !patron.test(d.abre) || !patron.test(d.cierra) || d.abre >= d.cierra));
    this.errorHorarios = '';
    this.mensajeHorarios = '';
    if (invalido) {
      this.errorHorarios = `Revisa el horario de ${invalido.nombre}: apertura anterior al cierre.`;
      return;
    }
    if (!cambios.length) return;
    this.guardandoHorarios = true;
    this.cdr.markForCheck();
    let guardados = 0;
    const fallos: string[] = [];
    try {
      for (const d of cambios) {
        if (!this.activo) break;
        try {
          const datos = this.datosHorario(d);
          const r = await firstValueFrom(this.horariosApi.guardarHorario(id, datos));
          if (!r.success) throw new Error(r.message);
          this.horariosGuardados.set(d.dia_semana, this.claveHorario(datos));
          d.configurado = true;
          guardados++;
        } catch {
          fallos.push(d.nombre);
        }
      }
      if (fallos.length)
        this.errorHorarios = `Guardados: ${guardados}. Sin confirmar: ${fallos.join(', ')}. Puedes reintentar.`;
      else this.mensajeHorarios = 'Horarios guardados correctamente.';
    } finally {
      this.guardandoHorarios = false;
      this.cdr.markForCheck();
    }
  }

  // Gestión de citas
  get citasGestion(): Cita[] {
    const busqueda = this.busquedaCitas.trim().toLocaleLowerCase('es');

    return this.citas
      .filter(cita => {
        const coincideBusqueda =
          !busqueda || cita.cliente.toLocaleLowerCase('es').includes(busqueda) || cita.servicio.toLocaleLowerCase('es').includes(busqueda);

        const coincideEstado = this.estadoFiltro === 'Todas' || cita.estado === this.estadoFiltro;

        const coincideFecha = !this.fechaCitas || cita.fecha === this.fechaCitas;

        const coincideVista = (this.vistaCitas === 'activas' ? this.estadosActivos : this.estadosHistorial).includes(cita.estado);
        return coincideVista && coincideBusqueda && coincideEstado && coincideFecha;
      })
      .sort((a, b) => {
        const diferencia = Date.parse(a.inicio) - Date.parse(b.inicio);
        return (this.vistaCitas === 'activas' ? diferencia : -diferencia) || b.id - a.id;
      });
  }

  limpiarFiltrosCitas(): void {
    this.busquedaCitas = '';
    this.estadoFiltro = 'Todas';
    this.fechaCitas = '';
    this.paginaCitas = 1;
  }

  private mapearCita(c: CitaApi): Cita {
    const estados: Record<string, Estado> = {
      pendiente: 'Pendiente',
      confirmada: 'Confirmada',
      cancelada: 'Cancelada',
      completada: 'Completada',
      no_asistio: 'No asistió',
      expirada: 'Expirada'
    };
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Hermosillo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(new Date(c.inicio));
    const valor = (tipo: string) => partes.find(p => p.type === tipo)?.value ?? '';
    const estado = estados[c.estado];
    if (!estado) throw new Error('Estado de cita desconocido');
    return {
      id: Number(c.id),
      cliente: c.cliente_nombre || 'Cliente',
      servicio: c.servicio_nombre,
      fecha: `${valor('year')}-${valor('month')}-${valor('day')}`,
      hora: `${valor('hour')}:${valor('minute')}`,
      estado,
      inicio: c.inicio,
      fin: c.fin,
      creado: c.creado_en,
      precio: Number(c.precio_snapshot),
      duracion: Number(c.duracion_snapshot),
      pago: c.estado_pago
    };
  }

  async cargarCitas(manual = false): Promise<void> {
    const id = this.negocioId;
    if (!this.activo || id === null || this.guardandoCita) return;
    const solicitud = ++this.solicitudCitas;
    this.falloCargaCitas = false;
    if (!this.enLinea) {
      this.falloCargaCitas = true;
      this.errorCitas = '';
      this.cargandoCitas = false;
      this.cdr.markForCheck();
      return;
    }
    this.cargandoCitas = true;
    this.cdr.markForCheck();
    try {
      const r = await firstValueFrom(this.citasApi.obtenerCitas(id));
      if (this.activo && this.negocioId === id && solicitud === this.solicitudCitas) {
        if (!r.success) throw new Error(r.message);
        this.citas = r.data.map(c => this.mapearCita(c));
        this.paginaCitas = Math.min(this.paginaCitas, Math.max(1, this.totalPaginasCitas));
        if (manual && !this.mensajeCitas && !this.errorCitas) this.mensajeCitas = 'Citas actualizadas correctamente.';
      }
    } catch (e: any) {
      if (solicitud === this.solicitudCitas) {
        this.falloCargaCitas = true;
        this.errorCitas = e.error?.message || 'No se pudieron consultar las citas.';
      }
    } finally {
      if (solicitud === this.solicitudCitas) {
        this.cargandoCitas = false;
        this.cdr.markForCheck();
      }
    }
  }

  puedeCambiar(cita: Cita, estado: Estado): boolean {
    const ahora = Date.now();
    const futura = Date.parse(cita.inicio) > ahora;
    if (estado === 'Confirmada')
      return cita.estado === 'Pendiente' && futura && Date.parse(cita.creado) > ahora - 86400000;
    if (estado === 'Cancelada') return futura && ['Pendiente', 'Confirmada'].includes(cita.estado);
    return (['Completada', 'No asistió'].includes(estado) && cita.estado === 'Confirmada' && Date.parse(cita.fin) <= ahora);
  }

  confirmacionCita: { cita: Cita; estado: 'Cancelada' | 'No asistió'; negocioId: number | null } | null = null;
  falloCargaCitas = false;

  solicitarConfirmacion(cita: Cita, estado: 'Cancelada' | 'No asistió', dialogo: HTMLDialogElement): void {
    if (!this.enLinea || this.guardandoCita || this.cargandoCitas || !this.puedeCambiar(cita, estado) || dialogo.open)
      return;
    this.confirmacionCita = { cita, estado, negocioId: this.negocioId };
    this.cdr.markForCheck();
    dialogo.showModal();
  }

  cerrarConfirmacion(dialogo: HTMLDialogElement): void {
    this.confirmacionCita = null;
    if (dialogo.open) dialogo.close();
    this.cdr.markForCheck();
  }

  async aceptarConfirmacion(dialogo: HTMLDialogElement): Promise<void> {
    const accion = this.confirmacionCita;
    this.cerrarConfirmacion(dialogo);
    if (!accion || accion.negocioId !== this.negocioId) return;
    await this.cambiarEstado(accion.cita, accion.estado);
  }

  async cambiarEstado(cita: Cita, estado: Estado): Promise<void> {
    if (!this.enLinea || this.guardandoCita || this.cargandoCitas || !this.puedeCambiar(cita, estado)) return;
    this.guardandoCita = true;
    this.errorCitas = '';
    this.mensajeCitas = '';
    let error = '';
    let mensaje = '';
    const negocioId = this.negocioId;
    try {
      const peticion =
        estado === 'Confirmada' ? this.citasApi.confirmarCita(cita.id) : estado === 'Cancelada' ? this.citasApi.cancelarCita(cita.id) : estado === 'Completada' ? this.citasApi.completarCita(cita.id) : this.citasApi.marcarInasistencia(cita.id);
      const r = await firstValueFrom(peticion);
      if (!r.success) throw new Error(r.message);
      mensaje = r.message;
    } catch (e: any) {
      error = e.error?.message || 'No se pudo confirmar el resultado de la operación.';
    } finally {
      this.guardandoCita = false;
      await this.cargarCitas();
      if (negocioId !== null) await this.actualizarDashboardResenas(negocioId);
      if (this.activo && this.negocioId === negocioId) {
        if (error) this.errorCitas = error;
        else if (mensaje) this.mensajeCitas = mensaje;
        this.cdr.markForCheck();
      }
    }
  }

  get confirmadas(): number {
    return this.citas.filter(c => c.estado === 'Confirmada').length;
  }

  get pendientes(): number {
    return this.citas.filter(c => c.estado === 'Pendiente').length;
  }

  get canceladas(): number {
    return this.citas.filter(c => c.estado === 'Cancelada').length;
  }

  precioDeServicio(nombre: string): number | null {
    return this.servicios.find(servicio => servicio.nombre === nombre)?.precio ?? null;
  }

  duracionDeServicio(nombre: string): number | null {
    return this.servicios.find(servicio => servicio.nombre === nombre)?.duracion ?? null;
  }

  // Dashboard
  get graficaIngresos(): ChartConfiguration<'bar'>['data'] {
    const ingresos = this.dashboardNegocio?.ingresos_mensuales ?? [];

    return {
      labels: ingresos.map(item => new Intl.DateTimeFormat('es-MX', { month: 'short', timeZone: 'UTC' }).format(new Date(`${item.mes}-01T00:00:00Z`))),
      datasets: [
        {
          data: ingresos.map(item => Number(item.ingresos)),
          backgroundColor: '#d4608a',
          borderRadius: 8,
          maxBarThickness: 42
        }
      ]
    };
  }

  get graficaCitas(): ChartConfiguration<'line'>['data'] {
    const fechas = [...new Set(this.citas.map(c => c.fecha))].sort();

    return {
      labels: fechas.map(fecha => fecha.slice(5)),
      datasets: [
        {
          data: fechas.map(fecha => this.citas.filter(c => c.fecha === fecha && c.estado !== 'Cancelada').length),
          borderColor: '#c14b79',
          backgroundColor: 'rgba(212,96,138,.12)',
          fill: true,
          tension: 0.35,
          pointBackgroundColor: '#c14b79',
          pointRadius: 5
        }
      ]
    };
  }

  get graficaServicios(): ChartConfiguration<'doughnut'>['data'] {
    const nombres = [...new Set(this.citas.filter(c => c.estado !== 'Cancelada').map(c => c.servicio))];

    return {
      labels: nombres,
      datasets: [
        {
          data: nombres.map(nombre => this.citas.filter(c => c.servicio === nombre && c.estado !== 'Cancelada').length),
          backgroundColor: ['#d4608a', '#e4ab71', '#a58ad1', '#8cc8b2', '#92a9d9'],
          borderWidth: 0
        }
      ]
    };
  }

  // Gestión de servicios
  private async persistirServicios(): Promise<void> {
    await this.offline.guardar(this.claveServicios, this.registros);
    this.servicios = this.registros.filter(s => !s.borrado);
    this.cdr.markForCheck();
  }

  private desdeApi(s: ServicioApi): Servicio {
    return {
      id: s.id,
      remotoId: s.id,
      categoriaId: s.categoria_id,
      nombre: s.nombre,
      descripcion: s.descripcion,
      precio: Number(s.precio),
      duracion: s.duracion_min,
      imagen: s.imagen_url,
      pendiente: false
    };
  }

  private async cargarServicios(id: number): Promise<void> {
    this.serviciosListos = false;
    this.guardandoServicio = true;
    this.claveServicios = `${this.cuenta}:negocio:${id}`;
    this.registros = [];
    this.servicios = [];
    this.categoriasServicios = [];
    this.cancelarEdicion();

    try {
      const guardados = await this.offline.leer<Servicio>(this.claveServicios);
      this.registros = guardados ?? [];

      // El catálogo anterior no identificaba sucursales: migrar solo si hay una.
      if (guardados === undefined && this.negocios.filter(n => n.activo).length === 1) {
        const anteriores = (await this.offline.leer<Servicio>(this.cuenta)) ?? [];
        this.registros = anteriores.map(s => ({ ...s, id: -Math.abs(s.id), pendiente: true }));
      }
      await this.persistirServicios();
      this.categoriasServicios = (await this.offline.leer<CategoriaNegocio>('categorias:global')) ?? [];
      this.serviciosListos = true;

    } catch {
      this.errorServicio = 'No se pudo cargar el almacenamiento local.';

    } finally {
      this.guardandoServicio = false;
      this.cdr.markForCheck();
    }
    if (this.serviciosListos && this.enLinea) await this.sincronizarServicios();
  }

  async sincronizarServicios(): Promise<void> {
    const id = this.negocioId;
    if (!this.enLinea || id === null || !this.serviciosListos || this.guardandoServicio) return;
    this.guardandoServicio = true;
    this.cerrarToast();
    let fallo = '';
    try {
      // Validar que el negocio siga perteneciendo a la cuenta
      const respuestaNegocios = await firstValueFrom(this.negocioService.obtenerMisNegocios());

      if (!respuestaNegocios.success) {
        throw new Error('No se pudo validar el negocio.');
      }

      const negocioValidado = respuestaNegocios.data.find(n => n.id === id && n.activo);

      if (!negocioValidado) {
        throw new Error('El negocio ya no está disponible. Tus cambios locales se conservan.');
      }

      if (!this.activo || !this.enLinea || this.negocioId !== id) return;

      this.negocios = respuestaNegocios.data;
      await this.offline.guardar(`negocios:${this.cuenta}`, this.negocios);

      const categorias = await firstValueFrom(
        this.http.get<ApiResponse<CategoriaNegocio[]>>(`${environment.apiUrl}/categories`)
      );

      this.categoriasServicios = categorias.data;
      await this.offline.guardar('categorias:global', this.categoriasServicios);
      for (const s of this.registros.filter(r => r.pendiente)) {
        if (!this.activo || !this.enLinea) break;
        try {
          if (s.altaIncierta)
            throw new Error('Hay un alta sin confirmar. Revisa el catálogo del servidor antes de reintentar.');
          if (s.borrado) {
            if (s.remotoId) await firstValueFrom(this.serviciosApi.eliminarServicio(s.remotoId));
            this.registros = this.registros.filter(r => r !== s);
            await this.persistirServicios();
            continue;

          }
          if (!s.categoriaId || !this.categoriasServicios.some(c => c.id === s.categoriaId)) {
            fallo = 'Edita los servicios pendientes y selecciona una categoría válida.';
            continue;
          }

          const datos = {
            categoria_id: s.categoriaId,
            nombre: s.nombre,
            descripcion: s.descripcion,
            precio: s.precio,
            duracion_min: s.duracion
          };
          if (!s.remotoId) {
            s.altaIncierta = true;
            await this.persistirServicios();
            try {
              const respuesta = await firstValueFrom(this.serviciosApi.crearServicio(id, datos));
              s.remotoId = respuesta.data.id;
              s.altaIncierta = false;
              await this.persistirServicios();

            } catch (e: any) {
              if ([400, 401, 403, 404, 422].includes(e.status)) s.altaIncierta = false;
              await this.persistirServicios();
              throw e;
            }

          } else {
            await firstValueFrom(this.serviciosApi.actualizarServicio(s.remotoId, datos));
          }

          if (s.imagen?.startsWith('data:')) {
            const blob = await (await fetch(s.imagen)).blob();
            const archivo = new File([blob], 'servicio.' + blob.type.split('/')[1], { type: blob.type });
            const foto = await firstValueFrom(this.serviciosApi.subirFotoServicio(s.remotoId!, archivo));
            s.imagen = foto.data.imagen_url;

          }
          s.pendiente = false;
          await this.persistirServicios();
        } catch (e: any) {
          fallo = e.error?.message || e.message || 'No se pudo sincronizar un servicio.';
        }
      }

      const respuesta = await firstValueFrom(this.serviciosApi.obtenerServicios(id));
      const pendientes = this.registros.filter(s => s.pendiente);
      this.registros = [...pendientes, ...respuesta.data.servicios.filter(s => !pendientes.some(r => r.remotoId === s.id)).map(s => this.desdeApi(s))
      ];

      await this.persistirServicios();
      this.dashboardNegocio = (await firstValueFrom(this.negocioService.obtenerDashboard(id))).data;
      if (fallo) this.errorServicio = fallo;
      else if (pendientes.length)
        this.mostrarToast('Servicios guardados', 'Hay cambios pendientes de sincronizar.', true);
      else this.mostrarToast('¡Catálogo actualizado!', 'Tus servicios están sincronizados.', false);

    } catch (e: any) {
      this.errorServicio = e.error?.message || 'No se pudo sincronizar. Tus cambios locales se conservan.';

    } finally {
      this.guardandoServicio = false;
      this.cdr.markForCheck();
    }
  }

  async agregarServicio(): Promise<void> {
    if (!this.serviciosListos || this.guardandoServicio || this.negocioId === null) return;
    this.cerrarToast();
    const nombre = this.nuevoServicio.trim();
    const precio = Number(this.nuevoPrecio);
    const duracion = Number(this.nuevaDuracion);
    if (
      !nombre || nombre.length > 150 || this.nuevoPrecio === null || !Number.isFinite(precio) || precio <= 0 || !Number.isInteger(duracion) || duracion <= 0 || duracion > 32767 || !this.imagenServicio || !this.categoriaServicio
    ) {
      this.errorServicio = 'Completa nombre, categoría, precio, duración y fotografía.';
      return;

    }
    const anterior = this.registros.find(s => s.id === this.editandoServicioId);
    if (anterior?.altaIncierta) {
      this.errorServicio = 'Alta sin confirmar; revisa el servidor antes de modificarla.';
      return;
    }

    const servicio: Servicio = {
      ...anterior,
      id: anterior?.id ?? Math.min(0, ...this.registros.map(s => s.id)) - 1,
      localId: anterior?.localId ?? crypto.randomUUID(),
      categoriaId: this.categoriaServicio,
      nombre,
      precio,
      duracion,
      imagen: this.imagenServicio,
      pendiente: true

    };
    this.guardandoServicio = true;
    const previos = this.registros;
    try {
      this.registros = anterior ? this.registros.map(s => (s === anterior ? servicio : s)) : [...this.registros, servicio];
      await this.persistirServicios();
      this.cancelarEdicion();
      this.mostrarToast('¡Servicio guardado!', 'Cambios guardados en este dispositivo.', true);

    } catch {
      this.registros = previos;
      this.errorServicio = 'No se pudo guardar el servicio.';
      return;

    } finally {
      this.guardandoServicio = false;
      this.cdr.markForCheck();
    }
    if (this.enLinea) await this.sincronizarServicios();
  }

  editarServicio(servicio: Servicio): void {
    this.editandoServicioId = servicio.id;
    this.categoriaServicio = servicio.categoriaId ?? null;
    this.nuevoServicio = servicio.nombre;
    this.nuevoPrecio = servicio.precio;
    this.nuevaDuracion = servicio.duracion;
    this.imagenServicio = servicio.imagen;
    this.errorImagen = '';
    document.getElementById('formulario-servicios')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  subirImagenServicio(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;
    this.errorImagen = '';
    const formatosPermitidos = ['image/jpeg', 'image/png', 'image/webp'];

    if (!formatosPermitidos.includes(archivo.type)) {
      this.errorImagen = 'Solo se permiten imágenes JPG, PNG o WEBP.';
      input.value = '';
      return;
    }

    if (archivo.size > 2 * 1024 * 1024) {
      this.errorImagen = 'La imagen debe pesar máximo 2 MB.';
      input.value = '';
      return;
    }

    const lector = new FileReader();

    lector.onload = () => {
      this.imagenServicio = lector.result as string;
      this.cdr.markForCheck();
    };

    lector.onerror = () => {
      this.errorImagen = 'No se pudo leer la imagen.';
      this.cdr.markForCheck();
    };

    lector.readAsDataURL(archivo);
    input.value = '';
  }

  quitarImagenServicio(): void {
    this.imagenServicio = null;
  }

  cancelarEdicion(): void {
    this.editandoServicioId = null;
    this.categoriaServicio = null;
    this.nuevoServicio = '';
    this.nuevoPrecio = null;
    this.nuevaDuracion = 30;
    this.imagenServicio = null;
    this.errorImagen = '';
  }

  async eliminarServicio(id: number): Promise<void> {
    if (!this.serviciosListos || this.guardandoServicio) return;
    const s = this.registros.find(r => r.id === id);
    if (!s || s.altaIncierta) return;
    this.guardandoServicio = true;
    const previos = this.registros;

    try {
      this.registros = s.remotoId ? this.registros.map(r => (r === s ? { ...r, borrado: true, pendiente: true } : r)) : this.registros.filter(r => r !== s);
      await this.persistirServicios();
      if (this.editandoServicioId === id) this.cancelarEdicion();
      this.paginaServicios = Math.min(this.paginaServicios, Math.max(1, this.totalPaginasServicios));
      this.mostrarToast('Servicio eliminado del catálogo local', 'Cambio guardado.', !!s.remotoId);

    } catch {
      this.registros = previos;
      this.errorServicio = 'No se pudo eliminar el servicio.';
      return;

    } finally {
      this.guardandoServicio = false;
      this.cdr.markForCheck();
    }
    if (this.enLinea) await this.sincronizarServicios();
  }

  // Perfil del negocio conectado a la api
  async cargarNegocios(): Promise<void> {
    this.cargandoNegocio = true;
    this.errorCargaNegocio = '';

    try {
      if (!this.cuenta) return;

      const clave = `negocios:${this.cuenta}`;

      if (this.enLinea) {
        const respuesta = await firstValueFrom(this.negocioService.obtenerMisNegocios());
        this.negocios = respuesta.data;

        await this.offline.guardar(clave, this.negocios);

      } else {
        this.negocios = (await this.offline.leer<Negocio>(clave)) ?? [];
      }

      const negocio = this.negocios.find(n => n.activo);

      if (!negocio) {
        this.negocioActual = null;
        this.dashboardNegocio = null;

        if (this.enLinea) {
          this.seccion = 'perfil';
          this.editarPerfil();
        }

        return;
      }

      await this.seleccionarNegocio(negocio);

    } catch (error: any) {
      this.errorCargaNegocio = error.error?.message || 'No se pudieron cargar tus negocios.';

    } finally {
      this.cargandoNegocio = false;
      this.cdr.markForCheck();
    }
  }

  async seleccionarNegocio(negocio: Negocio): Promise<void> {
    if (
      !negocio.activo || this.guardandoPerfil || this.subiendoImagen || this.guardandoServicio || this.guardandoCita || this.guardandoHorarios || this.ocupadoEquipo
    )
      return;
    this.negocioActual = negocio;
    this.equipo = [];
    this.seleccionEquipo = null;
    this.formEquipo = false;
    this.confirmarEquipo = null;
    this.errorEquipo = '';
    this.mensajeEquipo = '';
    if (this.seccion === 'equipo') void this.cargarEquipo();
    this.horariosListos = false;
    this.horarios = [];
    this.errorHorarios = '';
    this.mensajeHorarios = '';
    if (this.seccion === 'horarios') void this.cargarHorarios();
    this.citas = [];
    this.vistaCitas = 'activas';
    this.limpiarFiltrosCitas();
    this.mensajeCitas = '';
    this.errorCitas = '';
    void this.cargarCitas();
    this.serviciosListos = false;
    this.servicios = [];
    this.dashboardNegocio = null;
    this.tipoNegocio = 'Sin categoría';
    this.editandoPerfil = false;
    this.mensajePerfil = '';
    this.errorPerfil = '';
    this.aplicarDatosNegocio(negocio);
    this.cdr.markForCheck();

    if (!this.enLinea) {
      await this.cargarServicios(negocio.id);
      return;
    }
    try {
      const [perfil, dashboard] = await Promise.all([
        firstValueFrom(this.negocioService.obtenerNegocioPorId(negocio.id)),
        firstValueFrom(this.negocioService.obtenerDashboard(negocio.id))
      ]);
      if (this.negocioId !== negocio.id) return;
      this.tipoNegocio = perfil.data.categorias.map(c => c.nombre).join(', ') || 'Sin categoría';
      this.dashboardNegocio = dashboard.data;

    } catch (error: any) {
      if (this.negocioId === negocio.id)
        this.errorPerfil = error.error?.message || 'No se pudo cargar toda la información.';

    } finally {
      this.cdr.markForCheck();

    }
    if (this.negocioId === negocio.id) await this.cargarServicios(negocio.id);
  }

  async actualizarDashboardResenas(id: number): Promise<void> {
    if (this.negocioId !== id || !this.activo || !this.enLinea) return;
    try {
      const r = await firstValueFrom(this.negocioService.obtenerDashboard(id));
      if (this.activo && this.negocioId === id) this.dashboardNegocio = r.data;

    } catch {

      /* La próxima consulta actualizará las estadísticas. */
    } finally {
      if (this.activo) this.cdr.markForCheck();
    }
  }

  cambiarSucursal(id: number): void {
    const negocio = this.negocios.find(n => n.id === id && n.activo);
    if (negocio) void this.seleccionarNegocio(negocio);
  }

  private aplicarDatosNegocio(negocio: Negocio): void {
    this.nombreNegocio = negocio.nombre;
    this.telefonoNegocio = negocio.telefono ?? '';
    this.direccionNegocio = negocio.direccion ?? '';
    this.descripcionNegocio = negocio.descripcion ?? '';
    this.fotoNegocio = negocio.logo_url;
    this.portadaNegocio = negocio.portada_url;
  }

  editarPerfil(): void {
    this.perfilFormulario = {
      nombre: this.negocioActual?.nombre ?? '',
      tipo: this.negocioActual ? this.tipoNegocio : '',
      telefono: this.telefonoNegocio,
      direccion: this.direccionNegocio,
      descripcion: this.descripcionNegocio
    };
    this.errorPerfil = '';
    this.mensajePerfil = '';
    this.editandoPerfil = true;
  }

  async guardarPerfil(): Promise<void> {
    if (this.guardandoPerfil || this.subiendoImagen || this.cargandoNegocio || this.errorCargaNegocio) return;
    this.errorPerfil = '';
    this.mensajePerfil = '';
    if (!navigator.onLine) {
      this.errorPerfil = 'Necesitas conexión a internet para guardar el perfil.';
      return;
    }

    const nombre = this.perfilFormulario.nombre.trim();
    if (!nombre) {
      this.errorPerfil = 'El nombre del negocio es obligatorio.';
      return;
    }

    const datos: DatosNegocio = {
      nombre,
      telefono: this.perfilFormulario.telefono.trim(),
      direccion: this.perfilFormulario.direccion.trim(),
      descripcion: this.perfilFormulario.descripcion.trim()
    };

    this.guardandoPerfil = true;
    const id = this.negocioId;
    try {
      const respuesta = await firstValueFrom(id !== null ? this.negocioService.actualizarNegocio(id, datos) : this.negocioService.crearNegocio(datos));
      const negocio = respuesta.data;
      this.negocios = id !== null ? this.negocios.map(n => (n.id === id ? negocio : n)) : [...this.negocios, negocio];
      this.negocioActual = negocio;
      this.equipo = [];
      this.seleccionEquipo = null;
      this.formEquipo = false;
      this.confirmarEquipo = null;
      this.errorEquipo = '';
      this.mensajeEquipo = '';
      if (this.seccion === 'equipo') void this.cargarEquipo();
      this.aplicarDatosNegocio(negocio);
      this.editandoPerfil = false;
      this.mensajePerfil = id !== null ? 'Información del negocio actualizada correctamente.' : '¡Tu negocio ha sido registrado correctamente!';

      if (id === null) {
        this.tipoNegocio = 'Sin categoría';
        void this.cargarCitas();
        await this.cargarServicios(negocio.id);
        try {
          this.dashboardNegocio = (await firstValueFrom(this.negocioService.obtenerDashboard(negocio.id))).data;
        } catch {
          this.dashboardNegocio = null;
        }
      }

    } catch (error: any) {
      this.errorPerfil = error.error?.message || 'No se pudo guardar la información del negocio.';
    } finally {
      this.guardandoPerfil = false;
      this.cdr.markForCheck();
    }
  }

  cancelarEdicionPerfil(): void {
    this.editandoPerfil = false;
    this.errorPerfil = '';
  }

  async cambiarImagenPerfil(event: Event, tipo: 'foto' | 'portada'): Promise<void> {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo || this.subiendoImagen || this.guardandoPerfil || this.cargandoNegocio) return;
    this.errorPerfil = '';
    this.mensajePerfil = '';
    const id = this.negocioId;
    if (id === null) {
      this.errorPerfil = 'Primero debes registrar tu negocio.';
      return;
    }

    if (!navigator.onLine) {
      this.errorPerfil = 'Necesitas conexión a internet para subir fotografías.';
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) {
      this.errorPerfil = 'Solo se permiten imágenes JPG, PNG o WEBP.';
      return;
    }

    if (archivo.size > 5 * 1024 * 1024) {
      this.errorPerfil = 'La imagen no puede superar los 5 MB.';
      return;
    }

    this.subiendoImagen = true;
    try {
      const respuesta = await firstValueFrom(tipo === 'foto' ? this.negocioService.subirFotoPerfil(id, archivo) : this.negocioService.subirFotoPortada(id, archivo));
      this.negocios = this.negocios.map(n => (n.id === id ? { ...n, ...respuesta.data } : n));
      if (this.negocioActual?.id === id) {
        this.negocioActual = { ...this.negocioActual, ...respuesta.data };
        this.aplicarDatosNegocio(this.negocioActual);
      }
      this.mensajePerfil = tipo === 'foto' ? 'Fotografía de perfil actualizada correctamente.' : 'Fotografía de portada actualizada correctamente.';
    } catch (error: any) {
      this.errorPerfil = error.error?.message || 'No se pudo subir la fotografía.';
    } finally {
      this.subiendoImagen = false;
      this.cdr.markForCheck();
    }
  }

  cerrarSesion(): void {
    sessionStorage.removeItem(`glamgo_seccion_${this.cuenta}`);
    this.auth.logout();
    this.router.navigate(['/']);
  }
}