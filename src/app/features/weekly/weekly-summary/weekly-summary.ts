import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { NoteService } from '../../../core/services/note.service';
import { WeeklyService } from '../../../core/services/weekly.service';

@Component({
  selector: 'app-weekly-summary',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatToolbarModule, MatProgressSpinnerModule],
  templateUrl: './weekly-summary.html',
  styleUrl: './weekly-summary.css'
})
export class WeeklySummaryComponent implements OnInit {

  summary: string = "Generating weekly summary...";
  weekNotes: any[] = [];
  loading = true;
  
  constructor(private notesService: NoteService, private weeklyService: WeeklyService) {}

  ngOnInit() {
    const today = new Date();
    const lastWeek = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7);

    this.notesService.getNotes().subscribe(notes => {
      this.weekNotes = notes.filter(n => {
        const noteDate = new Date(n.createdAt || n.id);
        return noteDate >= lastWeek;
      });

      if (this.weekNotes.length === 0) {
        this.summary = "No notes found for the past week.";
        this.loading = false;
        return;
      }

      this.weeklyService.getWeeklySummary(this.weekNotes).subscribe(
        response => {
          this.summary = response.summary;
          this.loading = false;
        },
        error => {
          console.error('Error generating summary:', error);
          this.summary = "Failed to generate summary.";
          this.loading = false;
        }
      );
    });
  }
}
