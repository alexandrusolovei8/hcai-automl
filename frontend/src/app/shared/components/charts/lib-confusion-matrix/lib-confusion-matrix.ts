import { Component, Input, OnChanges } from '@angular/core';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-confusion-matrix',
  standalone: true,
  imports: [],
  templateUrl: './lib-confusion-matrix.html',
  styleUrl: './lib-confusion-matrix.scss',
})
export class LibConfusionMatrix implements OnChanges {
  @Input() matrix: number[][] = [];
  @Input() labels?: string[];

  classLabels: string[] = [];

  ngOnChanges(): void {
    if (this.matrix && this.matrix.length > 0) {
      if (this.labels && this.labels.length === this.matrix.length) {
        this.classLabels = this.labels;
      } else {
        this.classLabels = this.matrix.map((_, index) => `Clase ${index}`);
      }
    }
  }
}
