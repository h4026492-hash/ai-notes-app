import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class NoteService {
  BASE_URL = 'http://localhost:3001';
  private readonly isBrowser = typeof window !== 'undefined' && typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';

  constructor(private http: HttpClient) {}

  private headers() {
    if (!this.isBrowser) return {};
    const key = localStorage.getItem('apiAuthToken');
    return key ? { headers: { 'X-API-KEY': key } } : {};
  }

  getNotes(): Observable<any[]> {
    if (!this.isBrowser) return of([]);
    return this.http.get<any[]>(`${this.BASE_URL}/notes`, this.headers());
  }

  addNote(title: string, content: string, tags: string[] = [], pinned: boolean = false, color: string = '#ffffff', tasks: any[] = [], reminder: string | null = null, notebook: string = 'General') {
    if (!this.isBrowser) return of({});
    return this.http.post(`${this.BASE_URL}/notes`, { title, content, tags, pinned, color, tasks, reminder, notebook }, this.headers());
  }

  updateNote(id: string, title: string, content: string, tags: string[] = [], pinned: boolean = false, color: string = '#ffffff', tasks: any[] = [], reminder: string | null = null, notebook: string = 'General') {
    if (!this.isBrowser) return of({});
    return this.http.put(`${this.BASE_URL}/notes/${id}`, { title, content, tags, pinned, color, tasks, reminder, notebook }, this.headers());
  }

  deleteNote(id: string) {
    if (!this.isBrowser) return of({});
    return this.http.delete(`${this.BASE_URL}/notes/${id}`, this.headers());
  }
}
