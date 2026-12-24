import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibTable } from './lib-table';

describe('LibTable', () => {
  let component: LibTable;
  let fixture: ComponentFixture<LibTable>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibTable],
    }).compileComponents();

    fixture = TestBed.createComponent(LibTable);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('moves a role that was already marked instead of leaving two', () => {
    const column = (columnName: string, extra = {}) => ({
      columnName,
      userDescription: '',
      isTarget: false,
      isTimeColumn: false,
      isIdColumn: false,
      ...extra,
    });
    const columns = [
      column('ventas', { isTarget: true }),
      column('fecha', { isTimeColumn: true }),
      column('tienda', { isIdColumn: true }),
      column('ciudad'),
    ];
    component.columns = columns;
    const ids = vi.fn();
    component.idColumnChanged.subscribe(ids);

    component.setTarget(columns[3]);
    component.setTimeColumn(columns[0]);
    component.setIdColumn(columns[3], true);

    expect(columns.filter((c) => c.isTarget).map((c) => c.columnName)).toEqual(['ciudad']);
    expect(columns.filter((c) => c.isTimeColumn).map((c) => c.columnName)).toEqual(['ventas']);
    expect(ids).toHaveBeenCalledWith([columns[2], columns[3]]);
  });
});
