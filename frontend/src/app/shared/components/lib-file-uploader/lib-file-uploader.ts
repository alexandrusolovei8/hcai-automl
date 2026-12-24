/* eslint-disable @angular-eslint/component-selector */
import { Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'lib-file-uploader',
  standalone: true,
  imports: [MatIconModule, MatButtonModule],
  templateUrl: './lib-file-uploader.html',
  styleUrl: './lib-file-uploader.scss',
})
export class LibFileUploader {
  private static _nextId = 0;
  private readonly _notifications = inject(NotificationService);
  inputId = `file-input-${LibFileUploader._nextId++}`;

  @Input() label = 'Seleccionar archivo';
  @Input() accept = '.csv';
  @Input() disabled = false;
  @Input() currentFile: File | null = null;

  @Output() fileSelected = new EventEmitter<File>();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onFileChange(event: any): void {
    const file: File = event.target.files[0];
    if (!file) {
      event.target.value = '';
      return;
    }

    const acceptList = (this.accept || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const fileName = (file.name || '').toLowerCase();
    const fileType = (file.type || '').toLowerCase();

    const isAccepted =
      acceptList.length === 0 ||
      acceptList.some((pattern) => {
        if (pattern.startsWith('.')) {
          return fileName.endsWith(pattern);
        }
        return fileType === pattern;
      });

    if (!isAccepted) {
      this._notifications.showNotification(
        `Formato no válido. Sube un archivo ${acceptList.join(', ')}.`,
        'Cerrar',
        5000,
      );
      event.target.value = '';
      return;
    }

    this.currentFile = file;
    this.fileSelected.emit(file);

    event.target.value = '';
  }
}
