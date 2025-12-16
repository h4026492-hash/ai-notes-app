import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class WeeklyService {

  BASE_URL = 'http://localhost:3001';
  private readonly isBrowser = typeof window !== 'undefined' && typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';

  constructor(private http: HttpClient) {}

  private headers() {
    if (!this.isBrowser) return {};
    const key = localStorage.getItem('apiAuthToken');
    return key ? { headers: { 'X-API-KEY': key } } : {};
  }

  getWeeklySummary(notes: any[]) {
    if (!this.isBrowser) return of({ summary: '' });
    return this.http.post<any>(`${this.BASE_URL}/weekly-summary`, { notes }, this.headers());
  }
}
