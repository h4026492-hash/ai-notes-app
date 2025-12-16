import { Component, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ThemeService } from '../../services/theme.service';
import { Sound } from '../../services/sound';
import { NoteService } from '../../services/note.service';
import { AiService } from '../../services/ai';
import { AiLinkService } from '../../services/ai-link.service';

interface Command {
  name: string;
  description: string;
  icon: string;
  category: string;
  action: () => void;
}

@Component({
  selector: 'app-command-palette',
  imports: [CommonModule, FormsModule],
  templateUrl: './command-palette.html',
  styleUrl: './command-palette.css',
})
export class CommandPalette {
  isOpen = false;
  searchQuery = '';
  commands: Command[] = [];
  filteredCommands: Command[] = [];
  selectedIndex = 0;
  commandHistory: string[] = [];
  historyIndex = -1;
  aiResult = '';
  aiLoading = false;
  showQuickActions = true;

  constructor(
    private router: Router,
    private themeService: ThemeService,
    private sound: Sound,
    private noteService: NoteService,
    private ai: AiService,
    private aiLink: AiLinkService
  ) {
    this.initializeCommands();
  }

  @HostListener('window:keydown', ['$event'])
  handleKeyDown(event: KeyboardEvent) {
    // Ctrl+K or Cmd+K to toggle
    if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
      event.preventDefault();
      this.toggle();
    }

    // Escape to close
    if (event.key === 'Escape' && this.isOpen) {
      this.close();
    }

    // Arrow navigation
    if (this.isOpen) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (this.filteredCommands.length > 0) {
          this.selectedIndex = Math.min(this.selectedIndex + 1, this.filteredCommands.length - 1);
        }
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (this.filteredCommands.length > 0) {
          this.selectedIndex = Math.max(this.selectedIndex - 1, 0);
        } else if (this.commandHistory.length > 0) {
          // Navigate command history when no filtered results
          this.historyIndex = this.historyIndex === -1 ? this.commandHistory.length - 1 : Math.max(0, this.historyIndex - 1);
          this.searchQuery = this.commandHistory[this.historyIndex];
          this.onSearchChange();
        }
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (this.filteredCommands.length > 0) {
          this.executeCommand(this.filteredCommands[this.selectedIndex]);
        } else if (this.searchQuery.trim()) {
          // Process as natural language command
          this.processNaturalLanguageCommand(this.searchQuery);
        }
      }
    }
  }

  initializeCommands() {
    // Base commands
    const baseCommands: Command[] = [
      // Navigation
      { name: 'Dashboard', description: 'Go to daily dashboard', icon: '📅', category: 'Navigation', action: () => this.router.navigate(['/dashboard']) },
      { name: 'Notes', description: 'View all notes', icon: '📝', category: 'Navigation', action: () => this.router.navigate(['/notes']) },
      { name: 'Calendar', description: 'Open calendar view', icon: '📆', category: 'Navigation', action: () => this.router.navigate(['/calendar']) },
      { name: 'Weekly Summary', description: 'View weekly summary', icon: '📊', category: 'Navigation', action: () => this.router.navigate(['/weekly-summary']) },
      { name: 'Clusters', description: 'View AI clusters', icon: '🔗', category: 'Navigation', action: () => this.router.navigate(['/clusters']) },
      
      // Actions
      { name: 'Create Note', description: 'Create a new note', icon: '✨', category: 'Actions', action: () => this.router.navigate(['/edit']) },
      { name: 'Search Notes', description: 'Search through all notes', icon: '🔍', category: 'Actions', action: () => this.router.navigate(['/notes']) },
      
      // AI Commands
      { name: 'Generate AI Summary', description: 'Summarize your latest note', icon: '🤖', category: 'AI', action: () => this.summarizeLatestNote() },
      { name: 'AI Link Suggestions', description: 'Get AI-powered link recommendations', icon: '🔮', category: 'AI', action: () => this.suggestLinksForLatest() },
      { name: 'Open AI Workspace', description: 'Jump into the AI editor', icon: '⚡', category: 'AI', action: () => { this.router.navigate(['/edit'], { queryParams: { ai: 1 } }); this.close(); } },
      { name: 'Refresh AI Clusters', description: 'Regenerate AI note clusters', icon: '🧩', category: 'AI', action: () => this.router.navigate(['/clusters']) },
      
      // Themes
      { name: 'Light Theme', description: 'Switch to light mode', icon: '☀️', category: 'Themes', action: () => this.themeService.applyTheme('light') },
      { name: 'Dark Theme', description: 'Switch to dark mode', icon: '🌙', category: 'Themes', action: () => this.themeService.applyTheme('dark') },
      { name: 'Batman Theme', description: 'Activate Dark Knight mode', icon: '🦇', category: 'Themes', action: () => this.themeService.applyTheme('batman') },
      { name: 'AMOLED Theme', description: 'Pure black theme', icon: '⚫', category: 'Themes', action: () => this.themeService.applyTheme('amoled') },
      { name: 'Blue Theme', description: 'Switch to blue theme', icon: '🔵', category: 'Themes', action: () => this.themeService.applyTheme('blue') },
      { name: 'Purple Theme', description: 'Switch to purple theme', icon: '🟣', category: 'Themes', action: () => this.themeService.applyTheme('purple') },
      { name: 'Green Theme', description: 'Switch to green theme', icon: '🟢', category: 'Themes', action: () => this.themeService.applyTheme('green') },
      { name: 'Orange Theme', description: 'Switch to orange theme', icon: '🟠', category: 'Themes', action: () => this.themeService.applyTheme('orange') },
      
      // System
      { name: 'Toggle Sound', description: 'Enable/disable sound effects', icon: '🔊', category: 'System', action: () => { this.sound.soundEnabled = !this.sound.soundEnabled; this.close(); } },
      { name: 'Stealth Mode', description: 'Toggle Batman stealth mode (silent)', icon: '🦇', category: 'System', action: () => { this.sound.soundEnabled = false; console.log('🦇 Stealth mode activated'); this.close(); } },
      { name: 'Diagnostics', description: 'Run system diagnostics', icon: '🔧', category: 'System', action: () => { console.log('🦇 System diagnostics running...'); this.close(); } },
    ];

    // Load dynamic note commands
    this.noteService.getNotes().subscribe({
      next: (notes) => {
        const noteCommands: Command[] = notes.map(note => ({
          name: `Open: ${note.title}`,
          description: note.content?.slice(0, 50) || 'No content',
          icon: '📄',
          category: 'Notes',
          action: () => {
            this.router.navigate(['/edit'], { state: note });
            this.close();
          }
        }));

        this.commands = [...baseCommands, ...noteCommands];
        this.filteredCommands = this.commands;
      },
      error: () => {
        this.commands = baseCommands;
        this.filteredCommands = this.commands;
      }
    });
  }

  toggle() {
    this.isOpen = !this.isOpen;
    if (this.isOpen) {
      this.sound.open();
      this.searchQuery = '';
      this.filteredCommands = this.commands;
      this.selectedIndex = 0;
      setTimeout(() => {
        if (typeof document !== 'undefined') {
          const input = document.querySelector('.command-input') as HTMLInputElement;
          input?.focus();
        }
      }, 100);
    } else {
      this.sound.click();
    }
  }

  open() {
    this.isOpen = true;
    this.sound.open();
    this.searchQuery = '';
    this.filteredCommands = this.commands;
    this.selectedIndex = 0;
    setTimeout(() => {
      if (typeof document !== 'undefined') {
        const input = document.querySelector('.command-input') as HTMLInputElement;
        input?.focus();
      }
    }, 100);
  }

  close() {
    this.isOpen = false;
    this.sound.click();
  }

  onSearchChange() {
    const query = this.searchQuery.toLowerCase();
    this.filteredCommands = this.commands.filter(cmd =>
      cmd.name.toLowerCase().includes(query) ||
      cmd.description.toLowerCase().includes(query) ||
      cmd.category.toLowerCase().includes(query)
    );
    this.selectedIndex = 0;
  }

  executeCommand(command: Command) {
    if (!command) return;
    this.sound.success();
    
    // Add to command history
    if (!this.commandHistory.includes(command.name)) {
      this.commandHistory.push(command.name);
      if (this.commandHistory.length > 20) {
        this.commandHistory.shift(); // Keep only last 20 commands
      }
    }
    this.historyIndex = -1;
    
    command.action();
    this.close();
  }

  selectCommand(index: number) {
    this.selectedIndex = index;
  }

  getCategories(): string[] {
    const categories = new Set(this.filteredCommands.map(cmd => cmd.category));
    return Array.from(categories);
  }

  getCommandsByCategory(category: string): Command[] {
    return this.filteredCommands.filter(cmd => cmd.category === category);
  }

  isSelected(command: Command): boolean {
    return this.filteredCommands[this.selectedIndex] === command;
  }

  getGlobalIndex(command: Command): number {
    return this.filteredCommands.indexOf(command);
  }

  private summarizeLatestNote() {
    this.aiLoading = true;
    this.aiResult = '';
    this.sound.aiScan();

    this.noteService.getNotes().subscribe({
      next: (notes) => {
        if (!notes.length) {
          this.aiResult = 'No notes to summarize yet.';
          this.aiLoading = false;
          return;
        }

        const sorted = [...notes].sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime());
        const note = sorted[0];

        this.ai.summarize(note.content || '').subscribe({
          next: (res) => {
            this.aiResult = res?.summary || 'No summary returned.';
            this.aiLoading = false;
          },
          error: () => {
            this.aiResult = 'AI summarize failed. Try again.';
            this.aiLoading = false;
          }
        });
      },
      error: () => {
        this.aiResult = 'Could not load notes for AI.';
        this.aiLoading = false;
      }
    });
  }

  private suggestLinksForLatest() {
    this.aiLoading = true;
    this.aiResult = '';
    this.sound.aiScan();

    this.noteService.getNotes().subscribe({
      next: (notes) => {
        if (!notes.length) {
          this.aiResult = 'No notes available for suggestions.';
          this.aiLoading = false;
          return;
        }

        const sorted = [...notes].sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime());
        const focus = sorted[0];
        const others = sorted.filter(n => n.id !== focus.id);

        this.aiLink.suggestLinks(focus, others).subscribe({
          next: (res: any) => {
            const links = res?.suggestions || res?.links || [];
            this.aiResult = links.length ? links.join('\n') : 'No link suggestions found.';
            this.aiLoading = false;
          },
          error: () => {
            this.aiResult = 'AI link suggestion failed.';
            this.aiLoading = false;
          }
        });
      },
      error: () => {
        this.aiResult = 'Could not load notes for AI.';
        this.aiLoading = false;
      }
    });
  }

  processNaturalLanguageCommand(text: string) {
    this.aiResult = `Processing: "${text}"...`;
    
    // Add to command history
    this.commandHistory.push(text);
    if (this.commandHistory.length > 20) {
      this.commandHistory.shift();
    }
    
    const lowerText = text.toLowerCase();
    
    // Simple pattern matching for common commands
    if (lowerText.includes('create') && lowerText.includes('note')) {
      const content = text.replace(/create.*note.*about/i, '').trim();
      this.router.navigate(['/edit'], { state: { content: content } });
      this.aiResult = `✅ Creating note: "${content}"`;
      setTimeout(() => this.close(), 1000);
    } else if (lowerText.includes('open') || lowerText.includes('find')) {
      this.router.navigate(['/notes']);
      this.aiResult = `✅ Opening notes search`;
      setTimeout(() => this.close(), 1000);
    } else if (lowerText.includes('dashboard')) {
      this.router.navigate(['/dashboard']);
      this.aiResult = `✅ Navigating to dashboard`;
      setTimeout(() => this.close(), 1000);
    } else if (lowerText.includes('cluster')) {
      this.router.navigate(['/clusters']);
      this.aiResult = `✅ Opening AI clusters`;
      setTimeout(() => this.close(), 1000);
    } else if (lowerText.includes('batman') || lowerText.includes('dark')) {
      this.themeService.applyTheme('batman');
      this.aiResult = `✅ Batman theme activated`;
      setTimeout(() => this.close(), 1000);
    } else if (lowerText.includes('light')) {
      this.themeService.applyTheme('light');
      this.aiResult = `✅ Light theme activated`;
      setTimeout(() => this.close(), 1000);
    } else {
      this.aiResult = `⚠️ Command not recognized. Try: "create note about X", "open dashboard", "change theme to batman"`;
    }
  }

  quickAction(route: string) {
    this.sound.click();
    this.router.navigate([route]);
    this.close();
  }

  clearAIResult() {
    this.aiResult = '';
    this.aiLoading = false;
  }
}
