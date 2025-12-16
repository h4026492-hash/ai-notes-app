import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class Sound {
  soundEnabled = true;

  setSound(enabled: boolean) {
    this.soundEnabled = enabled;
  }

  private playSound(name: string, volume: number = 0.25) {
    if (!this.soundEnabled) return;
    const audio = new Audio(`assets/sounds/${name}.mp3`);
    audio.volume = volume;
    audio.play().catch(() => {});
  }

  hover() {
    this.playSound('hover', 0.15);
  }

  click() {
    this.playSound('click', 0.25);
  }

  open() {
    this.playSound('open', 0.20);
  }

  aiScan() {
    this.playSound('ai-scan', 0.30);
  }

  success() {
    this.playSound('success', 0.25);
  }

  error() {
    this.playSound('error', 0.25);
  }
}
