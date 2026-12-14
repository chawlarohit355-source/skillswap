'use strict';

const assert = require('assert');

// --- Mock localStorage for Node execution ---
function createMockLocalStorage() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
    clear() {
      data.clear();
    }
  };
}

global.localStorage = createMockLocalStorage();

const Store = require('./store.js');

const HOUR = 60 * 60 * 1000;
const MIN = 60 * 1000;

let passed = 0;
let failed = 0;

function assertAllBalancesReconcile(label) {
  const state = Store.getState();
  for (const m of state.members) {
    const ledgerSum = state.ledger
      .filter((e) => e.memberId === m.id)
      .reduce((sum, e) => sum + e.amount, 0);
    const expected = 10 + ledgerSum;
    const actual = Store.calculateWalletBalance(m.id);
    assert.strictEqual(
      actual,
      expected,
      `[${label}] Balance mismatch for ${m.id}: expected ${expected}, got ${actual}`
    );
    const rec = Store.getReconciliation(m.id);
    assert.strictEqual(rec.balance, expected, `[${label}] Reconciliation mismatch for ${m.id}`);
  }
}

function test(name, fn) {
  try {
    global.localStorage.clear();
    Store.resetDemo();
    assertAllBalancesReconcile('seed');
    fn();
    assertAllBalancesReconcile(name);
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error('  ', err.message);
    failed++;
  }
}

// 1. Booking Block #1: Own offer
test('Booking block 1: Own offer is rejected', () => {
  assert.strictEqual(Store.validateBooking('off-1', 'sl-1b', 'm1').ok, false);
  const res = Store.createBooking('off-1', 'sl-1b', 'm1');
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.message, 'You cannot book your own offer.');
});

// 2. Booking Block #2: Slot already taken
test('Booking block 2: Slot already taken is rejected', () => {
  const res = Store.createBooking('off-11', 'sl-11a', 'm5');
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.message, 'Slot unavailable.');
});

// 3. Booking Block #3: Slot start in the past
test('Booking block 3: Past slot is rejected', () => {
  const state = Store.getState();
  const offer = state.offers.find((o) => o.id === 'off-6');
  offer.slots.push({
    id: 'sl-past-test',
    start: Date.now() - 10 * MIN,
    learnerId: null,
    bookingId: null
  });
  global.localStorage.setItem(Store.STORAGE_KEY, JSON.stringify(state));

  const res = Store.createBooking('off-6', 'sl-past-test', 'm1');
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.message, 'This slot is in the past.');
});

// 4. Booking Block #4: 3 active bookings limit
test('Booking block 4: 4th active booking is rejected (limit 3)', () => {
  const r1 = Store.createBooking('off-1', 'sl-1b', 'm5');
  assert.strictEqual(r1.ok, true);
  assertAllBalancesReconcile('after 1st booking');

  const r2 = Store.createBooking('off-2', 'sl-2b', 'm5');
  assert.strictEqual(r2.ok, true);
  assertAllBalancesReconcile('after 2nd booking');

  const r3 = Store.createBooking('off-3', 'sl-3b', 'm5');
  assert.strictEqual(r3.ok, true);
  assertAllBalancesReconcile('after 3rd booking');

  const r4 = Store.createBooking('off-4', 'sl-4b', 'm5');
  assert.strictEqual(r4.ok, false);
  assert.strictEqual(r4.message, 'Booking limit reached (3 active).');
});

// 5. Booking Block #5: Time clash with another Booked session
test('Booking block 5: Overlapping slot is rejected', () => {
  const baseStart = Date.now() + 24 * HOUR;
  const o1 = Store.createOffer(
    {
      title: 'Overlap Test Offer A',
      category: 'Programming',
      level: 'Beginner',
      duration: 60,
      cost: 1,
      slots: [baseStart]
    },
    'm1'
  );
  assert.strictEqual(o1.ok, true);

  const o2 = Store.createOffer(
    {
      title: 'Overlap Test Offer B',
      category: 'Design',
      level: 'Beginner',
      duration: 60,
      cost: 1,
      slots: [baseStart + 30 * MIN]
    },
    'm2'
  );
  assert.strictEqual(o2.ok, true);

  const b1 = Store.createBooking(o1.offer.id, o1.offer.slots[0].id, 'm5');
  assert.strictEqual(b1.ok, true);

  const b2 = Store.createBooking(o2.offer.id, o2.offer.slots[0].id, 'm5');
  assert.strictEqual(b2.ok, false);
  assert.strictEqual(b2.message, 'Time clash with another session.');
});

// 6. Booking Block #6: Insufficient credits
test('Booking block 6: Insufficient credits is rejected', () => {
  assert.strictEqual(Store.calculateWalletBalance('m1'), 3);
  const res = Store.createBooking('off-7', 'sl-7a', 'm1');
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.message, 'Not enough credits.');
});

// 7. Full refund (>= 2 hours before start) & slot reopens
test('Full refund (>= 2h before start) and slot reopens for booking', () => {
  const before = Store.calculateWalletBalance('m1');
  const res = Store.cancelBooking('BK-SEED03', 'm1');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.isFullRefund, true);
  assert.strictEqual(res.refundAmount, 2);
  assert.strictEqual(Store.calculateWalletBalance('m1'), before + 2);
  assertAllBalancesReconcile('after full refund');

  const state = Store.getState();
  const slot = state.offers.find((o) => o.id === 'off-4').slots.find((s) => s.id === 'sl-4a');
  assert.strictEqual(slot.learnerId, null);
  assert.strictEqual(slot.bookingId, null);

  const rebook = Store.createBooking('off-4', 'sl-4a', 'm5');
  assert.strictEqual(rebook.ok, true);
});

// 8. 50% refund with floor rounding (cost 3 -> 1)
test('50% refund with floor rounding (cost 3 -> 1 credit)', () => {
  const before = Store.calculateWalletBalance('m1');
  const res = Store.cancelBooking('BK-SEED02', 'm1');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.isFullRefund, false);
  assert.strictEqual(res.refundAmount, 1);
  assert.strictEqual(Store.calculateWalletBalance('m1'), before + 1);

  const again = Store.cancelBooking('BK-SEED02', 'm1');
  assert.strictEqual(again.ok, false);
});

// 9. Mentor credited ONLY on completion, NOT on booking
test('Mentor credited only on completion, never at booking', () => {
  const mentorBeforeBook = Store.calculateWalletBalance('m5');
  const bookRes = Store.createBooking('off-6', 'sl-6a', 'm4');
  assert.strictEqual(bookRes.ok, true);
  assert.strictEqual(Store.calculateWalletBalance('m5'), mentorBeforeBook);
  assertAllBalancesReconcile('after booking before completion');

  const m1Before = Store.calculateWalletBalance('m1');
  const compRes = Store.completeSession('BK-SEED04', 'm1');
  assert.strictEqual(compRes.ok, true);
  assert.strictEqual(compRes.earnedCredits, 3);
  assert.strictEqual(Store.calculateWalletBalance('m1'), m1Before + 3);
});

// 10. Completing before start is blocked
test('Completing a booking before its start time is blocked', () => {
  const res = Store.completeSession('BK-SEED05', 'm1');
  assert.strictEqual(res.ok, false);
  assert.ok(res.message.toLowerCase().includes('before'));
});

// 11. Cancelled booking cannot be completed
test('Cancelled booking cannot be marked completed', () => {
  const cancelRes = Store.cancelBooking('BK-SEED02', 'm1');
  assert.strictEqual(cancelRes.ok, true);

  const compRes = Store.completeSession('BK-SEED02', 'm3');
  assert.strictEqual(compRes.ok, false);
  assert.ok(compRes.message.toLowerCase().includes('cancelled'));
});

// 12. Rating allowed once only and updates offer average rating
test('Rating a completed session works once only and updates offer average', () => {
  const rate1 = Store.submitRating('BK-SEED01', 2, 'm1');
  assert.strictEqual(rate1.ok, true);
  assert.strictEqual(rate1.newAverageRating, 4);

  const state = Store.getState();
  const offer = state.offers.find((o) => o.id === 'off-2');
  assert.strictEqual(Store.getOfferAverageRating(offer), 4);

  const rate2 = Store.submitRating('BK-SEED01', 5, 'm1');
  assert.strictEqual(rate2.ok, false);
  assert.ok(rate2.message.toLowerCase().includes('already rated'));
});

// 13. Offer without slots (and with past slots) is rejected
test('Creating an offer without slots or with past slots is rejected', () => {
  const noSlots = Store.createOffer(
    {
      title: 'Docker Basics',
      category: 'Programming',
      level: 'Beginner',
      duration: 30,
      cost: 2,
      slots: []
    },
    'm1'
  );
  assert.strictEqual(noSlots.ok, false);
  assert.ok(noSlots.errors && noSlots.errors.slots);

  const pastSlot = Store.createOffer(
    {
      title: 'Docker Basics',
      category: 'Programming',
      level: 'Beginner',
      duration: 30,
      cost: 2,
      slots: [Date.now() - 5 * MIN]
    },
    'm1'
  );
  assert.strictEqual(pastSlot.ok, false);
  assert.ok(pastSlot.errors && pastSlot.errors.slots);
});

// 14. Leaderboard counts ONLY actual completed sessions across Weekly/Monthly/All-Time
test('Leaderboard Weekly vs Monthly vs All-Time reflects actual completed sessions only', () => {
  const weekly = Store.getLeaderboard('weekly');
  const monthly = Store.getLeaderboard('monthly');

  const m4Weekly = weekly.find((r) => r.id === 'm4');
  const m4Monthly = monthly.find((r) => r.id === 'm4');
  assert.strictEqual(m4Weekly.completedSessions, 0);
  assert.strictEqual(m4Monthly.completedSessions, 1);

  const m1Before = weekly.find((r) => r.id === 'm1').completedSessions;
  assert.strictEqual(m1Before, 0);
  assert.strictEqual(Store.completeSession('BK-SEED04', 'm1').ok, true);
  const m1After = Store.getLeaderboard('weekly').find((r) => r.id === 'm1');
  assert.strictEqual(m1After.completedSessions, 1);
  assert.strictEqual(m1After.earnedCredits, 3);
});

// 15. Calendar events & Wallet analytics reflect live state
test('Calendar events and Wallet analytics stay synced with live mutations', () => {
  const beforeCal = Store.getCalendarEvents('m5');
  const openSlotEv = beforeCal.find((e) => e.eventType === 'available' && e.offerId === 'off-6');
  assert.ok(openSlotEv);

  const res = Store.createBooking(openSlotEv.offerId, openSlotEv.slotId, 'm4');
  assert.strictEqual(res.ok, true);

  const afterCal = Store.getCalendarEvents('m4');
  assert.strictEqual(
    afterCal.some((e) => e.eventType === 'available' && e.slotId === openSlotEv.slotId),
    false
  );
  assert.strictEqual(
    afterCal.some((e) => e.eventType === 'booking' && e.bookingId === res.booking.id),
    true
  );

  const wallet = Store.getWalletAnalytics('m4');
  assert.strictEqual(wallet.balance, Store.calculateWalletBalance('m4'));
});

// 16. Marketplace audit: >= 12 offers, combined filters, sorting, fully booked, mentorLearning
test('Marketplace audit: >=12 offers, combined filters, sorting, fully booked, mentorLearning', () => {
  const all = Store.getOffers();
  assert.ok(all.length >= 12, 'Must have at least 12 offers');
  const fullyBooked = all.filter((o) => o.isFullyBooked);
  assert.ok(fullyBooked.length >= 2, 'Should have at least 2 fully booked offers');
  assert.ok(Array.isArray(all[0].mentorLearning) && all[0].mentorLearning.length > 0);

  const filtered = Store.getOffers({
    search: 'Priya',
    category: 'Design',
    level: 'Intermediate',
    sortBy: 'cost_asc'
  });
  assert.strictEqual(filtered.length, 1);
  assert.strictEqual(filtered[0].id, 'off-2');

  const asc = Store.getOffers({ sortBy: 'cost_asc' });
  const desc = Store.getOffers({ sortBy: 'cost_desc' });
  assert.ok(asc[0].cost <= asc[asc.length - 1].cost);
  assert.ok(desc[0].cost >= desc[desc.length - 1].cost);
});

// 17. Completed sessions cannot be cancelled
test('Completed sessions cannot be cancelled', () => {
  const res = Store.cancelBooking('BK-SEED01', 'm1');
  assert.strictEqual(res.ok, false);
  assert.ok(res.message.toLowerCase().includes('booked'));
});

// 18. Rating bounds (1-5) and uncompleted sessions cannot be rated
test('Rating rejects out-of-range values and non-completed sessions', () => {
  assert.strictEqual(Store.submitRating('BK-SEED01', 0, 'm1').ok, false);
  assert.strictEqual(Store.submitRating('BK-SEED01', 6, 'm1').ok, false);
  assert.strictEqual(Store.submitRating('BK-SEED02', 5, 'm1').ok, false);
});

// 19. Mentor Desk bookings are sorted chronologically by start time
test('Mentor Desk bookings are sorted ascending by start time', () => {
  const bookings = Store.getMentorBookings('m1');
  assert.ok(bookings.length >= 2);
  for (let i = 1; i < bookings.length; i++) {
    assert.ok(bookings[i - 1].start <= bookings[i].start, 'Mentor bookings must be sorted by start time');
  }
});

// 20. Full browser-refresh persistence test (re-require store.js against same localStorage)
test('Data and UI preferences persist across simulated page refresh', () => {
  Store.setCurrentMember('m3');
  Store.setSidebarCollapsed(true);
  Store.setTheme('dark');
  const created = Store.createOffer(
    {
      title: 'Persistence Check Offer',
      category: 'Programming',
      level: 'Intermediate',
      duration: 30,
      cost: 2,
      slots: [Date.now() + 48 * HOUR]
    },
    'm3'
  );
  assert.strictEqual(created.ok, true);
  const booking = Store.createBooking(created.offer.id, created.offer.slots[0].id, 'm5');
  assert.strictEqual(booking.ok, true);
  const m5BalBefore = Store.calculateWalletBalance('m5');

  delete require.cache[require.resolve('./store.js')];
  const ReloadedStore = require('./store.js');

  assert.strictEqual(ReloadedStore.getCurrentMemberId(), 'm3');
  assert.strictEqual(ReloadedStore.getSidebarCollapsed(), true);
  assert.strictEqual(ReloadedStore.getTheme(), 'dark');
  assert.strictEqual(ReloadedStore.calculateWalletBalance('m5'), m5BalBefore);
  assert.ok(ReloadedStore.getOfferById(created.offer.id));
  assert.ok(ReloadedStore.getLearnerBookings('m5').some((b) => b.id === booking.booking.id));
});

// 21. Event-driven notifications: read/unread state & mark all read persist
test('Event-driven notifications track read/unread state and persist across reload', () => {
  const list = Store.getNotifications('m1');
  assert.ok(list.length >= 3, 'm1 should have real seeded notifications');
  assert.ok(list.every((n) => n.read === false), 'All notifications start unread');

  // Mark one read
  Store.markNotificationRead('m1', list[0].id);
  const afterOne = Store.getNotifications('m1');
  assert.strictEqual(afterOne.find((n) => n.id === list[0].id).read, true);
  assert.ok(afterOne.some((n) => n.read === false));

  // Trigger a real refund event and ensure a Refund Processed notification appears unread
  const cancelRes = Store.cancelBooking('BK-SEED03', 'm1');
  assert.strictEqual(cancelRes.ok, true);
  const afterCancel = Store.getNotifications('m1');
  assert.ok(afterCancel.some((n) => n.type === 'Refund Processed' && n.read === false));

  // Mark all read and verify persistence across simulated reload
  Store.markAllNotificationsRead('m1');
  delete require.cache[require.resolve('./store.js')];
  const ReloadedStore = require('./store.js');
  const reloadedNotifs = ReloadedStore.getNotifications('m1');
  assert.ok(reloadedNotifs.length > 0);
  assert.ok(reloadedNotifs.every((n) => n.read === true));
});

// 22. Empty member (m5) has clean empty notifications & wallet
test('Fresh member (m5) has 0 notifications, 0 ledger entries, and 10 credits', () => {
  assert.strictEqual(Store.calculateWalletBalance('m5'), 10);
  assert.strictEqual(Store.getLedger('m5').length, 0);
  assert.strictEqual(Store.getNotifications('m5').length, 0);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
  process.exit(1);
}
