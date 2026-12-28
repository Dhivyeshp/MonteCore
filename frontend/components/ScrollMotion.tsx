"use client";
import { useEffect } from 'react';

// Must match the media query around the scroll scenes in globals.css
const MOTION = '(prefers-reduced-motion: no-preference) and (scripting: enabled)';
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Drives the landing page animations. Each [data-scene] gets --p, its progress from 0 to 1:
 *   pin    the scene stays on screen while you scroll through its extra height
 *   enter  the scene moves from the bottom of the window to near the top
 * All movement is written in CSS from --p, so nothing here knows what a scene looks like.
 */
export default function ScrollMotion() {
  useEffect(() => {
    const media = window.matchMedia(MOTION);
    const scenes = [...document.querySelectorAll<HTMLElement>('[data-scene]')].map(el => ({ el, now: -1 }));
    const heroCopy = document.querySelector<HTMLElement>('.hero-copy');
    const phone = document.querySelector<HTMLElement>('.phone');
    let frame = 0;

    const target = (el: HTMLElement) => {
      const { top, height } = el.getBoundingClientRect();
      const view = window.innerHeight;
      return el.dataset.scene === 'pin' ? clamp(-top / (height - view)) : clamp((view - top) / (view * 0.85));
    };

    const tick = () => {
      frame = 0;
      let moving = false;
      for (const scene of scenes) {
        const goal = target(scene.el);
        // Glide towards the scroll position. The first frame jumps straight there.
        const next = scene.now < 0 || Math.abs(goal - scene.now) < 0.0005 ? goal : scene.now + (goal - scene.now) * 0.16;
        if (next !== scene.now) {
          scene.now = next;
          scene.el.style.setProperty('--p', next.toFixed(4));
          // Once the headline has flown past, stop it blocking the phone or taking focus
          if (heroCopy && scene.el.contains(heroCopy)) heroCopy.inert = next > 0.25;
        }
        if (next !== goal) moving = true;
      }
      if (moving) request();
    };
    const request = () => { if (!frame) frame = requestAnimationFrame(tick); };

    // Shrink the phone on short windows so all of it fits under the top bar
    const resize = () => {
      if (phone) phone.style.setProperty('--fit', Math.min(1, (window.innerHeight - 88) / phone.offsetHeight).toFixed(3));
      request();
    };

    // The phone leans towards the mouse
    const lean = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      phone?.style.setProperty('--lean-x', (e.clientX / window.innerWidth - 0.5).toFixed(3));
      phone?.style.setProperty('--lean-y', (e.clientY / window.innerHeight - 0.5).toFixed(3));
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      window.removeEventListener('scroll', request);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', lean);
      if (heroCopy) heroCopy.inert = false;
    };
    const start = () => {
      stop();
      if (!media.matches) return;
      window.addEventListener('scroll', request, { passive: true });
      window.addEventListener('resize', resize);
      window.addEventListener('pointermove', lean, { passive: true });
      for (const scene of scenes) scene.now = -1;
      resize();
    };

    start();
    media.addEventListener('change', start);
    return () => { stop(); media.removeEventListener('change', start); };
  }, []);

  return null;
}
