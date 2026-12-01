import assert from 'node:assert/strict';
import { test } from 'node:test';

import { arrivedBy, describe, pad, remaining, showing } from './countdown.ts';

const DROP = Date.parse('2026-12-01T00:00:00-05:00');
const EVENT = Date.parse('2027-02-05T00:00:00-05:00');
const BOTH = [DROP, EVENT];

test('the drop is midnight Eastern on December 1, 2026', () => {
  assert.equal(new Date(DROP).toISOString(), '2026-12-01T05:00:00.000Z');
});

test('splits the time left into days, hours, minutes and seconds', () => {
  const now = DROP - (17 * 86_400_000 + 4 * 3_600_000 + 22 * 60_000 + 51 * 1000);
  assert.deepEqual(remaining(DROP, now), {
    days: 17,
    hours: 4,
    minutes: 22,
    seconds: 51,
    done: false,
  });
});

test('rounds a partial second up, so one second left reads 1 until the end', () => {
  assert.equal(remaining(DROP, DROP - 1).seconds, 1);
  assert.equal(remaining(DROP, DROP - 1000).seconds, 1);
  assert.equal(remaining(DROP, DROP - 1001).seconds, 2);
});

test('rolls a full minute over instead of showing 60 seconds', () => {
  const r = remaining(DROP, DROP - 59_500);
  assert.equal(r.minutes, 1);
  assert.equal(r.seconds, 0);
});

test('stops at zero once the moment has passed', () => {
  for (const now of [DROP, DROP + 1, DROP + 86_400_000]) {
    assert.deepEqual(remaining(DROP, now), {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      done: true,
    });
  }
});

test('pads to two digits and keeps longer day counts whole', () => {
  assert.equal(pad(0), '00');
  assert.equal(pad(7), '07');
  assert.equal(pad(42), '42');
  assert.equal(pad(123), '123');
});

test('describes the wait in words, with correct singulars', () => {
  const words = ['registration opens', 'Registration is open.'] as const;
  assert.equal(
    describe({ days: 1, hours: 1, minutes: 0, seconds: 0, done: false }, ...words),
    '1 day and 1 hour until registration opens.',
  );
  assert.equal(
    describe({ days: 17, hours: 4, minutes: 0, seconds: 0, done: false }, ...words),
    '17 days and 4 hours until registration opens.',
  );
  assert.equal(
    describe({ days: 0, hours: 0, minutes: 0, seconds: 0, done: true }, ...words),
    'Registration is open.',
  );
  assert.equal(
    describe({ days: 66, hours: 0, minutes: 0, seconds: 0, done: false }, 'TartanHacks begins', 'TartanHacks has begun.'),
    '66 days and 0 hours until TartanHacks begins.',
  );
});

test('the event is midnight Eastern on February 5, 2027, sixty-six days after the drop', () => {
  assert.equal(new Date(EVENT).toISOString(), '2027-02-05T05:00:00.000Z');
  assert.equal((EVENT - DROP) / 86_400_000, 66);
});

test('counts what has come: nothing before the drop, the drop from its first instant, both in the end', () => {
  assert.equal(arrivedBy(BOTH, DROP - 1), 0);
  assert.equal(arrivedBy(BOTH, DROP), 1);
  assert.equal(arrivedBy(BOTH, EVENT - 1), 1);
  assert.equal(arrivedBy(BOTH, EVENT), 2);
  assert.equal(arrivedBy([], DROP), 0);
});

test('counts to the drop, lets its zeros stand for a second, then counts to the event', () => {
  assert.equal(showing(BOTH, DROP - 1), 0);
  // Midnight itself: the drop has come, and the countdown still reads zero.
  assert.equal(showing(BOTH, DROP), 0);
  assert.equal(remaining(BOTH[showing(BOTH, DROP)]!, DROP).done, true);
  assert.equal(showing(BOTH, DROP + 999), 0);
  // A second later it is counting to the event: 65 days, 23 hours, 59 minutes, 59 seconds.
  assert.equal(showing(BOTH, DROP + 1000), 1);
  assert.deepEqual(remaining(BOTH[showing(BOTH, DROP + 1000)]!, DROP + 1000), {
    days: 65,
    hours: 23,
    minutes: 59,
    seconds: 59,
    done: false,
  });
});

test('stays on the event once that has come too', () => {
  assert.equal(showing(BOTH, EVENT), 1);
  assert.equal(showing(BOTH, EVENT + 86_400_000), 1);
  assert.equal(remaining(BOTH[1]!, EVENT + 86_400_000).done, true);
  assert.equal(showing([DROP], DROP + 86_400_000), 0);
});
