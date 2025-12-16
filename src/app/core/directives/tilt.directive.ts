import { Directive, ElementRef, HostListener } from '@angular/core';

@Directive({
  selector: '[appTilt]',
  standalone: true
})
export class TiltDirective {

  constructor(private el: ElementRef) {}

  @HostListener('mousemove', ['$event'])
  onMove(event: MouseEvent) {
    const card = this.el.nativeElement;
    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;

    // Apply 3D tilt effect based on mouse position
    card.style.transform = `perspective(1000px) rotateX(${-y * 8}deg) rotateY(${x * 8}deg)`;
  }

  @HostListener('mouseleave')
  onLeave() {
    // Reset tilt on mouse leave
    this.el.nativeElement.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg)';
  }
}
