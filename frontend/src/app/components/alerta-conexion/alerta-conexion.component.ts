import { Component, inject } from '@angular/core';
import { ConexionService } from '../../services/conexion.service';

@Component({
  selector: 'app-alerta-conexion',
  standalone: true,
  templateUrl: './alerta-conexion.component.html',
  styleUrl: './alerta-conexion.component.scss'
})
export class AlertaConexionComponent {

  readonly conexion = inject(ConexionService);
}
