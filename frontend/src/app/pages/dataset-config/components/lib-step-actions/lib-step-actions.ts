import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { DatasetSourceType } from '../../../../core/interfaces/dataset-config.interface';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-step-actions',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './lib-step-actions.html',
  styleUrl: './lib-step-actions.scss',
})
export class LibStepActions {
  @Input() currentStep = 1;
  @Input() isOpenML = false;
  @Input() datasetSource: DatasetSourceType = 'file';
  @Input() userFile: File | null = null;
  @Input() testFile: File | null = null;
  @Input() openmlTaskId = '';
  @Input() canProceedFromStep2 = false;
  @Input() datasetName = '';
  @Input() datasetScope = '';
  @Input() datasetCriticality = '';
  @Input() isSaving = false;
  /** Step 1 files are uploading: the next button waits instead of sending them again. */
  @Input() isLoadingColumns = false;

  @Output() previous = new EventEmitter<void>();
  @Output() nextFromFile = new EventEmitter<void>();
  @Output() nextFromOpenML = new EventEmitter<void>();
  @Output() nextFromColumns = new EventEmitter<void>();
  @Output() finalize = new EventEmitter<void>();

  get canLoadColumns(): boolean {
    if (this.isLoadingColumns) return false;
    if (this.datasetSource === 'openml') return !!this.openmlTaskId;
    return !!this.userFile && (this.datasetSource !== 'two_files' || !!this.testFile);
  }

  get loadingLabel(): string {
    return this.datasetSource === 'openml' ? 'Leyendo OpenML…' : 'Subiendo y leyendo…';
  }

  /** What step 3 still needs, in words, or null when training can start. */
  get missingFields(): string | null {
    const missing = [
      this.datasetName.trim() ? null : 'el nombre',
      this.datasetScope.trim() ? null : 'el ámbito',
      this.datasetCriticality ? null : 'la criticidad',
    ].filter((field) => field !== null);
    if (!missing.length) return null;
    const last = missing.pop();
    return missing.length ? `${missing.join(', ')} y ${last}` : `${last}`;
  }

  loadColumns(): void {
    (this.datasetSource === 'openml' ? this.nextFromOpenML : this.nextFromFile).emit();
  }
}
