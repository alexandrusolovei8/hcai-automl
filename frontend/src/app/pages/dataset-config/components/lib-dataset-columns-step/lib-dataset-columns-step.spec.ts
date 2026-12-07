import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ColumnDefinition } from '../../../../core/interfaces/column-def.interface';
import { LibDatasetColumnsStep } from './lib-dataset-columns-step';

function column(columnName: string): ColumnDefinition {
  return {
    columnName,
    userDescription: '',
    isTarget: false,
    isTimeColumn: false,
    isIdColumn: false,
  };
}

describe('LibDatasetColumnsStep', () => {
  let component: LibDatasetColumnsStep;
  let fixture: ComponentFixture<LibDatasetColumnsStep>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibDatasetColumnsStep],
    }).compileComponents();

    fixture = TestBed.createComponent(LibDatasetColumnsStep);
    component = fixture.componentInstance;
    component.detectedColumns = [column('age'), column('job'), column('class')];
    await fixture.whenStable();
  });

  it('says how many descriptions came from OpenML and asks to review them', () => {
    component.describedColumns = 2;

    expect(component.openMLHintTitle).toBe(
      'Hemos rellenado 2 de 3 descripciones con datos de OpenML',
    );
    expect(component.openMLHintMessage).toContain('Revíselas');
  });

  it('asks the user to write the descriptions when OpenML has none', () => {
    component.describedColumns = 0;
    component.datasetDescription = 'Bank marketing campaigns';

    expect(component.openMLHintTitle).toBe('OpenML no describe las columnas de este dataset');
    expect(component.openMLHintMessage).toContain('descripción general del dataset');
  });

  it('shows the hint and the dataset description only for OpenML datasets', () => {
    component.datasetDescription = 'Bank marketing campaigns';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('lib-info-card')).toBeNull();

    fixture.componentRef.setInput('isOpenML', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('lib-info-card')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Descripción del dataset en OpenML');
  });
});
