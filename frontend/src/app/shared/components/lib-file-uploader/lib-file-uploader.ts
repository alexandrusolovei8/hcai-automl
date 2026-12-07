/* eslint-disable @angular-eslint/component-selector */
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'lib-file-uploader',
  standalone: true,
  imports: [MatIconModule, MatButtonModule],
  templateUrl: './lib-file-uploader.html',
  styleUrl: './lib-file-uploader.scss',
})
export class LibFileUploader {
  private static _nextId = 0;
  inputId = `file-input-${LibFileUploader._nextId++}`;

  @Input() label = 'Seleccionar Archivo';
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
      // Mostrar alerta simple al usuario indicando formato no válido
      // Mensaje en español según petición del proyecto
      // No emitimos el archivo ni lo guardamos
      alert('Formato no válido. Por favor suba el archivo otra vez con un formato permitido.');
      event.target.value = '';
      return;
    }

    this.currentFile = file;
    this.fileSelected.emit(file);

    event.target.value = '';
  }
}
