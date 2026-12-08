import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InstalacionService } from '../../services/instalacion.service';

@Component({
  selector: 'app-instalar',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './instalar.component.html',
  styleUrl: './instalar.component.scss'
})
export class InstalarComponent {
  readonly instalacion = inject(InstalacionService);
}
