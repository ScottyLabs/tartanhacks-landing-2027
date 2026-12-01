import { Bark } from './bark/bark.ts';
import { startCountdown, type Moment } from './countdown.ts';
import { Field } from './field/field.ts';
import { openOnSight } from './opens.ts';
import { Redaction } from './redaction/redaction.ts';
import { Theft } from './theft/theft.ts';

const root = document.documentElement;

/** When Bark walks on, measured from the start of the entrance. */
const BARK_ENTERS_MS = 1700;

/** Resolves when the wordmark's typeface is usable, or after a short wait. */
function wordmarkFont(): Promise<unknown> {
  const loaded = document.fonts.load("900 100px 'Archivo Wide'", 'TARTANHACKS');
  const patience = new Promise((resolve) => window.setTimeout(resolve, 2500));
  return Promise.race([loaded, patience]).catch(() => undefined);
}

/**
 * The moments the page counts to, in the order they come: each is a
 * `<time data-moment>` in the page, with what is waited for and what is so
 * afterwards written on it.
 */
function momentsIn(page: ParentNode): Moment[] {
  return [...page.querySelectorAll<HTMLTimeElement>('time[data-moment]')]
    .map((time) => ({
      name: time.dataset.moment ?? '',
      at: Date.parse(time.dateTime),
      awaits: time.dataset.awaits ?? '',
      arrived: time.dataset.arrived ?? '',
    }))
    .filter((moment) => moment.name !== '' && !Number.isNaN(moment.at))
    .sort((a, b) => a.at - b.at);
}

/**
 * Puts the page on one side of a moment or the other. What is marked
 * `data-until` shows before it, and what is marked `data-from` from it on; a
 * link marked `data-before` goes to its `data-before-href` until then. The
 * page is written as it stands afterwards, so that is what a visitor without
 * the script reads. Returns what has just come into view.
 */
function turn(name: string, come: boolean): HTMLElement[] {
  const fresh: HTMLElement[] = [];
  for (const element of document.querySelectorAll<HTMLElement>(`[data-until="${name}"]`)) {
    element.hidden = come;
  }
  for (const element of document.querySelectorAll<HTMLElement>(`[data-from="${name}"]`)) {
    if (come && element.hidden) fresh.push(element);
    element.hidden = !come;
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>(`a[data-before="${name}"]`)) {
    link.dataset.afterHref ??= link.getAttribute('href') ?? '';
    const href = come ? link.dataset.afterHref : link.dataset.beforeHref;
    if (href) link.setAttribute('href', href);
  }
  return fresh;
}

async function main(): Promise<void> {
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('field');
  const countdown = document.getElementById('countdown');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let bark: Bark | null = null;

  // The page is held back to before each moment that has not come yet, and
  // let go as each comes. A visitor who is there to see one sees what now
  // applies open where the old stood, and hears about it from Bark.
  const moments = momentsIn(document);
  const opened = Date.now();
  for (const moment of moments) {
    if (opened < moment.at) turn(moment.name, false);
  }
  const arrive = (moment: Moment, live: boolean): void => {
    const fresh = turn(moment.name, true);
    if (!live || still) return;
    // The mark stays on what has opened: taken off, the entrance would play
    // on it after all, and it would go and come back.
    for (const element of fresh) element.classList.add('turned');
    if (fresh.length > 0) bark?.speak(2);
  };

  // Start the countdown first: it changes the layout the field measures.
  if (countdown) startCountdown(countdown, moments, arrive);

  const field =
    stage && canvas instanceof HTMLCanvasElement
      ? Field.create({
          stage,
          canvas,
          inkLines: [...stage.querySelectorAll<HTMLElement>('.wordmark__line')],
          snapTargets: [...stage.querySelectorAll<HTMLElement>('[data-snap]')],
          clearZone: stage.querySelector<HTMLElement>('.sheet__top'),
        })
      : null;

  // What is below the first screen opens as it is scrolled to.
  if (!still) openOnSight(document.querySelectorAll('.opens'));
  const band = document.getElementById('band');
  const runway = document.getElementById('runway');
  // He dresses for whichever sign-up link the pointer is over.
  const parts = [
    { element: band?.querySelector<HTMLElement>('.band__half--left'), role: 'hacker' as const },
    { element: band?.querySelector<HTMLElement>('.band__half--right'), role: 'judge' as const },
  ].flatMap((part) => (part.element ? [{ element: part.element, role: part.role }] : []));
  bark = stage && band && runway ? new Bark({ stage, ground: band, sizer: runway, parts }) : null;

  // The bar over the theme can be pulled like rubber. Bark stands over it
  // while it is, and barks when it snaps back. Not for visitors who asked
  // for less motion: for them it stays a bar.
  const bar = stage?.querySelector<HTMLElement>('.redacted');
  if (stage && bar && !still) {
    new Redaction({
      stage,
      bar,
      onHold: (at) => bark?.guard(at),
      onSnap: () => bark?.speak(2),
    });
  }

  // A digit of the seconds can be knocked out of the countdown, and Bark makes
  // off with it. Without him, or for visitors who asked for less motion, the
  // digits stay where they are.
  const seconds = countdown?.querySelector<HTMLElement>('[data-unit="seconds"]');
  if (stage && band && seconds && bark && !still) {
    new Theft({ stage, band, seconds, steal: (loot) => bark.steal(loot) });
  }

  if (!field) {
    // Bark does not need the field: he is drawn in SVG.
    root.classList.add('no-field', 'static');
    if (still) bark?.stand();
    else bark?.enter();
    return;
  }

  root.classList.add('field-on');
  await wordmarkFont();

  if (still) {
    root.classList.add('static');
    field.show();
    bark?.stand();
  } else {
    root.classList.add('intro');
    field.play();
    // He walks on once the sheet has drawn itself.
    window.setTimeout(() => bark?.enter(), BARK_ENTERS_MS);
  }
}

main().catch((error: unknown) => {
  // Whatever went wrong, never leave the page waiting on an entrance.
  console.error(error);
  root.classList.add('no-field', 'static');
});
