import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LeaderboardRow } from '../../../core/interfaces/experiment.interface';
import { LibTopModels } from './lib-top-models';

const row = (model: string, scoreVal: number, scoreTest: number): LeaderboardRow => ({
  model,
  scoreVal,
  scoreTest,
  evalMetric: 'roc_auc',
  fitTime: 2,
  predTimeTest: 0.1,
});

const LEADERBOARD = [
  row('LightGBM', 0.9, 0.88),
  row('WeightedEnsemble_L2', 0.93, 0.91),
  row('RandomForestGini', 0.85, 0.9),
  row('KNeighborsUnif', 0.7, 0.69),
];

describe('LibTopModels', () => {
  let fixture: ComponentFixture<LibTopModels>;

  const render = (isExpertUser: boolean) => {
    fixture = TestBed.createComponent(LibTopModels);
    fixture.componentRef.setInput('leaderboard', LEADERBOARD);
    fixture.componentRef.setInput('chosenModel', 'WeightedEnsemble_L2');
    fixture.componentRef.setInput('isExpertUser', isExpertUser);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LibTopModels] }).compileComponents();
  });

  it('shows the top 3 by validation score, with the chosen one tagged', () => {
    const element = render(false);
    const items = [...element.querySelectorAll('.top-item')];
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain('ensemble');
    expect(items[0].classList).toContain('is-chosen');
    expect(items[0].textContent).toContain('Elegido');
    // Ranked by validation, so the forest (best test, worse validation) is third.
    expect(items[2].textContent).toContain('Random Forest');
    expect(element.textContent).toContain('Generado por IA');
  });

  it('hides the full table from basic users', () => {
    expect(render(false).querySelector('details')).toBeNull();
  });

  it('gives experts every model in a table', () => {
    const element = render(true);
    expect(element.querySelector('details')).not.toBeNull();
    expect(element.querySelectorAll('details tbody tr')).toHaveLength(4);
  });
});
