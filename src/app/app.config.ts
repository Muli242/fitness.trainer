import { APP_INITIALIZER, ApplicationConfig, isDevMode } from '@angular/core';
import { provideRouter, withHashLocation } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideServiceWorker } from '@angular/service-worker';
import { Capacitor } from '@capacitor/core';
import { routes } from './app.routes';
import { ExerciseService } from './core/exercise.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withHashLocation()),
    provideHttpClient(),
    // In der APK ist die App fest eingebaut, ein Service Worker wäre dort überflüssig und würde Updates verzögern
    provideServiceWorker('ngsw-worker.js', { enabled: !isDevMode() && !Capacitor.isNativePlatform(), registrationStrategy: 'registerWhenStable:30000' }),
    // Übungsliste (JSON) wird beim Start geladen
    { provide: APP_INITIALIZER, multi: true, deps: [ExerciseService], useFactory: (s: ExerciseService) => () => s.load() },
  ],
};
