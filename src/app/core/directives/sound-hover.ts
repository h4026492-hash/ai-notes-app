import { Directive, HostListener } from '@angular/core';
import { Sound } from '../services/sound';

@Directive({
  selector: '[soundHover]',
  standalone: true
})
export class SoundHover {

  constructor(private sound: Sound) { }

  @HostListener('mouseenter')
  onHover() {
    this.sound.hover();
  }

}
