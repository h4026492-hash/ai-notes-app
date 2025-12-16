import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AiService } from '../services/ai';
import { AiLinkService } from '../services/ai-link.service';
import { NoteService } from '../services/note.service';
import { Router } from '@angular/router';
import { AiChat } from '../ai-chat/ai-chat';

@Component({
  selector: 'app-ai-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, AiChat],
  templateUrl: './ai-panel.html',
  styleUrls: ['./ai-panel.css']
})
export class AiPanel {
  @Input() note: any;
  @Output() close = new EventEmitter<void>();

  result = '';
  loading = false;
  inputText = '';

  constructor(private ai: AiService, private aiLink: AiLinkService, private notes: NoteService, private router: Router) {}

  summarize() {
    const text = this.note?.content || this.inputText;
    if (!text) {
      this.result = 'Add some content to summarize.';
      return;
    }
    this.loading = true;
    this.result = '';
    this.ai.summarize(text).subscribe({
      next: (res) => {
        this.result = res?.summary || 'No summary returned.';
        this.loading = false;
      },
      error: () => {
        this.result = 'AI summarize failed.';
        this.loading = false;
      }
    });
  }

  suggest() {
    this.loading = true;
    this.result = '';
    this.notes.getNotes().subscribe({
      next: (all) => {
        const current = this.note || { title: 'Untitled', content: this.inputText };
        this.aiLink.suggestLinks(current, all).subscribe({
          next: (res) => {
            const links = res?.suggestions || res?.links || [];
            this.result = links.length ? links.join('\n') : 'No suggestions found.';
            this.loading = false;
          },
          error: () => {
            this.result = 'Link suggestion failed.';
            this.loading = false;
          }
        });
      },
      error: () => {
        this.result = 'Could not load notes for suggestions.';
        this.loading = false;
      }
    });
  }

  cluster() {
    this.router.navigate(['/clusters']);
    this.result = 'Opening clusters...';
  }

  embed() {
    const text = this.note?.content || this.inputText;
    if (!text) {
      this.result = 'No content to embed.';
      return;
    }
    this.loading = true;
    this.result = '';
    this.ai.embed(text).subscribe({
      next: (res) => {
        const len = res?.embedding?.length || 0;
        this.result = `Embedding generated (${len} dims).`;
        this.loading = false;
      },
      error: () => {
        this.result = 'Embedding failed.';
        this.loading = false;
      }
    });
  }

  closePanel() {
    this.close.emit();
  }
}
