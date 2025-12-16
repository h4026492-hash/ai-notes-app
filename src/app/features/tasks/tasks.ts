import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NoteService } from '../../core/services/note.service';

@Component({
  selector: 'app-tasks',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './tasks.html',
  styleUrl: './tasks.css'
})
export class TasksComponent implements OnInit {
  
  allTasks: any[] = [];
  filteredTasks: any[] = [];
  activeFilter: 'all' | 'pending' | 'completed' = 'all';
  searchQuery: string = '';
  newTaskText: string = '';
  loading = true;
  
  // Stats
  totalTasks: number = 0;
  completedCount: number = 0;
  pendingCount: number = 0;
  completionRate: number = 0;

  constructor(private noteService: NoteService) {}

  ngOnInit() {
    this.loadTasks();
  }

  loadTasks() {
    this.noteService.getNotes().subscribe({
      next: (notes) => {
      this.allTasks = notes
        .flatMap((note: any) => 
          (note.tasks || []).map((task: any) => ({
            ...task,
            noteId: note.id,
            noteTitle: note.title,
            createdAt: note.createdAt || new Date().toISOString(),
            dueDate: task.dueDate || null,
            priority: task.priority || 'medium'
          }))
        )
        .sort((a: any, b: any) => {
          // Sort by: priority (high first), then due date, then by creation
          const priorityOrder = { high: 0, medium: 1, low: 2 };
          const aPriority = priorityOrder[a.priority as keyof typeof priorityOrder] || 1;
          const bPriority = priorityOrder[b.priority as keyof typeof priorityOrder] || 1;
          
          if (aPriority !== bPriority) return aPriority - bPriority;
          
          if (a.dueDate && b.dueDate) {
            return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
          }
          return 0;
        });

      this.updateStats();
      this.applyFilters();
      this.loading = false;
    },
    error: () => {
      this.allTasks = [];
      this.filteredTasks = [];
      this.loading = false;
    }
  });
  }

  updateStats() {
    this.totalTasks = this.allTasks.length;
    this.completedCount = this.allTasks.filter(t => t.done).length;
    this.pendingCount = this.totalTasks - this.completedCount;
    this.completionRate = this.totalTasks > 0 
      ? Math.round((this.completedCount / this.totalTasks) * 100) 
      : 0;
  }

  applyFilters() {
    let filtered = [...this.allTasks];

    // Filter by status
    if (this.activeFilter === 'completed') {
      filtered = filtered.filter(t => t.done);
    } else if (this.activeFilter === 'pending') {
      filtered = filtered.filter(t => !t.done);
    }

    // Filter by search
    if (this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase();
      filtered = filtered.filter(t => 
        t.text.toLowerCase().includes(q) || 
        t.noteTitle.toLowerCase().includes(q)
      );
    }

    this.filteredTasks = filtered;
  }

  toggleTask(task: any, index: number) {
    task.done = !task.done;
    this.updateStats();
    this.applyFilters();
    // In a real app, you'd save this to the backend
  }

  onSearch(query: string) {
    this.searchQuery = query;
    this.applyFilters();
  }

  setFilter(filter: 'all' | 'pending' | 'completed') {
    this.activeFilter = filter;
    this.applyFilters();
  }

  getPriorityClass(priority: string): string {
    return `priority-${priority || 'medium'}`;
  }

  addNewTask() {
    if (this.newTaskText.trim()) {
      const newTask = {
        text: this.newTaskText,
        done: false,
        priority: 'medium',
        dueDate: null,
        noteId: null,
        noteTitle: 'Inbox',
        createdAt: new Date().toISOString()
      };
      this.allTasks.unshift(newTask);
      this.newTaskText = '';
      this.updateStats();
      this.applyFilters();
    }
  }

  deleteTask(index: number) {
    this.filteredTasks.splice(index, 1);
    this.allTasks = this.allTasks.filter(t => t !== this.filteredTasks[index]);
    this.updateStats();
  }

  goToNote(noteId: string) {
    // Navigate to note editor (will be implemented with Router)
    console.log('Navigate to note:', noteId);
  }
}
