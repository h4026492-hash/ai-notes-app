import { Component, EventEmitter, Output } from '@angular/core';
import { Sound } from '../../services/sound';

@Component({
  selector: 'app-bat-signal',
  imports: [],
  templateUrl: './bat-signal.html',
  styleUrl: './bat-signal.css',
})
export class BatSignal {

  @Output() triggered = new EventEmitter<void>();

  constructor(private sound: Sound) {}

  activate() {
    this.sound.success();
    this.triggered.emit();
  }
}
