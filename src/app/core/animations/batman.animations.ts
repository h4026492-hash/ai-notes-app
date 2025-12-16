import { trigger, transition, style, animate } from '@angular/animations';

// Slide in from left - for note list entry
export const slideLeft = trigger('slideLeft', [
  transition(':enter', [
    style({ transform: 'translateX(-40px)', opacity: 0 }),
    animate('300ms ease-out', style({ transform: 'translateX(0)', opacity: 1 }))
  ])
]);

// Slide in from right - for note editor entry with neon glow
export const slideRight = trigger('slideRight', [
  transition(':enter', [
    style({ transform: 'translateX(40px)', opacity: 0 }),
    animate('300ms ease-out', style({ transform: 'translateX(0)', opacity: 1 }))
  ])
]);

// Fade in with upward movement - for dashboard tactical reveal
export const fadeUp = trigger('fadeUp', [
  transition(':enter', [
    style({ opacity: 0, transform: 'translateY(20px)' }),
    animate('350ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
  ])
]);

// Zoom in - for AI cluster panel tactical appearance
export const zoomPanel = trigger('zoomPanel', [
  transition(':enter', [
    style({ transform: 'scale(0.92)', opacity: 0 }),
    animate('250ms ease-out', style({ transform: 'scale(1)', opacity: 1 }))
  ])
]);

// Notebook switch with directional animation
export const notebookSwitch = trigger('notebookSwitch', [
  transition(':increment', [
    style({ opacity: 0, transform: 'translateX(15px)' }),
    animate('250ms ease-out', style({ opacity: 1, transform: 'translateX(0)' }))
  ]),
  transition(':decrement', [
    style({ opacity: 0, transform: 'translateX(-15px)' }),
    animate('250ms ease-out', style({ opacity: 1, transform: 'translateX(0)' }))
  ])
]);

// Stagger animation for list items
export const staggerList = trigger('staggerList', [
  transition('* <=> *', [
    style({ opacity: 0, transform: 'translateY(10px)' }),
    animate('200ms 100ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
  ])
]);
