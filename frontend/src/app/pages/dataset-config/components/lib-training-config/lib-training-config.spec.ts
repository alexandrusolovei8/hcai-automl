import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DEFAULT_TRAINING_CONFIG } from '../../../../core/services/experiments/experiment.mapper';
import { TrainingConfig } from '../../../../core/interfaces/experiment.interface';
import { LibTrainingConfig } from './lib-training-config';

describe('LibTrainingConfig', () => {
  let fixture: ComponentFixture<LibTrainingConfig>;
  let component: LibTrainingConfig;

  function render(config: Partial<TrainingConfig> = {}, inputs: Record<string, unknown> = {}) {
    fixture.componentRef.setInput('config', { ...DEFAULT_TRAINING_CONFIG, ...config });
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibTrainingConfig],
    }).compileComponents();
    fixture = TestBed.createComponent(LibTrainingConfig);
    component = fixture.componentInstance;
  });

  it('explains the effect of the chosen quality', () => {
    const element = render({ presets: 'good_quality' }, { problemType: 'classification' });
    expect(element.textContent).toContain('Combina varios modelos por capas');
  });

  it('shows a warning for risky combinations and none for the defaults', () => {
    expect(render().querySelector('.config-warnings')).toBeNull();
    const element = render({ presets: 'best_quality', timeLimit: 60 });
    expect(element.querySelector('.config-warnings')?.textContent).toContain(
      'peor que con calidad media',
    );
  });

  it('emits the whole configuration with the change applied', () => {
    render({ seed: 7 });
    let emitted: TrainingConfig | undefined;
    component.configChange.subscribe((value) => (emitted = value));
    component.toggleFamily('NN_TORCH', false);
    expect(emitted).toEqual({
      ...DEFAULT_TRAINING_CONFIG,
      seed: 7,
      excludedModelTypes: ['NN_TORCH'],
    });
  });

  it('only offers columns that are not target, time or id', () => {
    render(
      {},
      {
        columns: [
          { columnName: 'edad', userDescription: '', isTarget: false },
          { columnName: 'riesgo', userDescription: '', isTarget: true },
          { columnName: 'cliente', userDescription: '', isTarget: false, isIdColumn: true },
        ],
      },
    );
    expect(component.excludableColumns).toEqual(['edad']);
  });

  it('offers metrics of both classification types until the type is known', () => {
    render(
      {},
      {
        problemType: 'classification',
        options: {
          defaults: DEFAULT_TRAINING_CONFIG,
          defaultTimeLimit: { tabular: 120, timeSeries: 200 },
          presets: ['medium_quality', 'good_quality'],
          timeSeriesPresets: ['medium_quality'],
          evalMetrics: {
            binary: ['accuracy', 'roc_auc'],
            multiclass: ['accuracy', 'f1_macro'],
            regression: ['r2'],
            time_series: ['RMSE'],
          },
          modelFamilies: ['GBM'],
        },
      },
    );
    expect(component.evalMetrics).toEqual(['accuracy', 'roc_auc', 'f1_macro']);
  });

  it('hides model families and offers the horizon for time series', () => {
    const element = render({}, { problemType: 'time_series', isExpertUser: true });
    expect(element.querySelector('.families')).toBeNull();
    expect(element.textContent).toContain('Pasos a predecir');
  });
});
