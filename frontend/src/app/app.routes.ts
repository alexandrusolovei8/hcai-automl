import { Routes } from '@angular/router';
import { Home } from './pages/home/home';
import { authGuard } from './core/guards/auth.guard';

export const APP_ROUTES = {
  HOME: '',
  REGISTER_USER: 'registro',
  LOGIN: 'login',
  TRAINING: 'entrenamiento',
  PREDICTION: 'prediccion',
  EXPERIMENTS: 'experimentos',
  DASHBOARD: 'inicio',
  HELP: 'ayuda',
  PAGE_NOT_FOUND: '**',
};

// Only the landing page is in the first download; each screen loads when it is opened.
export const routes: Routes = [
  {
    path: APP_ROUTES.HOME,
    component: Home,
    title: 'AutoML centrado en las personas',
    pathMatch: 'full',
  },
  {
    path: APP_ROUTES.REGISTER_USER,
    loadComponent: () => import('./pages/register-user/register-user').then((m) => m.RegisterUser),
    title: 'Crear cuenta',
  },
  {
    path: APP_ROUTES.LOGIN,
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
    title: 'Iniciar sesión',
  },
  {
    path: '',
    loadComponent: () =>
      import('./shared/components/lib-navbar/lib-navbar').then((m) => m.LibNavbar),
    canActivate: [authGuard],
    children: [
      {
        path: APP_ROUTES.TRAINING,
        loadComponent: () =>
          import('./pages/dataset-config/dataset-config').then((m) => m.DatasetConfig),
        title: 'Nuevo entrenamiento',
      },
      {
        path: APP_ROUTES.PREDICTION,
        loadComponent: () => import('./pages/prediction/prediction').then((m) => m.Prediction),
        title: 'Predecir',
      },
      {
        path: APP_ROUTES.EXPERIMENTS,
        loadComponent: () => import('./pages/experiments/experiments').then((m) => m.Experiments),
        title: 'Mis experimentos',
      },
      {
        path: APP_ROUTES.DASHBOARD,
        loadComponent: () => import('./pages/dashboard/dashboard').then((m) => m.Dashboard),
        title: 'Inicio',
      },
      {
        path: APP_ROUTES.HELP,
        loadComponent: () => import('./pages/help/help').then((m) => m.Help),
        title: 'Glosario y ayuda',
      },
      { path: '', redirectTo: APP_ROUTES.DASHBOARD, pathMatch: 'full' },
    ],
  },
  {
    path: APP_ROUTES.PAGE_NOT_FOUND,
    loadComponent: () =>
      import('./pages/page-not-found/page-not-found').then((m) => m.PageNotFound),
    title: 'Página no encontrada',
  },
];
