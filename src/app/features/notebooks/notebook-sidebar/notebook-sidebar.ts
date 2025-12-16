import { Component, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';

@Component({
  standalone: true,
  selector: 'app-notebook-sidebar',
  imports: [CommonModule, MatListModule, MatIconModule],
  templateUrl: './notebook-sidebar.html',
  styleUrl: './notebook-sidebar.css'
})
export class NotebookSidebar {
  notebooks = ['General', 'Work', 'Personal', 'Projects'];
  @Output() notebookSelected = new EventEmitter<string>();
  selectNotebook(nb: string) {
    this.notebookSelected.emit(nb);
  }
}
