import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class UploadService {

  BASE_URL = 'http://localhost:3001';
  private readonly isBrowser = typeof window !== 'undefined' && typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';

  constructor(private http: HttpClient) {}

  private headers() {
    if (!this.isBrowser) return {};
    const key = localStorage.getItem('apiAuthToken');
    return key ? { headers: { 'X-API-KEY': key } } : {};
  }

  uploadFile(file: File) {
    if (!this.isBrowser) return of({ url: '', name: '' });
    const formData = new FormData();
    formData.append('file', file);

    return this.http.post<any>(`${this.BASE_URL}/upload`, formData, this.headers());
  }
}
