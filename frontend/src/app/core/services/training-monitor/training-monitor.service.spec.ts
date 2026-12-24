import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ExperimentsService } from '../experiments/experiments.service';
import { MONITOR_INTERVAL_MS, TrainingMonitorService } from './training-monitor.service';

const training = { projectId: 1, projectName: 'Crédito', experimentId: 4 };

describe('TrainingMonitorService', () => {
  const activeTrainings = vi.fn();
  let monitor: TrainingMonitorService;

  beforeEach(() => {
    vi.useFakeTimers();
    activeTrainings.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: ExperimentsService, useValue: { activeTrainings } }],
    });
    monitor = TestBed.inject(TrainingMonitorService);
  });

  afterEach(() => {
    monitor.stop();
    vi.useRealTimers();
  });

  it('asks once and stops when nothing is running', () => {
    activeTrainings.mockReturnValue(of([]));
    monitor.refresh();
    vi.advanceTimersByTime(MONITOR_INTERVAL_MS * 3);
    expect(activeTrainings).toHaveBeenCalledTimes(1);
  });

  it('follows a training until it ends, ignoring failed checks', () => {
    activeTrainings.mockReturnValue(of([training]));
    monitor.refresh();
    vi.advanceTimersByTime(0);
    expect(monitor.running()).toEqual([training]);

    activeTrainings.mockReturnValue(throwError(() => new Error('down')));
    vi.advanceTimersByTime(MONITOR_INTERVAL_MS);
    expect(monitor.running()).toEqual([training]);

    activeTrainings.mockReturnValue(of([]));
    vi.advanceTimersByTime(MONITOR_INTERVAL_MS);
    expect(monitor.running()).toEqual([]);
    const calls = activeTrainings.mock.calls.length;
    vi.advanceTimersByTime(MONITOR_INTERVAL_MS * 2);
    expect(activeTrainings).toHaveBeenCalledTimes(calls);
  });
});
