import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class AiService {
  private base = 'http://localhost:3001';
  private readonly isBrowser = typeof window !== 'undefined' && typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';

  constructor(private http: HttpClient) {}

  private headers() {
    if (!this.isBrowser) return {};
    const key = localStorage.getItem('apiAuthToken');
    return key ? { headers: { 'X-API-KEY': key } } : {};
  }

  summarize(text: string): Observable<any> {
    if (!this.isBrowser) return of({ summary: '' });
    return this.http.post<any>(`${this.base}/summarize`, { text }, this.headers());
  }

  suggestLinks(text: string): Observable<any> {
    if (!this.isBrowser) return of({ suggestions: [] });
    return this.http.post<any>(`${this.base}/ai-link-suggestions`, { text }, this.headers());
  }

  cluster(text: string): Observable<any> {
    if (!this.isBrowser) return of({ clusters: [] });
    return this.http.post<any>(`${this.base}/cluster`, { text }, this.headers());
  }

  autoTag(text: string): Observable<any> {
    if (!this.isBrowser) return of({ tags: [], category: '' });
    return this.http.post<any>(`${this.base}/api/ai/autotag`, { text }, this.headers());
  }

  embed(text: string): Observable<any> {
    if (!this.isBrowser) return of({ embedding: [] });
    return this.http.post<any>(`${this.base}/api/ai/embed`, { text }, this.headers());
  }

  clusterNotes(embeddings: number[][]): Observable<any> {
    if (!this.isBrowser) return of({ clusters: [] });
    return this.http.post<any>(`${this.base}/api/ai/cluster-notes`, { embeddings }, this.headers());
  }

  createReminder(text: string): Observable<any> {
    if (!this.isBrowser) return of({ reminder: null });
    return this.http.post<any>(`${this.base}/api/ai/reminder`, { text }, this.headers());
  }

  chat(note: string, messages: { role: string; text: string }[]): Observable<any> {
    if (!this.isBrowser) return of({ messages: [] });
    return this.http.post<any>(`${this.base}/api/ai/chat`, { note, messages }, this.headers());
  }
}
