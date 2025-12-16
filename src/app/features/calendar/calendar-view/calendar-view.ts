import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { NoteService } from '../../../core/services/note.service';

@Component({
  selector: 'app-calendar-view',
  standalone: true,
  imports: [CommonModule, MatToolbarModule, MatButtonModule, MatCardModule],
  templateUrl: './calendar-view.html',
  styleUrl: './calendar-view.css',
})
export class CalendarView implements OnInit {

  dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  currentMonth = new Date().getMonth();
  currentYear = new Date().getFullYear();
  daysInMonth: any[] = [];
  notes: any[] = [];

  selectedDay: any = null;

  constructor(private notesService: NoteService) {}

  ngOnInit() {
    this.notesService.getNotes().subscribe(data => {
      this.notes = data;
      this.generateCalendar();
    });
  }

  generateCalendar() {
    this.daysInMonth = [];
    const firstDay = new Date(this.currentYear, this.currentMonth, 1).getDay();
    const numDays = new Date(this.currentYear, this.currentMonth + 1, 0).getDate();

    // pad empty cells before first of month
    for (let i = 0; i < firstDay; i++) {
      this.daysInMonth.push({ empty: true });
    }

    // create day entries
    for (let d = 1; d <= numDays; d++) {
      const dateObj = new Date(this.currentYear, this.currentMonth, d);
      const fullDate = dateObj.toDateString();

      const notesForDay = this.notes.filter((n: any) => new Date(parseInt(n.id)).toDateString() === fullDate);
      const tasksForDay = this.notes.flatMap((n: any) => (n.tasks || []).map((t: any) => ({ ...t, noteTitle: n.title, noteId: n.id }))).filter((t: any) => !t.done);

      this.daysInMonth.push({
        date: d,
        fullDate,
        notes: notesForDay,
        tasks: tasksForDay
      });
    }
  }

  isToday(day: any) {
    const today = new Date();
    return (
      !day.empty &&
      day.date === today.getDate() &&
      this.currentMonth === today.getMonth() &&
      this.currentYear === today.getFullYear()
    );
  }

  selectDay(day: any) {
    if (!day.empty) this.selectedDay = day;
  }

  nextMonth() {
    this.currentMonth++;
    if (this.currentMonth > 11) {
      this.currentMonth = 0;
      this.currentYear++;
    }
    this.generateCalendar();
  }

  prevMonth() {
    this.currentMonth--;
    if (this.currentMonth < 0) {
      this.currentMonth = 11;
      this.currentYear--;
    }
    this.generateCalendar();
  }
}
