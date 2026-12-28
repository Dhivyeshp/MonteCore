"use client";
import { useEffect } from 'react';

// Must match the media query around the scroll scenes in globals.css
const MOTION = '(prefers-reduced-motion: no-preference) and (scripting: enabled)';
const clamp = (v: number) => Math.min(1, Math.max(0, v));

type Stop = { at: number; p: number };

/** '0:0 .4:.5 .6:.5 1:1' means: reach .5 at 40% of the scroll, hold it until 60%, then finish. */
const readTrack = (track = '0:0 1:1'): Stop[] =>
  track.split(' ').map(stop => { const [at, p] = stop.split(':').map(Number); return { at, p }; });

/** Progress along a track. Slows down into a hold and speeds up out of one, so scenes catch and release. */
function follow(track: Stop[], at: number) {
  const i = Math.max(1, track.findIndex(stop => stop.at >= at));
  const [a, b] = [track[i - 1], track[i]];
  if (a.p === b.p) return a.p;
  const t = (at - a.at) / (b.at - a.at);
  const afterHold = i > 1 && track[i - 2].p === a.p;
  const beforeHold = i < track.length - 1 && track[i + 1].p === b.p;
  const eased = afterHold && beforeHold ? t * t * (3 - 2 * t) : afterHold ? t * t : beforeHold ? t * (2 - t) : t;
  return a.p + (b.p - a.p) * eased;
}

/**
 * Drives the landing page animations. Each [data-scene] gets --p, its progress from 0 to 1:
 *   pin    the scene stays on screen while you scroll through its extra height,
 *          pausing wherever its data-track says to hold
 *   enter  the scene moves from the bottom of the window to near the top
 * All movement is written in CSS from --p, so nothing here knows what a scene looks like.
 */
export default function ScrollMotion() {
  useEffect(() => {
    const media = window.matchMedia(MOTION);
    const scenes = [...document.querySelectorAll<HTMLElement>('[data-scene]')].map(el => ({ el, now: -1, track: readTrack(el.dataset.track) }));
    const heroCopy = document.querySelector<HTMLElement>('.hero-copy');
    const phone = document.querySelector<HTMLElement>('.phone');
    let frame = 0;
    let last = 0;

    const target = (el: HTMLElement, track: Stop[]) => {
      const { top, height } = el.getBoundingClientRect();
      const view = window.innerHeight;
      return el.dataset.scene === 'pin' ? follow(track, clamp(-top / (height - view))) : clamp((view - top) / (view * 0.85));
    };

    const tick = (time: number) => {
      frame = 0;
      // Same glide speed on 60 Hz and 120 Hz screens. The cap covers the first frame after a rest.
      const glide = 1 - Math.exp(-Math.min(time - last, 34) / 120);
      last = time;
      let moving = false;
      for (const scene of scenes) {
        const goal = target(scene.el, scene.track);
        // Glide towards the scroll position. The first frame jumps straight there.
        const next = scene.now < 0 || Math.abs(goal - scene.now) < 0.0005 ? goal : scene.now + (goal - scene.now) * glide;
        if (next !== scene.now) {
          scene.now = next;
          scene.el.style.setProperty('--p', next.toFixed(4));
          // Once the headline has flown past, stop it blocking the phone or taking focus
          if (heroCopy && scene.el.contains(heroCopy)) heroCopy.inert = next > 0.18;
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
