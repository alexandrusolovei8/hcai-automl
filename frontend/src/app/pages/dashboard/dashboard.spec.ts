import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ExperimentSummary, ProjectOverview } from '../../core/interfaces/experiment.interface';
import { ExperimentsService } from '../../core/services/experiments/experiments.service';
import { NotificationService } from '../../core/services/notification.service';
import { ApiTokensService } from '../../core/services/api-tokens/api-tokens.service';
import { Dashboard, DASHBOARD_PROJECTS, latestExperiment, metricText } from './dashboard';

const project = (id: number, extra: Partial<ProjectOverview> = {}): ProjectOverview => ({
  id,
  name: `Proyecto ${id}`,
  status: 'trained',
  problemType: 'binary',
  criticality: null,
  openmlTaskId: null,
  activeExperimentId: null,
  experiments: 1,
  readyExperiments: 1,
  ...extra,
});

const experiment = (id: number, day: number, extra: Partial<ExperimentSummary> = {}) =>
  ({
    id,
    projectId: 1,
    status: 'ready',
    problemType: 'binary',
    bestModel: 'WeightedEnsemble_L2',
    mainMetric: { metric: 'accuracy', value: 0.8754, higher_is_better: true },
    errorMessage: null,
    createdAt: new Date(2026, 0, day),
    fitSeconds: 60,
    isActive: false,
    ...extra,
  }) as ExperimentSummary;

describe('dashboard helpers', () => {
  it('picks the most recent experiment', () => {
    expect(latestExperiment([experiment(1, 3), experiment(2, 9), experiment(3, 5)])?.id).toBe(2);
    expect(latestExperiment([])).toBeNull();
  });

  it('formats the main metric with a Spanish decimal comma', () => {
    expect(metricText(experiment(1, 1))).toContain('0,875');
    expect(metricText(experiment(1, 1, { mainMetric: null }))).toBe('Sin métrica todavía');
  });
});

describe('Dashboard', () => {
  let fixture: ComponentFixture<Dashboard>;
  const listProjects = vi.fn();
  const list = vi.fn();
  const deleteProject = vi.fn();
  const answer = vi.fn();

  beforeEach(async () => {
    listProjects.mockReset();
    list.mockReset();
    deleteProject.mockReset();
    answer.mockReset();
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        provideRouter([]),
        { provide: ExperimentsService, useValue: { listProjects, list, deleteProject } },
        { provide: NotificationService, useValue: { showNotification: vi.fn() } },
        { provide: ApiTokensService, useValue: { list: () => of([]) } },
      ],
    })
      .overrideProvider(MatDialog, {
        useValue: { open: () => ({ afterClosed: () => of(answer()) }) },
      })
      .compileComponents();
  });

  const clickDelete = () => {
    listProjects.mockReturnValue(of([project(4)]));
    list.mockReturnValue(of([experiment(1, 1)]));
    fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[aria-label="Borrar Proyecto 4"]')!
      .click();
    fixture.detectChanges();
  };

  it('deletes a project after asking, and forgets it as the selected one', () => {
    localStorage.setItem('selectedProjectId', '4');
    answer.mockReturnValue(true);
    deleteProject.mockReturnValue(of(undefined));
    clickDelete();
    expect(deleteProject).toHaveBeenCalledWith(4);
    expect(localStorage.getItem('selectedProjectId')).toBeNull();
    expect(listProjects).toHaveBeenCalledTimes(2);
  });

  it('deletes nothing when the user says no', () => {
    answer.mockReturnValue(false);
    clickDelete();
    expect(deleteProject).not.toHaveBeenCalled();
  });

  it('shows the newest projects first, each with its last training', () => {
    const projects = Array.from({ length: DASHBOARD_PROJECTS + 2 }, (_, i) => project(i + 1));
    listProjects.mockReturnValue(of(projects));
    list.mockImplementation((id: number) =>
      id === DASHBOARD_PROJECTS + 2 ? throwError(() => new Error('x')) : of([experiment(id, 1)]),
    );
    fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();

    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('.project-card');
    expect(cards.length).toBe(DASHBOARD_PROJECTS);
    expect(cards[0].textContent).toContain(`Proyecto ${DASHBOARD_PROJECTS + 2}`);
    // A project whose experiments fail to load still appears.
    expect(cards[0].textContent).toContain('Sin entrenamientos todavía');
    expect(cards[1].textContent).toContain('Terminado');
  });

  it('invites a new user to train', () => {
    listProjects.mockReturnValue(of([]));
    fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    const empty = (fixture.nativeElement as HTMLElement).querySelector('.empty-state')!;
    const example = Array.from(empty.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Probar con un ejemplo'),
    );
    expect(example?.getAttribute('href')).toBe('/entrenamiento?ejemplo=riesgo_crediticio');
  });

  it('shows an error when the projects cannot be loaded', () => {
    listProjects.mockReturnValue(throwError(() => new Error('down')));
    fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).not.toBeNull();
  });
});
