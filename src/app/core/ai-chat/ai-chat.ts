import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AiService } from '../services/ai';
import { Sound } from '../services/sound';

interface ChatMessage {
  role: 'user' | 'ai';
  text: string;
}

@Component({
  selector: 'app-ai-chat',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ai-chat.html',
  styleUrls: ['./ai-chat.css']
})
export class AiChat {
  @Input() note: any;

  messages: ChatMessage[] = [];
  chatText = '';
  loading = false;

  constructor(private ai: AiService, private sound: Sound) {}

  sendChat() {
    const text = this.chatText.trim();
    if (!text) return;
    this.messages.push({ role: 'user', text });
    this.chatText = '';
    this.loading = true;
    this.sound.aiScan();

    const history = this.messages.map(m => ({ role: m.role, text: m.text }));
    this.ai.chat(this.note?.content || '', history).subscribe({
      next: (res) => {
        const reply = res?.reply || 'No reply.';
        this.messages.push({ role: 'ai', text: reply });
        this.loading = false;
      },
      error: (err) => {
        console.error('AI chat failed', err);
        this.messages.push({ role: 'ai', text: 'Chat failed.' });
        this.loading = false;
      }
    });
  }
}
