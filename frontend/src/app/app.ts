import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AlertaConexionComponent } from './components/alerta-conexion/alerta-conexion.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, AlertaConexionComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {}
