import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app.component';
import { loadRuntimeConfig } from './app/core/config/api.config';

loadRuntimeConfig().then(() =>
  bootstrapApplication(App, appConfig).catch((err) => console.error(err))
);

