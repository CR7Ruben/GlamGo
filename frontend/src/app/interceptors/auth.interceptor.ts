import { inject } from '@angular/core';
import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { environment } from '../../environment/environment';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token;

  const apiUrl = environment.apiUrl.replace(/\/+$/, '');

  const esApi =
    req.url === apiUrl ||
    req.url.startsWith(`${apiUrl}/`);

  const ruta = req.url.split('?')[0];

  const rutasPublicas = [
    `${apiUrl}/auth/login`,
    `${apiUrl}/auth/register`,
    `${apiUrl}/auth/forgot-password`,
    `${apiUrl}/auth/reset-password`,
    `${apiUrl}/health`
  ];

  const esPublica = rutasPublicas.includes(ruta);

  if (!esApi || esPublica || !token) {
    return next(req);
  }

  const solicitud = req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`
    }
  });

  return next(solicitud).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && auth.token === token) {
        auth.logout();
        router.navigate(['/auth'], {
          queryParams: { mode: 'login' }
        });
      }

      return throwError(() => error);
    })
  );
};