import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NoteService } from '../../../core/services/note.service';
import { AiService } from '../../../core/services/ai';
import { slideLeft } from '../../../core/animations/batman.animations';
import { Sound } from '../../../core/services/sound';

@Component({
  selector: 'app-note-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './note-list.html',
  styleUrls: ['./note-list.css'],
  animations: [slideLeft]
})
export class NoteList implements OnInit {
  notes: any[] = [];
  filteredNotes: any[] = [];
  search = '';
  activeFilter: 'all' | 'recent' | 'favorites' = 'all';
  selectedTag = '';
  errorMessage = '';
  loading = true;
  aiLoadingId: string | null = null;
  aiSnippets: Record<string, string> = {};

  constructor(private router: Router, private noteService: NoteService, private sound: Sound, private ai: AiService) {}

  ngOnInit() {
    this.loadNotes();
  }

  loadNotes() {
    this.noteService.getNotes().subscribe({
      next: (data) => {
        this.notes = data || [];
        this.errorMessage = '';
        this.filteredNotes = [...this.notes];
        this.loading = false;
      },
      error: (err) => {
        console.error('Failed to load notes:', err);
        this.errorMessage = 'Failed to connect to backend. Make sure the backend is running on http://localhost:5000';
        this.notes = [];
        this.filteredNotes = [];
        this.loading = false;
      }
    });
  }

  createNote(): void {
    this.router.navigate(['/edit']);
  }

  edit(note: any) {
    this.sound.open();
    this.router.navigate(['/edit'], { state: note });
  }

  open(note: any) {
    this.edit(note);
  }

  runAi(note: any, event: MouseEvent) {
    event.stopPropagation();
    if (!note?.content) return;
    this.aiLoadingId = note.id;
    this.aiSnippets[note.id] = '';
    this.sound.aiScan();

    this.ai.summarize(note.content).subscribe({
      next: (res) => {
        const summary = res?.summary || '';
        this.aiSnippets[note.id] = summary ? summary.slice(0, 240) : 'No summary returned.';
        this.aiLoadingId = null;
      },
      error: (err) => {
        console.error('AI summarize failed', err);
        this.aiSnippets[note.id] = 'AI failed on this note.';
        this.aiLoadingId = null;
      }
    });
  }

  delete(id: string) {
    this.noteService.deleteNote(id).subscribe({
      next: () => {
        this.sound.success();
        this.notes = this.notes.filter(n => n.id !== id);
        this.applyFilter();
      },
      error: (err) => {
        this.sound.error();
        console.error('Failed to delete note:', err);
        alert('Failed to delete note');
      }
    });
  }

  onSearch() {
    this.applyFilter();
  }

  setFilter(filter: 'all' | 'recent' | 'favorites') {
    this.activeFilter = filter;
    this.applyFilter();
  }

  get allTags(): string[] {
    const tagSet = new Set<string>();
    this.notes.forEach(note => {
      if (note.tags && Array.isArray(note.tags)) {
        note.tags.forEach((tag: string) => tagSet.add(tag));
      }
    });
    return Array.from(tagSet).sort();
  }

  filterByTag(tag: string) {
    this.selectedTag = this.selectedTag === tag ? '' : tag;
    this.applyFilter();
  }

  private applyFilter() {
    const q = this.search.trim().toLowerCase();
    let base = this.notes;

    // search
    if (q) {
      base = base.filter((n) =>
        (n.title || '').toLowerCase().includes(q) || (n.content || '').toLowerCase().includes(q)
      );
    }

    // tag filter
    if (this.selectedTag) {
      base = base.filter((n) => n.tags && n.tags.includes(this.selectedTag));
    }

    // filter mode
    if (this.activeFilter === 'recent') {
      base = [...base].sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime());
    } else if (this.activeFilter === 'favorites') {
      base = base.filter((n) => !!n.favorite || !!n.pinned);
    }

    this.filteredNotes = base;
  }
}