import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

@Component({
  selector: 'app-planner',
  imports: [CommonModule],
  templateUrl: './planner.html',
  styleUrl: './planner.css'
})
export class Planner implements OnInit {

  private readonly isBrowser = typeof window !== 'undefined';

  dailyNotes: any[] = [];
  weekly: any = {
    weekSummary: '',
    topics: [],
    todos: [],
    sentimentScore: 0
  };
  loading = true;
  error = '';

  constructor(
    private http: HttpClient,
    private router: Router
  ) {}

  ngOnInit() {
    if (!this.isBrowser) {
      this.loading = false;
      return;
    }
    this.loadDaily();
    this.loadWeekly();
  }

  loadDaily() {
    if (!this.isBrowser) return;
    this.http.get<any>('http://localhost:3001/api/planner/daily').subscribe({
      next: (res) => {
        this.dailyNotes = res.notes || [];
      },
      error: (err) => {
        console.error('Failed to load daily notes:', err);
        this.error = 'Failed to load daily notes';
      }
    });
  }

  loadWeekly() {
    if (!this.isBrowser) return;
    this.http.get<any>('http://localhost:3001/api/planner/weekly').subscribe({
      next: (res) => {
        this.weekly = res;
        this.loading = false;
      },
      error: (err) => {
        console.error('Failed to load weekly digest:', err);
        this.error = 'Failed to load weekly digest';
        this.loading = false;
      }
    });
  }

  openNote(note: any) {
    this.router.navigate(['/edit'], { state: note });
  }

  getSentimentLabel(): string {
    if (this.weekly.sentimentScore === 1) return 'Positive';
    if (this.weekly.sentimentScore === -1) return 'Negative';
    return 'Neutral';
  }

  getSentimentEmoji(): string {
    if (this.weekly.sentimentScore === 1) return '😊';
    if (this.weekly.sentimentScore === -1) return '😔';
    return '😐';
  }
}
