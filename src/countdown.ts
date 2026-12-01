export interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** True once the target moment has arrived. */
  done: boolean;
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Whole days, hours, minutes and seconds from `now` until `target` (both epoch ms). */
export function remaining(target: number, now: number): Remaining {
  const left = Math.max(0, target - now);
  // Round up to the next whole second so the display reaches zero exactly at the target.
  const whole = Math.ceil(left / SECOND) * SECOND;
  return {
    days: Math.floor(whole / DAY),
    hours: Math.floor((whole % DAY) / HOUR),
    minutes: Math.floor((whole % HOUR) / MINUTE),
    seconds: Math.floor((whole % MINUTE) / SECOND),
    done: left === 0,
  };
}

/** Zero-padded to at least two digits; day counts above 99 keep all their digits. */
export function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Something the countdown counts to. There can be several, one after another. */
export interface Moment {
  /** What the page calls it, to mark what belongs to either side of it. */
  name: string;
  /** When it is, in epoch ms. */
  at: number;
  /** What is waited for, to follow "until": "registration opens". */
  awaits: string;
  /** What is so once it has come: "Registration is open." */
  arrived: string;
}

/**
 * A sentence for assistive technology, which should not hear a ticking clock:
 * how long until what is waited for, or what is so now that it has come.
 */
export function describe(r: Remaining, awaits: string, arrived: string): string {
  if (r.done) return arrived;
  const days = `${r.days} ${r.days === 1 ? 'day' : 'days'}`;
  const hours = `${r.hours} ${r.hours === 1 ? 'hour' : 'hours'}`;
  return `${days} and ${hours} until ${awaits}.`;
}

/** How many of the moments `times` (epoch ms, in order) have come by `now`. */
export function arrivedBy(times: readonly number[], now: number): number {
  let come = 0;
  while (come < times.length && now >= times[come]!) come += 1;
  return come;
}

/**
 * Which of the moments `times` the countdown shows at `now`. It counts to
 * each in turn, and lets each one's zeros stand for a second before the count
 * to the next begins. Once the last has come it stays on that one.
 */
export function showing(times: readonly number[], now: number): number {
  for (let i = 0; i < times.length; i++) {
    if (now < times[i]! + SECOND) return i;
  }
  return Math.max(0, times.length - 1);
}

const UNITS = ['days', 'hours', 'minutes', 'seconds'] as const;
type Unit = (typeof UNITS)[number];

/**
 * Sets `text` in a cell, one digit to an element. The elements stay the same
 * from one second to the next and only what they say changes, so that
 * anything else that has hold of a digit keeps hold of it.
 */
function setDigits(cell: HTMLElement, text: string): void {
  // The first time round the cell holds the page's placeholder, as plain text.
  if (cell.childElementCount === 0) cell.textContent = '';
  for (let i = 0; i < text.length; i++) {
    let digit = cell.children[i];
    if (!digit) {
      digit = document.createElement('span');
      digit.className = 'countdown__digit';
      cell.append(digit);
    }
    if (digit.textContent !== text[i]) digit.textContent = text[i]!;
  }
  while (cell.childElementCount > text.length) cell.lastElementChild?.remove();
}

/**
 * Runs the countdown inside `root`, counting to each of `moments` in turn:
 * they are given in the order they come. `onArrive` is told of each one as it
 * comes, with `live` true if the visitor was there to see it and false if it
 * had come before the page was opened. Returns a function that stops it.
 */
export function startCountdown(
  root: HTMLElement,
  moments: readonly Moment[],
  onArrive?: (moment: Moment, live: boolean) => void,
): () => void {
  if (moments.length === 0) return () => {};
  const times = moments.map((moment) => moment.at);

  const cells = new Map<Unit, HTMLElement>();
  for (const unit of UNITS) {
    const cell = root.querySelector<HTMLElement>(`[data-unit="${unit}"]`);
    if (cell) cells.set(unit, cell);
  }

  const shown = new Map<Unit, string>();
  let timer = 0;
  let described = '';
  /** How many of the moments have been passed on as come; and whether this is the first look. */
  let told = 0;
  let opening = true;

  const render = (): void => {
    const now = Date.now();
    // Whatever has come since the last look is passed on, in order.
    const come = arrivedBy(times, now);
    while (told < come) onArrive?.(moments[told++]!, !opening);
    opening = false;

    const moment = moments[showing(times, now)]!;
    const r = remaining(moment.at, now);

    for (const unit of UNITS) {
      const text = pad(r[unit]);
      if (shown.get(unit) === text) continue;
      shown.set(unit, text);
      const cell = cells.get(unit);
      if (cell) setDigits(cell, text);
    }

    // Refresh the spoken description once an hour, not once a second.
    const words = describe(r, moment.awaits, moment.arrived);
    if (words !== described) {
      described = words;
      root.setAttribute('aria-label', words);
    }

    // Nothing is left to count to once the last of them has come.
    if (come === moments.length) {
      root.dataset.state = 'done';
      return;
    }
    // Re-arm on the next whole second to stay in step with the clock.
    timer = window.setTimeout(render, SECOND - (now % SECOND) + 5);
  };

  root.hidden = false;
  render();

  // Timers are throttled in background tabs; catch up as soon as the page is visible again.
  const onVisible = (): void => {
    if (document.visibilityState !== 'visible') return;
    window.clearTimeout(timer);
    render();
  };
  document.addEventListener('visibilitychange', onVisible);

  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
