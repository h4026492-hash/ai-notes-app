import { Directive, HostListener } from '@angular/core';
import { Sound } from '../services/sound';

@Directive({
  selector: '[soundClick]',
  standalone: true
})
export class SoundClick {

  constructor(private sound: Sound) { }

  @HostListener('click')
  onClick() {
    this.sound.click();
  }

}
