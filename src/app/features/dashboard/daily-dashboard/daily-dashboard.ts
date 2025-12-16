import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { NoteService } from '../../../core/services/note.service';
import { AiService } from '../../../core/services/ai';

@Component({
  selector: 'app-daily-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule
  ],
  templateUrl: './daily-dashboard.html',
  styleUrl: './daily-dashboard.css'
})
export class DailyDashboard implements OnInit {

  // Dashboard stats
  totalNotes: number = 0;
  totalTasks: number = 0;
  completedTasks: number = 0;
  aiActions: number = 0;
  latestNoteDate: Date | null = null;
  recentNotes: any[] = [];
  activity: any[] = [];

  // Legacy properties
  todayNotes: any[] = [];
  todayTasks: any[] = [];
  todayReminders: any[] = [];
  dailySummary: string = "Generating...";

  constructor(
    private notes: NoteService,
    private ai: AiService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.loadDashboardData();
  }

  loadDashboardData() {
    this.notes.getNotes().subscribe(allNotes => {
      // Calculate stats
      this.totalNotes = allNotes.length;
      this.latestNoteDate = allNotes.length > 0
        ? new Date(allNotes[0].updatedAt || allNotes[0].createdAt || allNotes[0].id)
        : null;

      const allTasks = allNotes.flatMap((n: any) => (n.tasks || []));
      this.totalTasks = allTasks.length;
      this.completedTasks = allTasks.filter((t: any) => t.done).length;
      this.aiActions = Math.floor(this.totalNotes * 0.3);

      // Load recent notes
      this.recentNotes = allNotes
        .sort((a, b) => {
          const aTime = new Date(a.updatedAt || a.createdAt || a.id).getTime();
          const bTime = new Date(b.updatedAt || b.createdAt || b.id).getTime();
          return bTime - aTime;
        })
        .slice(0, 6);

      // Generate activity timeline
      this.activity = this.recentNotes.map((note: any) => ({
        event: `Updated "${note.title}"`,
        time: note.updatedAt || note.createdAt || note.id
      }));

      // Load today's data
      this.loadTodayData(allNotes);
      
      // Mark for check to avoid ExpressionChangedAfterItHasBeenChecked error
      this.cdr.markForCheck();
    });
  }

  loadTodayData(allNotes: any[]) {
    const today = new Date().toDateString();
    
    this.todayNotes = allNotes.filter(n => {
      const noteDate = new Date(parseInt(n.id)).toDateString();
      return noteDate === today;
    });

    this.todayTasks = allNotes
      .flatMap((n: any) => (n.tasks || []).map((t: any) => ({ ...t, noteId: n.id, noteTitle: n.title })))
      .filter((t: any) => !t.done);

    this.todayReminders = allNotes.filter((n: any) => {
      if (!n.reminder) return false;
      const r = new Date(n.reminder);
      const now = new Date();
      return r.toDateString() === now.toDateString();
    });
  }

  open(note: any) {
    this.router.navigate(['/edit'], { state: note });
  }

  openAI() {
    this.router.navigate(['/edit'], { queryParams: { ai: 1 } });
  }
}
