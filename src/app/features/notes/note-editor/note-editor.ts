import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatOptionModule } from '@angular/material/core';
import { AiService } from '../../../core/services/ai';
import { NoteService } from '../../../core/services/note.service';
import { UploadService } from '../../../core/services/upload.service';
import { AiLinkService } from '../../../core/services/ai-link.service';
import { Router, ActivatedRoute } from '@angular/router';
import { slideRight } from '../../../core/animations/batman.animations';
import { Sound } from '../../../core/services/sound';
import { AiChat } from '../../../core/ai-chat/ai-chat';
import { Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

@Component({
  selector: 'app-note-editor',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatSelectModule,
    MatOptionModule,
    AiChat,
  ],
  templateUrl: './note-editor.html',
  styleUrls: ['./note-editor.css'],
  animations: [slideRight]
})
export class NoteEditor implements OnInit, OnDestroy {
  private readonly isBrowser = typeof window !== 'undefined';
  note: any = {};
  isEditMode = false;
  autoSaveTimer: any;
  backupTimer: any;
  tags = "";
  tasks: any[] = [];
  reminderDate: string | null = null;
  colors = ['#ffffff', '#fff5b1', '#a8d8ff', '#c3fadb', '#ffb3b3', '#d9b3ff'];
  color = '#ffffff';
  notebooks: string[] = ['General', 'Work', 'Personal', 'Projects'];
  notebook: string = 'General';
  attachments: any[] = [];
  parsedContent: string = '';
  backlinks: any[] = [];
  aiSuggestions: string[] = [];
  loadingAISuggestions = false;
  showAI = false;
  aiResult = '';
  aiLoading = false;
  aiReminderText = '';
  saveSubject = new Subject<void>();
  saveStatus = 'Saved';
  settings: any = { ui: { autoSave: true } };

  get tagList(): string[] {
    return (this.tags || '').split(',').map(t => t.trim()).filter(Boolean);
  }

  constructor(private ai: AiService, private notes: NoteService, private uploadService: UploadService, private aiLinkService: AiLinkService, private router: Router, private route: ActivatedRoute, private sound: Sound) {}

  ngOnInit() {
    this.loadSettings();
    
    this.saveSubject.pipe(
      debounceTime(1500)
    ).subscribe(() => {
      this.autoSave();
    });

    this.note = this.isBrowser ? (history.state || {}) : {};
    // Try to load by title from route parameter
    const titleParam = this.route.snapshot.paramMap.get('title');

    // show AI panel if query param present
    const showAIParam = this.route.snapshot.queryParamMap.get('ai');
    this.showAI = showAIParam === '1' || showAIParam === 'true';

    if (titleParam) {
      const decodedTitle = decodeURIComponent(titleParam);
      this.notes.getNotes().subscribe(list => {
        const found = list.find(n => n.title.toLowerCase() === decodedTitle.toLowerCase());
        if (found) {
          this.note = found;
          this.initializeEditor();
        } else {
          // Create new note with title from route
          this.note = { title: decodedTitle, content: '' };
          this.isEditMode = false;
        }
      });
      return;
    }

    // Load draft from localStorage when creating a new note
    if (!this.note || !this.note.id) {
      const backup = this.isBrowser ? localStorage.getItem('draft') : null;
      this.note = { title: '', content: '' };
      if (backup) {
        try {
          const draft = JSON.parse(backup);
          this.note.title = draft.title || '';
          this.note.content = draft.content || '';
        } catch (e) {
          // ignore invalid backup
        }
      }
    }

    this.initializeEditor();
  }

  loadSettings() {
    try {
      const saved = this.isBrowser ? localStorage.getItem('ai-notes-settings') : null;
      if (saved) {
        this.settings = JSON.parse(saved);
      }
    } catch (e) {
      // Default settings already set
    }
  }

  initializeEditor() {
    // Detect edit mode
    this.isEditMode = !!this.note && !!this.note.id;
    
    // Initialize tags array if not present
    if (!this.note.tags) {
      this.note.tags = [];
    }
    
    // Load tags if editing
    if (this.isEditMode && this.note.tags && Array.isArray(this.note.tags)) {
      this.tags = this.note.tags.join(', ');
    }
    // Load tasks if editing
    if (this.isEditMode && this.note.tasks && Array.isArray(this.note.tasks)) {
      this.tasks = this.note.tasks;
    }
    // Load reminder if editing
    if (this.isEditMode && this.note.reminder) {
      this.reminderDate = this.note.reminder;
    }
    // Load color if editing
    if (this.isEditMode && this.note.color) {
      this.color = this.note.color;
    }
    // Load notebook if editing
    if (this.isEditMode && this.note.notebook) {
      this.notebook = this.note.notebook;
    }
    // Load attachments if editing
    if (this.isEditMode && this.note.attachments) {
      this.attachments = [...this.note.attachments];
    }

    // Parse links in content
    this.parsedContent = this.parseLinks(this.note.content);

    // Load backlinks if editing
    if (this.isEditMode) {
      this.loadBacklinks();
    }

    // Auto-save to backend every 3 seconds (silent)
    this.autoSaveTimer = setInterval(() => {
      if (this.note && (this.note.title || this.note.content)) {
        this.save(true);
      }
    }, 3000);

    // Local draft backup every 2 seconds
    this.backupTimer = setInterval(() => {
      if (!this.isBrowser) return;
      try {
        localStorage.setItem('draft', JSON.stringify(this.note || {}));
      } catch (e) {
        // ignore storage errors
      }
    }, 2000);
  }

  ngOnDestroy() {
    if (this.autoSaveTimer) clearInterval(this.autoSaveTimer);
    if (this.backupTimer) clearInterval(this.backupTimer);
    this.saveSubject.complete();
  }

  delete() {
    if (!this.note?.id) {
      this.note = { title: '', content: '' };
      return;
    }

    this.notes.deleteNote(this.note.id).subscribe({
      next: () => {
        this.sound.success();
        if (this.isBrowser) { try { localStorage.removeItem('draft'); } catch (e) {} }
        this.router.navigate(['/notes']);
      },
      error: (err) => {
        console.error('Failed to delete note:', err);
        this.sound.error();
      }
    });
  }

  onContentChange() {
    if (!this.settings.ui.autoSave) return;
    this.parsedContent = this.parseLinks(this.note.content);
    this.saveStatus = 'Unsaved';
    this.saveSubject.next();
  }

  autoSave() {
    if (!this.note || !this.note.content) return;

    this.saveStatus = 'Saving...';
    this.save(true);
  }

  @HostListener('window:keydown', ['$event'])
  handleKeyboard(event: KeyboardEvent) {
    // Ctrl/Cmd + S → Save
    if ((event.ctrlKey || event.metaKey) && event.key === 's') {
      event.preventDefault();
      this.autoSave();
    }

    // Ctrl/Cmd + F → Focus search
    if ((event.ctrlKey || event.metaKey) && event.key === 'f') {
      event.preventDefault();
      this.openSearch();
    }

    // Ctrl/Cmd + K → Quick AI actions
    if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
      event.preventDefault();
      this.openQuickAI();
    }
  }

  openSearch() {
    console.log('Open search modal');
  }

  openQuickAI() {
    console.log('Open AI command palette');
  }

  addTag(event: any) {
    const value = event.target.value.trim();
    if (!value) return;

    if (!this.note.tags) {
      this.note.tags = [];
    }

    if (!this.note.tags.includes(value)) {
      this.note.tags.push(value);
      this.autoSave();
    }

    event.target.value = '';
    event.preventDefault();
  }

  removeTag(tag: string) {
    if (this.note.tags) {
      this.note.tags = this.note.tags.filter((t: string) => t !== tag);
      this.autoSave();
    }
  }

  save(silent = false) {
    const noteData = {
      title: this.note.title,
      content: this.note.content,
      tags: this.note.tags || [],
      pinned: this.note.pinned || false,
      color: this.color,
      tasks: this.tasks,
      reminder: this.reminderDate,
      notebook: this.notebook,
      attachments: this.attachments
    };

    if (this.note.id) {
      this.notes.updateNote(this.note.id, noteData.title, noteData.content, noteData.tags, noteData.pinned, noteData.color, noteData.tasks, noteData.reminder, noteData.notebook)
        .subscribe(() => {
          this.parsedContent = this.parseLinks(noteData.content);
          this.loadBacklinks();
          if (this.isBrowser) { try { localStorage.removeItem('draft'); } catch (e) {} }
          if (!silent) {
            this.sound.success();
            this.router.navigate(['/']);
          }
        });
    } else {
      this.notes.addNote(noteData.title, noteData.content, noteData.tags, noteData.pinned, noteData.color, noteData.tasks, noteData.reminder, noteData.notebook)
        .subscribe((res: any) => {
          this.note.id = res.id;
          this.parsedContent = this.parseLinks(noteData.content);
          this.loadBacklinks();
          if (this.isBrowser) { try { localStorage.removeItem('draft'); } catch (e) {} }
          if (!silent) {
            this.sound.success();
            this.router.navigate(['/']);
          }
        });
    }
  }

  summarize() {
    this.sound.aiScan();
    this.ai.summarize(this.note.content).subscribe({
      next: (res) => {
        console.log('AI Summary:', res.summary);
        if (res.summary) this.note.content = res.summary;
      },
      error: (err) => {
        console.error('AI summarize failed', err);
      }
    });
  }

  aiSummarize() {
    if (!this.note?.content) return;
    this.aiLoading = true;
    this.aiResult = '';
    this.sound.aiScan();
    this.ai.summarize(this.note.content).subscribe({
      next: (res) => {
        this.aiResult = res?.summary || 'No summary returned.';
        this.aiLoading = false;
      },
      error: (err) => {
        console.error('AI summarize failed', err);
        this.aiResult = 'Failed to summarize.';
        this.aiLoading = false;
      }
    });
  }

  aiSuggestLinks() {
    this.aiLoading = true;
    this.aiResult = '';
    this.sound.aiScan();
    this.notes.getNotes().subscribe({
      next: (all) => {
        this.aiLinkService.suggestLinks(this.note, all).subscribe({
          next: (res) => {
            const suggestions = res?.links || res?.suggestions || [];
            this.aiResult = suggestions.length ? suggestions.join('\n') : 'No suggestions found.';
            this.aiLoading = false;
          },
          error: (err) => {
            console.error('AI link suggestions failed', err);
            this.aiResult = 'Failed to fetch link suggestions.';
            this.aiLoading = false;
          }
        });
      },
      error: (err) => {
        console.error('Load notes failed for AI suggestions', err);
        this.aiResult = 'Failed to load notes for suggestions.';
        this.aiLoading = false;
      }
    });
  }

  aiCluster() {
    this.sound.aiScan();
    this.router.navigate(['/clusters']);
  }

  aiAutoTag() {
    if (!this.note?.content) return;
    this.aiLoading = true;
    this.aiResult = '';
    this.ai.autoTag(this.note.content).subscribe({
      next: (res) => {
        const aiTags = res?.tags || [];
        const category = res?.category || '';
        
        // Merge AI tags with existing manual tags
        if (!this.note.tags) {
          this.note.tags = [];
        }
        
        aiTags.forEach((tag: string) => {
          if (!this.note.tags.includes(tag)) {
            this.note.tags.push(tag);
          }
        });
        
        if (category) this.notebook = category;
        this.aiResult = aiTags.length ? `Added tags: ${aiTags.join(', ')}${category ? ' | Category: ' + category : ''}` : 'No tags found.';
        this.aiLoading = false;
        this.save(true);
      },
      error: (err) => {
        console.error('AI auto-tag failed', err);
        this.aiResult = 'Auto-tagging failed.';
        this.aiLoading = false;
      }
    });
  }

  aiReminder() {
    const text = this.aiReminderText || this.note?.title || 'Remind me about this note';
    this.aiLoading = true;
    this.aiResult = '';
    this.ai.createReminder(text).subscribe({
      next: (res) => {
        if (res?.dateTime) {
          this.reminderDate = res.dateTime;
          this.aiResult = `Reminder set for ${res.dateTime}`;
          this.save(true);
        } else {
          this.aiResult = 'Could not parse reminder time.';
        }
        this.aiLoading = false;
      },
      error: (err) => {
        console.error('AI reminder failed', err);
        this.aiResult = 'Reminder creation failed.';
        this.aiLoading = false;
      }
    });
  }

  toggleAI() {
    this.showAI = !this.showAI;
  }

  setColor(c: string) {
    this.color = c;
  }

  addTask() {
    this.tasks.push({ text: '', done: false });
  }

  removeTask(index: number) {
    this.tasks.splice(index, 1);
    this.save(true);
  }

  setReminder() {
    this.save(true);
  }

  createNotebook() {
    const name = prompt('Enter notebook name');
    if (name && !this.notebooks.includes(name)) {
      this.notebooks.push(name);
      this.notebook = name;
    }
  }

  onFileSelected(event: any) {
    const files = event.target.files;

    for (let i = 0; i < files.length; i++) {
      this.uploadService.uploadFile(files[i]).subscribe(res => {
        this.attachments.push({
          name: res.name,
          url: res.url
        });
        this.save(true);
      }, error => {
        console.error('File upload failed:', error);
      });
    }
  }

  parseLinks(text: string) {
    if (!text) return '';

    return text.replace(/\[\[(.*?)\]\]/g, (match, title) => {
      const encoded = encodeURIComponent(title.trim());
      return `<a href="/note-by-title/${encoded}" class="note-link" style="color:var(--accent-color); font-weight:bold; text-decoration:underline;">[[${title}]]</a>`;
    });
  }

  loadBacklinks() {
    this.notes.getNotes().subscribe(allNotes => {
      this.backlinks = allNotes.filter(n =>
        n.content && n.content.includes(`[[${this.note.title}]]`)
      );
    });
  }

  getAiLinkSuggestions() {
    this.loadingAISuggestions = true;
    this.sound.aiScan();

    this.notes.getNotes().subscribe(allNotes => {
      const others = allNotes.filter(n => n.id !== this.note.id);

      this.aiLinkService.suggestLinks(this.note, others).subscribe(
        (res: any) => {
          this.aiSuggestions = res.suggestions;
          this.loadingAISuggestions = false;
        },
        error => {
          console.error('AI link suggestion failed:', error);
          this.sound.error();
          this.loadingAISuggestions = false;
        }
      );
    });
  }

  insertLink(title: string) {
    const linkText = `[[${title}]]`;

    this.note.content = this.note.content
      ? this.note.content + '\n' + linkText
      : linkText;

    this.parsedContent = this.parseLinks(this.note.content);
    this.aiSuggestions = [];
    this.save(true);
  }
}
