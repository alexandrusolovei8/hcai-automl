import { inject, Injectable, signal } from '@angular/core';
import { catchError, of, Subscription, switchMap, takeWhile, tap, timer } from 'rxjs';
import { ActiveTraining } from '../../interfaces/experiment.interface';
import { ExperimentsService } from '../experiments/experiments.service';

export const MONITOR_INTERVAL_MS = 10_000;

/**
 * Which trainings are running, for the indicator in the navigation bar. It only
 * polls while something runs; `refresh()` starts it again (page changes, a new
 * training).
 */
@Injectable({ providedIn: 'root' })
export class TrainingMonitorService {
  private readonly _experiments = inject(ExperimentsService);
  private readonly _running = signal<ActiveTraining[]>([]);
  private _poll?: Subscription;

  readonly running = this._running.asReadonly();

  refresh(): void {
    this._poll?.unsubscribe();
    this._poll = timer(0, MONITOR_INTERVAL_MS)
      .pipe(
        // A failed check says nothing about the training: keep the last answer.
        switchMap(() => this._experiments.activeTrainings().pipe(catchError(() => of(null)))),
        tap((trainings) => {
          if (trainings) this._running.set(trainings);
        }),
        takeWhile(() => this._running().length > 0),
      )
      .subscribe();
  }

  stop(): void {
    this._poll?.unsubscribe();
    this._running.set([]);
  }
}
