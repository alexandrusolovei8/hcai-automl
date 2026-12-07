import { Routes } from '@angular/router';
import { RegisterUser } from './pages/register-user/register-user';
import { PageNotFound } from './pages/page-not-found/page-not-found';
import { Home } from './pages/home/home';
import { Login } from './pages/login/login';
import { authGuard } from './core/guards/auth.guard';
import { DatasetConfig } from './pages/dataset-config/dataset-config';
import { Prediction } from './pages/prediction/prediction';
import { LibNavbar } from './shared/components/lib-navbar/lib-navbar';

export const APP_ROUTES = {
  HOME: '',
  REGISTER_USER: 'registro',
  LOGIN: 'login',
  TRAINING: 'entrenamiento',
  PREDICTION: 'prediccion',
  PAGE_NOT_FOUND: '**',
};

export const routes: Routes = [
  {
    path: APP_ROUTES.HOME,
    component: Home,
    pathMatch: 'full',
  },
  {
    path: APP_ROUTES.REGISTER_USER,
    component: RegisterUser,
  },
  {
    path: APP_ROUTES.LOGIN,
    component: Login,
  },
  {
    path: '',
    component: LibNavbar,
    canActivate: [authGuard],
    children: [
      { path: APP_ROUTES.TRAINING, component: DatasetConfig },
      { path: APP_ROUTES.PREDICTION, component: Prediction },
      { path: '', redirectTo: APP_ROUTES.PREDICTION, pathMatch: 'full' },
    ],
  },
  {
    path: APP_ROUTES.PAGE_NOT_FOUND,
    component: PageNotFound,
  },
];
