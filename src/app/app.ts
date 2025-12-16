import { Component, signal, OnInit } from '@angular/core';
import { trigger, transition, style, animate } from '@angular/animations';
import { RouterOutlet, RouterModule, Router, NavigationEnd } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { CommonModule } from '@angular/common';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatOptionModule } from '@angular/material/core';
import { filter } from 'rxjs/operators';

import { ThemeService } from './core/services/theme.service';
import { AiPanel } from './core/ai-panel/ai-panel';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterModule,
    FormsModule,
    HttpClientModule,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatFormFieldModule,
    MatOptionModule,
    AiPanel,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  animations: [
    trigger('fadeIn', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(10px)' }),
        animate('300ms ease', style({ opacity: 1, transform: 'none' }))
      ])
    ])
  ]
})
export class App implements OnInit {
  protected readonly title = signal('ai-notes-app');
  pageTitle = signal('Dashboard');
  theme = 'light';
  isSidebarOpen = true;
  showAI = false;
  currentNote: any = null;

  constructor(private themeService: ThemeService, private router: Router) {}

  ngOnInit() {
    this.theme = this.themeService.loadSavedTheme();
    // API key not required for local backend
    // this.ensureApiToken();
    
    // Subscribe to router events after initialization
    if (this.router?.events) {
      this.router.events
        .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
        .subscribe((e) => this.syncPageTitle(e.urlAfterRedirects));
    }
  }

  private ensureApiToken() {
    try {
      if (typeof localStorage === 'undefined') return;
      const existing = localStorage.getItem('apiAuthToken');
      if (!existing) {
        const token = prompt('Enter API key (X-API-KEY) for the backend:');
        if (token) {
          localStorage.setItem('apiAuthToken', token);
        }
      }
    } catch (e) {
      // ignore storage issues
    }
  }

  toggleSidebar() {
    this.isSidebarOpen = !this.isSidebarOpen;
  }

  openAI() {
    this.showAI = true;
  }

  toggleAI() {
    this.showAI = !this.showAI;
  }

  changeTheme(t: string) {
    this.themeService.applyTheme(t);
  }

  private syncPageTitle(url: string) {
    const path = url.split('?')[0].split('#')[0];
    const segment = path === '/' ? 'dashboard' : path.replace(/^\//, '').split('/')[0];
    const labelMap: Record<string, string> = {
      dashboard: 'Dashboard',
      notes: 'Notes',
      edit: 'Editor',
      'note-by-title': 'Editor',
      calendar: 'Calendar',
      clusters: 'Clusters',
      'weekly-summary': 'Summary',
    };
    this.pageTitle.set(labelMap[segment] || 'Notes');
  }
}
