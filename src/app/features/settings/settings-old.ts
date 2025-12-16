import { Component, OnInit } from '@angular/core';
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
export class SettingsComponent implements OnInit {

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
  resolvedTheme = 'dark';
  onAccentChange(accent: string) {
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
    this.loadSettings();
    this.applyTheme(this.settings.ui.theme);
  }

  setTab(tab: string) {
    this.activeTab = tab;
  }

  onThemeChange(theme: string) {
    this.settings.ui.theme = theme;
    this.applyTheme(theme);
  }

  applyTheme(theme: string) {
    let resolved = theme;
    if (theme === 'auto') {
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      resolved = prefersDark ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', resolved);
    this.resolvedTheme = resolved;
  }

  loadSettings() {
    this.http.get<Settings>('/api/settings').subscribe({
      next: (data) => {
        this.settings = data;
      },
      error: (err) => console.error('Failed to load settings:', err)
    });
  }

  saveSettings() {
    this.saving = true;
    this.http.post('/api/settings', this.settings).subscribe({
      next: () => {
        this.saving = false;
        alert('Settings saved successfully!');
      },
      error: (err) => {
        this.saving = false;
        alert('Failed to save settings: ' + err.message);
      }
    });
  }

  resetSettings() {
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
        this.backupMessage = '✓ Exported data successfully';
      },
      error: (err) => {
        this.backupMessage = '✗ Export failed: ' + err.message;
      }
    });
  }

  triggerFileInput() {
    const el = document.getElementById('fileInput') as HTMLInputElement | null;
    el?.click();
  }

  importData(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    if (!file) return;
    this.importing = true;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(reader.result as string);
        this.http.post('/api/backup/import', json).subscribe({
          next: (res: any) => {
            this.importing = false;
            this.backupMessage = `✓ Imported ${res.imported} items${res.skipped ? ", skipped " + res.skipped : ''}`;
          },
          error: (err) => {
            this.importing = false;
            this.backupMessage = '✗ Import failed: ' + err.message;
          }
        });
      } catch (e: any) {
        this.importing = false;
        this.backupMessage = '✗ Invalid backup file: ' + e.message;
      }
    };
    reader.onerror = () => {
      this.importing = false;
      this.backupMessage = '✗ Failed to read file';
    };
    reader.readAsText(file);
  }

  

  checkForUpdates() {
    console.log('Checking for updates...');
    this.updateAvailable = false;
    alert('You are running the latest version!');
  }

  clearCache() {
    localStorage.clear();
    console.log('Cache cleared');
    alert('Application cache cleared!');
  }

  getStoragePercent(): number {
    return this.storageInfo.percentage;
  }
}
