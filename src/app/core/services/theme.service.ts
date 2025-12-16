import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private isBrowser: boolean;

  constructor(@Inject(PLATFORM_ID) private platformId: Object) {
    this.isBrowser = isPlatformBrowser(this.platformId);
  }

  applyTheme(theme: string) {
    if (!this.isBrowser) return;

    document.body.classList.remove(
      'dark-theme', 
      'amoled-theme', 
      'blue-theme',
      'purple-theme',
      'green-theme',
      'orange-theme',
      'dark-knight-theme'
    );

    if (theme === 'batman') {
      document.body.classList.add('dark-knight-theme');
    } else if (theme !== 'light') {
      document.body.classList.add(`${theme}-theme`);
    }

    localStorage.setItem('theme', theme);
  }

  loadSavedTheme() {
    if (!this.isBrowser) return 'batman';
    
    const theme = localStorage.getItem('theme') || 'batman';
    this.applyTheme(theme);
    return theme;
  }
}
