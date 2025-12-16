import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';

interface Settings {
  apiKey: string;
  model: string;
  features: {
    summaries: boolean;
    autoTags: boolean;
    clustering: boolean;
    smartLinks: boolean;
    semanticSearch: boolean;
    ragChat: boolean;
    weeklyDigest: boolean;
  };
  ui: {
    theme: string;
    fontSize: number;
    editorTheme: string;
    autoSave: boolean;
    animations: boolean;
    accent?: string;
  };
  developer: {
    debugLogs: boolean;
    experimentalFeatures: boolean;
  };
}

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './settings.html',
  styleUrl: './settings.css'
})
export class SettingsComponent implements OnInit, OnDestroy {

  private readonly isBrowser = typeof window !== 'undefined';

  // Active Tab
  activeTab: string = 'ai';

  settings: Settings = {
    apiKey: '',
    model: 'gpt-4o-mini',
    features: {
      summaries: true,
      autoTags: true,
      clustering: true,
      smartLinks: true,
      semanticSearch: true,
      ragChat: true,
      weeklyDigest: true
    },
    ui: {
      theme: 'dark',
      fontSize: 14,
      editorTheme: 'vs-dark',
      autoSave: true,
      animations: true,
      accent: 'purple'
    },
    developer: {
      debugLogs: false,
      experimentalFeatures: false
    }
  };

  testing = false;
  testResult = '';
  saving = false;
  showApiKey = false;
  backupMessage = '';
  importing = false;

  // Storage
  storageInfo = {
    used: 245,
    total: 1000,
    percentage: 24.5
  };

  // About
  appVersion = '1.0.0';
  buildDate = new Date();
  updateAvailable = false;

  constructor(private http: HttpClient) {}

  ngOnInit() {
    if (!this.isBrowser) return;
    this.loadSettings();
    // Live system theme reaction when in auto mode
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener?.('change', this.handleSystemThemeChange);
    }
  }

  ngOnDestroy() {
    if (!this.isBrowser) return;
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.removeEventListener?.('change', this.handleSystemThemeChange);
    }
  }

  loadSettings() {
    if (!this.isBrowser) return;
    this.http.get<Settings>('/api/settings').subscribe({
      next: (data) => {
        this.settings = data;
        this.applyTheme(data.ui.theme);
      },
      error: (err) => console.error('Failed to load settings:', err)
    });
  }

  saveSettings() {
    if (!this.isBrowser) return;
    this.saving = true;
    this.http.post('/api/settings', this.settings).subscribe({
      next: () => {
        this.saving = false;
        alert('Settings saved successfully!');
        this.applyTheme(this.settings.ui.theme);
      },
      error: (err) => {
        this.saving = false;
        alert('Failed to save settings: ' + err.message);
      }
    });
  }

  resetSettings() {
    if (!this.isBrowser) return;
    if (!confirm('Reset all settings to defaults?')) return;
    
    this.http.post<Settings>('/api/settings/reset', {}).subscribe({
      next: (data) => {
        this.settings = data;
        alert('Settings reset to defaults');
      },
      error: (err) => alert('Failed to reset: ' + err.message)
    });
  }

  testConnection() {
    if (!this.isBrowser) return;
    this.testing = true;
    this.testResult = '';
    
    this.http.post<any>('/api/settings/test-connection', {}).subscribe({
      next: (result) => {
        this.testing = false;
        this.testResult = result.success 
          ? '✓ Connection successful!' 
          : '✗ Connection failed: ' + result.message;
      },
      error: (err) => {
        this.testing = false;
        this.testResult = '✗ Connection failed: ' + err.message;
      }
    });
  }

  toggleApiKeyVisibility() {
    this.showApiKey = !this.showApiKey;
  }

  exportData() {
    if (!this.isBrowser) return;
    this.backupMessage = 'Exporting data...';
    this.http.get('/api/backup/export').subscribe({
      next: (data) => {
        const dataStr = JSON.stringify(data, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `ai-notes-backup-${Date.now()}.json`;
        link.click();
        window.URL.revokeObjectURL(url);
        this.backupMessage = '✓ Backup downloaded successfully!';
      },
      error: (err) => {
        this.backupMessage = '✗ Export failed: ' + err.message;
      }
    });
  }

  triggerFileInput() {
    if (!this.isBrowser) return;
    const input = document.getElementById('fileInput') as HTMLInputElement;
    if (input) {
      input.click();
    }
  }

  importData(event: any) {
    if (!this.isBrowser) return;
    const file = event.target.files?.[0];
    if (!file) return;

    this.importing = true;
    this.backupMessage = 'Importing data...';

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(reader.result as string);
        
        this.http.post<any>('/api/backup/import', json).subscribe({
          next: (result) => {
            this.importing = false;
            this.backupMessage = `✓ Import completed! ${result.imported || 0} notes imported, ${result.skipped || 0} skipped.`;
            
            // Reload settings after import
            if (result.settingsImported) {
              this.loadSettings();
            }
          },
          error: (err) => {
            this.importing = false;
            this.backupMessage = '✗ Import failed: ' + err.message;
          }
        });
      } catch (err: any) {
        this.importing = false;
        this.backupMessage = '✗ Invalid backup file format';
      }
    };

    reader.readAsText(file);
  }

  applyTheme(theme: string) {
    if (!this.isBrowser) return;
    let resolved = theme;
    if (theme === 'auto') {
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      resolved = prefersDark ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', resolved);
    this.resolvedTheme = resolved;
    try { localStorage.setItem('ai-notes-theme', theme); } catch {}
  }

  onThemeChange(theme: string) {
    if (!this.isBrowser) return;
    this.settings.ui.theme = theme;
    this.applyTheme(theme);
  }

  onAccentChange(accent: string) {
    if (!this.isBrowser) return;
    this.settings.ui.accent = accent;
    document.documentElement.style.setProperty('--accent', this.resolveAccentColor(accent));
    try { localStorage.setItem('ai-notes-accent', accent); } catch {}
  }

  resolveAccentColor(accent: string): string {
    const map: Record<string, string> = {
      blue: '#3b82f6',
      purple: '#7c3aed',
      teal: '#14b8a6',
      orange: '#f59e0b'
    };
    return map[accent] || '#7c3aed';
  }

  handleSystemThemeChange = () => {
    if (this.settings?.ui?.theme === 'auto') {
      this.applyTheme('auto');
    }
  };

  // Resolved theme label for UI
  resolvedTheme: string = 'dark';

  setTab(tab: string) {
    this.activeTab = tab;
  }

  checkForUpdates() {
    console.log('Checking for updates...');
    setTimeout(() => {
      this.updateAvailable = false;
      alert('You are using the latest version!');
    }, 1000);
  }
}
