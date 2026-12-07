import { Routes } from '@angular/router';
import { RegisterUser } from './pages/register-user/register-user';
import { PageNotFound } from './pages/page-not-found/page-not-found';
import { Home } from './pages/home/home';
import { Login } from './pages/login/login';
import { authGuard } from './core/guards/auth.guard';
import { DatasetConfig } from './pages/dataset-config/dataset-config';
import { Prediction } from './pages/prediction/prediction';
import { LibNavbar } from './shared/components/lib-navbar/lib-navbar';
import { Experiments } from './pages/experiments/experiments';
import { Dashboard } from './pages/dashboard/dashboard';
import { Help } from './pages/help/help';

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

export const routes: Routes = [
  {
    path: APP_ROUTES.HOME,
    component: Home,
    title: 'AutoML centrado en las personas',
    pathMatch: 'full',
  },
  {
    path: APP_ROUTES.REGISTER_USER,
    component: RegisterUser,
    title: 'Crear cuenta',
  },
  {
    path: APP_ROUTES.LOGIN,
    component: Login,
    title: 'Iniciar sesión',
  },
  {
    path: '',
    component: LibNavbar,
    canActivate: [authGuard],
    children: [
      { path: APP_ROUTES.TRAINING, component: DatasetConfig, title: 'Nuevo entrenamiento' },
      { path: APP_ROUTES.PREDICTION, component: Prediction, title: 'Predecir' },
      { path: APP_ROUTES.EXPERIMENTS, component: Experiments, title: 'Mis experimentos' },
      { path: APP_ROUTES.DASHBOARD, component: Dashboard, title: 'Inicio' },
      { path: APP_ROUTES.HELP, component: Help, title: 'Glosario y ayuda' },
      { path: '', redirectTo: APP_ROUTES.DASHBOARD, pathMatch: 'full' },
    ],
  },
  {
    path: APP_ROUTES.PAGE_NOT_FOUND,
    component: PageNotFound,
    title: 'Página no encontrada',
  },
];
