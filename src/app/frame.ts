/**
 * The page around the screen: the issue rail's state, the issue line, the
 * per-viewer controls legend, the start hint, the on-screen keypad for the
 * keyboard-only issues, About, frame styles, mute and full screen.
 */
import { music } from './music.js';

export type Engine = 'plasma' | 'moire' | 'early' | 'old' | 'later';

const ENGINE_NAMES: Record<Engine, string> = {
  plasma: 'demo program (plasma)',
  moire: 'demo program (moiré)',
  early: 'earliest viewer',
  old: 'older viewer',
  later: 'later viewer',
};

/** Release dates (from each issue's notice screen or own text) and disk counts. */
const ISSUE_INFO: Record<number, { date: string; disks: number; separate?: boolean }> = {
  1: { date: 'June 1991', disks: 1 }, 2: { date: 'July 1991', disks: 1 }, 3: { date: 'August 1991', disks: 1 }, 4: { date: 'September 1991', disks: 1 },
  5: { date: '1991', disks: 1 }, 6: { date: '1991', disks: 1 }, 7: { date: 'December 1991', disks: 1 },
  8: { date: '1992', disks: 1 }, 9: { date: '4 April 1992', disks: 2, separate: true }, 10: { date: '30 June 1992', disks: 3, separate: true },
  11: { date: '8 August 1992', disks: 2 }, 12: { date: '5 October 1992', disks: 3 }, 13: { date: '5 December 1992', disks: 3 },
  14: { date: '25 February 1993', disks: 3 }, 15: { date: '9 May 1993', disks: 3 }, 16: { date: '27 July 1993', disks: 3 },
  17: { date: '9 October 1993', disks: 3 }, 18: { date: '12 December 1993', disks: 3 }, 19: { date: '12 April 1994', disks: 3 },
  20: { date: '10 October 1994', disks: 2 }, 21: { date: '22 April 1995', disks: 2 },
};

const LEGENDS: Record<Engine, string> = {
  plasma: 'Right mouse button: next page · Left: previous page · Both: quit. Also → and ←, and Esc to quit. On touch screens, tap the right or left half.',
  moire: 'Right mouse button: next page · Left: previous page · Both: quit. Also → and ←, and Esc to quit. On touch screens, tap the right or left half.',
  early: 'Type an article number (two digits) and press Return · ↑ ↓ choose · ← → pages (or the mouse buttons) · Del index · G go to page · A–D figures · hold R for hidden text · H or F1 help · F filter · Esc password (issues 6–7).',
  old: 'Click an index line · ← → pages · ↑ ↓ choose, Return opens · type a number and Return · the panel buttons and pad · F1/Del index · F2/H help · F3/P print · F4/S save · F5/M music · F6/C colour · F7/F8 first/last page · F9/G go to page · F10/Q quit. Right-click the pad or page edges for first/last page; on touch, long-press is the right button.',
  later: 'Click an index line · ← → pages · ↑ ↓ choose, Return opens · type a number and Return · Del index · Help/H help · F4/O output · F5/M music · F6/C colour · F7/F8 first/last page · F9/G go to page · F10/Q quit · / search · Tab other panel. Right-click arrows or page edges for first/last page; on touch, long-press is the right button.',
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function engineOf(issue: number): Engine {
  return issue <= 2 ? 'plasma' : issue <= 4 ? 'moire' : issue <= 7 ? 'early' : issue <= 13 ? 'old' : 'later';
}

/** Shows the issue line, the window title and the controls for an opened issue. */
export function issueOpened(issue: number, disk: number | undefined, sendKey: (key: string) => void): void {
  const info = ISSUE_INFO[issue];
  const engine = engineOf(issue);
  const disks = info ? (info.separate ? `disk ${disk ?? 1} of ${info.disks}, each booted on its own` : `${info.disks} disk${info.disks > 1 ? 's' : ''}`) : '';
  $('win-title').textContent = `Grapevine ${issue}${info?.separate ? `, disk ${disk ?? 1}` : ''}`;
  $('info').textContent = info ? `Issue ${issue} · ${info.date} · ${disks} · ${ENGINE_NAMES[engine]}` : `Issue ${issue}`;
  $('keys').textContent = LEGENDS[engine];
  document.title = `Grapevine ${issue} · Grapevine Cellar`;
  buildKeypad(engine === 'early' && matchMedia('(pointer: coarse)').matches ? issue : 0, sendKey);
}

/** The "click to start" hint, shown until the first click or key. */
export function startHint(show: boolean): void { $('start').hidden = !show; }

/** On-screen keys for issues 5–7, which need typed article numbers (touch screens only). */
function buildKeypad(issue: number, sendKey: (key: string) => void): void {
  const pad = $('keypad');
  pad.hidden = issue === 0;
  if (!issue) return pad.replaceChildren();
  const keys: [string, string][] = [
    ['1', '1'], ['2', '2'], ['3', '3'], ['←', 'ArrowLeft'], ['→', 'ArrowRight'], ['Index', 'Delete'],
    ['4', '4'], ['5', '5'], ['6', '6'], ['↑', 'ArrowUp'], ['↓', 'ArrowDown'], ['Help', 'h'],
    ['7', '7'], ['8', '8'], ['9', '9'], ['0', '0'], ['Return', 'Enter'], ['Go to', 'g'],
  ];
  pad.replaceChildren(...keys.map(([label, key]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', (e) => { e.preventDefault(); sendKey(key); });
    return b;
  }));
}

/** Frame style, mute, full screen and About. `resize` reapplies the screen size. */
export function initFrame(resize: () => void, focusScreen: () => void): void {
  const theme = $<HTMLSelectElement>('theme');
  const saved = localStorage.getItem('gv-theme');
  if (saved === 'wb13' || saved === 'wb2') theme.value = saved;
  document.documentElement.dataset['theme'] = theme.value;
  theme.addEventListener('change', () => { document.documentElement.dataset['theme'] = theme.value; localStorage.setItem('gv-theme', theme.value); });

  const mute = $<HTMLButtonElement>('mute');
  const setMute = (m: boolean) => { music.setMasterMuted(m); mute.setAttribute('aria-pressed', String(m)); mute.textContent = m ? 'Muted' : 'Mute'; localStorage.setItem('gv-mute', m ? '1' : '0'); };
  setMute(localStorage.getItem('gv-mute') === '1');
  mute.addEventListener('click', () => { setMute(!music.masterMuted); focusScreen(); });

  const wrap = $('screen-wrap');
  $('fullscreen').addEventListener('click', () => { void wrap.requestFullscreen?.().then(focusScreen); });
  document.addEventListener('fullscreenchange', resize);

  const about = $<HTMLDialogElement>('about');
  $('about-open').addEventListener('click', () => about.showModal());
  $('about-close').addEventListener('click', () => { about.close(); focusScreen(); });
}
