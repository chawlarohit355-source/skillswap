(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    var seedMod = require('./seed.js');
    module.exports = factory(seedMod);
  } else {
    root.SkillSwapStore = factory(root.SkillSwapSeed);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Seed) {
  'use strict';

  var STORAGE_KEY = 'skillswap_state_v3';
  var MEMBER_KEY = 'skillswap_selected_member_v1';
  var THEME_KEY = 'skillswap_theme_v3';
  var SIDEBAR_KEY = 'skillswap_sidebar_collapsed_v1';
  var STARTING_CREDITS = 10;
  var MAX_ACTIVE_BOOKINGS = 3;
  var TWO_HOURS_MS = 2 * 60 * 60 * 1000;
  var MIN_MS = 60 * 1000;
  var DAY_MS = 24 * 60 * 60 * 1000;

  var VALID_LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
  var VALID_DURATIONS = [30, 60];
  var VALID_CATEGORIES = [
    'Programming',
    'Design',
    'Data & AI',
    'Career & Prep',
    'Communication',
    'Productivity & Tools'
  ];

  // Fallback memory storage if localStorage is unavailable/blocked
  var memoryFallback = {};
  var mutationInFlight = false;

  function getStorage() {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage;
      }
    } catch (_) {
      // ignore
    }
    return null;
  }

  function storageGet(key) {
    var store = getStorage();
    if (store) {
      try {
        return store.getItem(key);
      } catch (_) {
        // fall through
      }
    }
    return Object.prototype.hasOwnProperty.call(memoryFallback, key)
      ? memoryFallback[key]
      : null;
  }

  function storageSet(key, value) {
    var store = getStorage();
    if (store) {
      try {
        store.setItem(key, value);
        return;
      } catch (_) {
        // fall through
      }
    }
    memoryFallback[key] = String(value);
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function generateCode(prefix, existingSet) {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var attempt = 0;
    while (attempt < 50) {
      var code = prefix + '-';
      for (var i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      if (!existingSet || !existingSet.has(code)) {
        return code;
      }
      attempt++;
    }
    return prefix + '-' + Date.now().toString(36).toUpperCase().slice(-6);
  }

  function loadState() {
    var raw = storageGet(STORAGE_KEY);
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (
          parsed &&
          Array.isArray(parsed.members) &&
          Array.isArray(parsed.offers) &&
          Array.isArray(parsed.bookings) &&
          Array.isArray(parsed.ledger)
        ) {
          return parsed;
        }
      } catch (_) {
        // corrupted state -> reseed
      }
    }
    var seeded = Seed.createSeedData(Date.now());
    saveState(seeded);
    return seeded;
  }

  function saveState(state) {
    storageSet(STORAGE_KEY, JSON.stringify(state));
  }

  /**
   * Core atomic mutation wrapper with re-entrancy guard:
   * Loads fresh state, runs validatorFn(state, now). If invalid, returns failure without saving.
   * Otherwise applies mutateFn(state, now), persists to localStorage, and returns result.
   */
  function runMutation(validatorFn, mutateFn) {
    if (mutationInFlight) {
      return { ok: false, message: 'Another action is in progress. Please try again.' };
    }
    mutationInFlight = true;
    try {
      var state = loadState();
      var now = Date.now();
      var validation = validatorFn(state, now);
      if (!validation.ok) {
        return validation;
      }
      var outcome = mutateFn(state, now, validation);
      saveState(state);
      return outcome;
    } finally {
      mutationInFlight = false;
    }
  }

  // --- Member & Preferences ---

  function getMembers() {
    return deepClone(loadState().members);
  }

  function getMemberById(memberId, stateArg) {
    var state = stateArg || loadState();
    for (var i = 0; i < state.members.length; i++) {
      if (state.members[i].id === memberId) {
        return state.members[i];
      }
    }
    return null;
  }

  function getCurrentMemberId() {
    var state = loadState();
    var saved = storageGet(MEMBER_KEY);
    if (saved && getMemberById(saved, state)) {
      return saved;
    }
    var fallbackId = state.members[0].id;
    storageSet(MEMBER_KEY, fallbackId);
    return fallbackId;
  }

  function getCurrentMember() {
    var state = loadState();
    var id = getCurrentMemberId();
    return deepClone(getMemberById(id, state));
  }

  function setCurrentMember(memberId) {
    var state = loadState();
    var member = getMemberById(memberId, state);
    if (!member) {
      return { ok: false, message: 'Member not found.' };
    }
    storageSet(MEMBER_KEY, member.id);
    return { ok: true, message: 'Switched to ' + member.name + '.', member: deepClone(member) };
  }

  function getTheme() {
    var t = storageGet(THEME_KEY);
    return t === 'dark' ? 'dark' : 'light';
  }

  function setTheme(theme) {
    var next = theme === 'dark' ? 'dark' : 'light';
    storageSet(THEME_KEY, next);
    return next;
  }

  function getSidebarCollapsed() {
    return storageGet(SIDEBAR_KEY) === 'true';
  }

  function setSidebarCollapsed(collapsed) {
    var next = !!collapsed;
    storageSet(SIDEBAR_KEY, next ? 'true' : 'false');
    return next;
  }

  // --- Wallet & Ledger (NEVER stored separately) ---

  function computeLedgerSum(memberId, stateArg) {
    var state = stateArg || loadState();
    var sum = 0;
    for (var i = 0; i < state.ledger.length; i++) {
      if (state.ledger[i].memberId === memberId) {
        sum += state.ledger[i].amount;
      }
    }
    return sum;
  }

  function calculateWalletBalance(memberId, stateArg) {
    return STARTING_CREDITS + computeLedgerSum(memberId, stateArg);
  }

  function getBalance(memberId, stateArg) {
    return calculateWalletBalance(memberId, stateArg);
  }

  function getReconciliation(memberId) {
    var state = loadState();
    var ledgerSum = computeLedgerSum(memberId, state);
    var balance = STARTING_CREDITS + ledgerSum;
    return {
      startingCredits: STARTING_CREDITS,
      ledgerSum: ledgerSum,
      balance: balance,
      formulaText:
        STARTING_CREDITS +
        ' start + (' +
        (ledgerSum >= 0 ? '+' + ledgerSum : String(ledgerSum)) +
        ') ledger sum = ' +
        balance
    };
  }

  function getLedger(memberId, typeFilter) {
    var state = loadState();
    return state.ledger
      .filter(function (entry) {
        if (entry.memberId !== memberId) return false;
        if (typeFilter && typeFilter !== 'all' && entry.type !== typeFilter) return false;
        return true;
      })
      .sort(function (a, b) {
        return b.date - a.date;
      })
      .map(deepClone);
  }

  function getWalletAnalytics(memberId) {
    var state = loadState();
    var entries = state.ledger.filter(function (e) {
      return e.memberId === memberId;
    });
    var totalEarned = 0;
    var totalSpent = 0;
    var totalRefunded = 0;

    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.type === 'earning') totalEarned += e.amount;
      else if (e.type === 'booking') totalSpent += Math.abs(e.amount);
      else if (e.type === 'refund') totalRefunded += e.amount;
    }

    var completedTeaching = state.bookings.filter(function (b) {
      return b.mentorId === memberId && b.status === 'Completed';
    }).length;

    var completedLearning = state.bookings.filter(function (b) {
      return b.learnerId === memberId && b.status === 'Completed';
    }).length;

    // Build chronological balance progression from starting 10 credits
    var sortedAsc = entries.slice().sort(function (a, b) {
      return a.date - b.date;
    });
    var running = STARTING_CREDITS;
    var historyPoints = [{ label: 'Start', balance: STARTING_CREDITS, type: 'start', amount: 0 }];
    for (var j = 0; j < sortedAsc.length; j++) {
      running += sortedAsc[j].amount;
      historyPoints.push({
        label: sortedAsc[j].bookingId || ('Tx ' + (j + 1)),
        balance: running,
        type: sortedAsc[j].type,
        amount: sortedAsc[j].amount,
        date: sortedAsc[j].date
      });
    }

    return {
      balance: calculateWalletBalance(memberId, state),
      startingCredits: STARTING_CREDITS,
      ledgerSum: computeLedgerSum(memberId, state),
      totalEarned: totalEarned,
      totalSpent: totalSpent,
      totalRefunded: totalRefunded,
      completedTeaching: completedTeaching,
      completedLearning: completedLearning,
      transactionCount: entries.length,
      historyPoints: historyPoints
    };
  }

  function exportLedgerCsv(memberId) {
    var entries = getLedger(memberId);
    var headers = ['Entry ID', 'Date', 'Type', 'Amount', 'Booking ID', 'Skill Title'];
    function esc(val) {
      var str = String(val == null ? '' : val);
      if (/[",\n]/.test(str)) {
        return '"' + str.replace(/"/g, '""') + '"';
      }
      return str;
    }
    var lines = [headers.join(',')];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      lines.push(
        [
          esc(e.id),
          esc(new Date(e.date).toISOString()),
          esc(e.type),
          esc(e.amount),
          esc(e.bookingId),
          esc(e.skillTitle)
        ].join(',')
      );
    }
    return lines.join('\n');
  }

  // --- Offer Helpers & Marketplace Queries ---

  function getOfferAverageRating(offer) {
    if (!offer || !Array.isArray(offer.ratings) || offer.ratings.length === 0) {
      return 0;
    }
    var total = 0;
    for (var i = 0; i < offer.ratings.length; i++) {
      total += offer.ratings[i];
    }
    return Math.round((total / offer.ratings.length) * 10) / 10;
  }

  function getOpenSlots(offer, nowArg) {
    var now = typeof nowArg === 'number' ? nowArg : Date.now();
    if (!offer || !Array.isArray(offer.slots)) return [];
    return offer.slots
      .filter(function (slot) {
        return slot.learnerId === null && slot.bookingId === null && slot.start > now;
      })
      .sort(function (a, b) {
        return a.start - b.start;
      });
  }

  function getCategories() {
    var state = loadState();
    var set = {};
    for (var i = 0; i < VALID_CATEGORIES.length; i++) {
      set[VALID_CATEGORIES[i]] = true;
    }
    for (var j = 0; j < state.offers.length; j++) {
      if (state.offers[j].category) {
        set[state.offers[j].category] = true;
      }
    }
    return Object.keys(set);
  }

  function enrichOffer(offer, state, now) {
    var mentor = getMemberById(offer.mentorId, state);
    var openSlots = getOpenSlots(offer, now);
    var avgRating = getOfferAverageRating(offer);
    return {
      id: offer.id,
      title: offer.title,
      mentorId: offer.mentorId,
      mentorName: mentor ? mentor.name : 'Unknown Mentor',
      mentorRole: mentor ? mentor.role : '',
      mentorLearning: mentor && Array.isArray(mentor.learning) ? mentor.learning.slice() : [],
      mentorAvatar: mentor ? mentor.avatar : '??',
      mentorColor: mentor && mentor.color ? mentor.color : '#17365D',
      category: offer.category,
      level: offer.level,
      duration: offer.duration,
      cost: offer.cost,
      description: offer.description || '',
      ratings: offer.ratings.slice(),
      ratingCount: offer.ratings.length,
      avgRating: avgRating,
      slots: deepClone(offer.slots),
      openSlots: deepClone(openSlots),
      openSlotsCount: openSlots.length,
      isFullyBooked: openSlots.length === 0
    };
  }

  function getOfferById(offerId) {
    var state = loadState();
    var now = Date.now();
    for (var i = 0; i < state.offers.length; i++) {
      if (state.offers[i].id === offerId) {
        return enrichOffer(state.offers[i], state, now);
      }
    }
    return null;
  }

  function getOffers(filters) {
    var opts = filters || {};
    var state = loadState();
    var now = Date.now();
    var search = (opts.search || '').trim().toLowerCase();
    var category = opts.category || 'All';
    var level = opts.level || 'All';
    var sortBy = opts.sortBy || 'rating_desc';

    var enriched = state.offers.map(function (offer) {
      return enrichOffer(offer, state, now);
    });

    var filtered = enriched.filter(function (item) {
      if (search) {
        var matchTitle = item.title.toLowerCase().indexOf(search) !== -1;
        var matchMentor = item.mentorName.toLowerCase().indexOf(search) !== -1;
        var matchCategory = item.category.toLowerCase().indexOf(search) !== -1;
        if (!matchTitle && !matchMentor && !matchCategory) return false;
      }
      if (category && category !== 'All' && item.category !== category) {
        return false;
      }
      if (level && level !== 'All' && item.level !== level) {
        return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (sortBy === 'cost_asc') {
        return a.cost - b.cost || b.avgRating - a.avgRating;
      }
      if (sortBy === 'cost_desc') {
        return b.cost - a.cost || b.avgRating - a.avgRating;
      }
      if (sortBy === 'rating_asc') {
        return a.avgRating - b.avgRating || a.cost - b.cost;
      }
      return b.avgRating - a.avgRating || a.cost - b.cost;
    });

    return filtered;
  }

  /**
   * Leaderboard strictly derived from ACTUAL completed sessions.
   * period: 'weekly' (7d) | 'monthly' (30d) | 'all'
   */
  function getLeaderboard(period) {
    var mode = period || 'all';
    var state = loadState();
    var now = Date.now();
    var cutoff = 0;
    if (mode === 'weekly') cutoff = now - 7 * DAY_MS;
    else if (mode === 'monthly') cutoff = now - 30 * DAY_MS;

    return state.members
      .map(function (member) {
        var memberOffers = state.offers.filter(function (o) {
          return o.mentorId === member.id;
        });

        var completedBookings = state.bookings.filter(function (b) {
          if (b.mentorId !== member.id || b.status !== 'Completed') return false;
          if (cutoff === 0) return true;
          var ts = b.completedAt || b.end || b.start;
          return ts >= cutoff;
        });

        var completedIds = {};
        var earnedCredits = 0;
        for (var i = 0; i < completedBookings.length; i++) {
          completedIds[completedBookings[i].id] = true;
          earnedCredits += completedBookings[i].cost;
        }

        // For ratings: in 'all' mode include offer ratings; in weekly/monthly include rated completed sessions in window (fallback to offer avg if completed sessions exist)
        var ratingValues = [];
        if (mode === 'all') {
          for (var j = 0; j < memberOffers.length; j++) {
            ratingValues = ratingValues.concat(memberOffers[j].ratings || []);
          }
        } else {
          for (var k = 0; k < completedBookings.length; k++) {
            if (completedBookings[k].rated && typeof completedBookings[k].rating === 'number') {
              ratingValues.push(completedBookings[k].rating);
            }
          }
          if (ratingValues.length === 0 && completedBookings.length > 0) {
            for (var m = 0; m < memberOffers.length; m++) {
              ratingValues = ratingValues.concat(memberOffers[m].ratings || []);
            }
          }
        }

        var avgRating =
          ratingValues.length > 0
            ? Math.round(
                (ratingValues.reduce(function (s, r) {
                  return s + r;
                }, 0) /
                  ratingValues.length) *
                  10
              ) / 10
            : 0;

        return {
          id: member.id,
          name: member.name,
          role: member.role,
          avatar: member.avatar,
          color: member.color || '#6366f1',
          completedSessions: completedBookings.length,
          earnedCredits: earnedCredits,
          avgRating: avgRating,
          ratingCount: ratingValues.length,
          offerCount: memberOffers.length
        };
      })
      .sort(function (a, b) {
        return (
          b.completedSessions - a.completedSessions ||
          b.earnedCredits - a.earnedCredits ||
          b.avgRating - a.avgRating ||
          b.offerCount - a.offerCount
        );
      })
      .map(function (row, idx) {
        row.rank = idx + 1;
        return row;
      });
  }

  function getTopMentors() {
    return getLeaderboard('all');
  }

  // --- Booking Queries ---

  function enrichBooking(booking, state) {
    var offer = null;
    for (var i = 0; i < state.offers.length; i++) {
      if (state.offers[i].id === booking.offerId) {
        offer = state.offers[i];
        break;
      }
    }
    var learner = getMemberById(booking.learnerId, state);
    var mentor = getMemberById(booking.mentorId, state);
    return {
      id: booking.id,
      offerId: booking.offerId,
      slotId: booking.slotId,
      skillTitle: offer ? offer.title : 'Removed Offer',
      category: offer ? offer.category : '',
      level: offer ? offer.level : '',
      duration: offer ? offer.duration : Math.round((booking.end - booking.start) / MIN_MS),
      learnerId: booking.learnerId,
      learnerName: learner ? learner.name : 'Unknown',
      learnerAvatar: learner ? learner.avatar : '??',
      mentorId: booking.mentorId,
      mentorName: mentor ? mentor.name : 'Unknown',
      mentorAvatar: mentor ? mentor.avatar : '??',
      start: booking.start,
      end: booking.end,
      cost: booking.cost,
      status: booking.status,
      rated: !!booking.rated,
      rating: booking.rating,
      createdAt: booking.createdAt,
      completedAt: booking.completedAt || null
    };
  }

  function getLearnerBookings(learnerId) {
    var state = loadState();
    return state.bookings
      .filter(function (b) {
        return b.learnerId === learnerId;
      })
      .sort(function (a, b) {
        return b.createdAt - a.createdAt;
      })
      .map(function (b) {
        return enrichBooking(b, state);
      });
  }

  function getMentorBookings(mentorId) {
    var state = loadState();
    return state.bookings
      .filter(function (b) {
        return b.mentorId === mentorId;
      })
      .sort(function (a, b) {
        return a.start - b.start;
      })
      .map(function (b) {
        return enrichBooking(b, state);
      });
  }

  function getMentorOffers(mentorId) {
    var state = loadState();
    var now = Date.now();
    return state.offers
      .filter(function (o) {
        return o.mentorId === mentorId;
      })
      .map(function (o) {
        var open = getOpenSlots(o, now);
        return {
          id: o.id,
          title: o.title,
          category: o.category,
          level: o.level,
          duration: o.duration,
          cost: o.cost,
          description: o.description || '',
          avgRating: getOfferAverageRating(o),
          ratingCount: o.ratings.length,
          totalSlots: o.slots.length,
          openSlotsCount: open.length
        };
      });
  }

  function getCalendarEvents(memberId) {
    var state = loadState();
    var now = Date.now();
    var events = [];

    // 1. All bookings involving this member (as learner or mentor)
    for (var i = 0; i < state.bookings.length; i++) {
      var b = state.bookings[i];
      if (b.learnerId === memberId || b.mentorId === memberId) {
        var eb = enrichBooking(b, state);
        events.push({
          eventType: 'booking',
          id: eb.id,
          bookingId: eb.id,
          offerId: eb.offerId,
          slotId: eb.slotId,
          title: eb.skillTitle,
          status: eb.status,
          role: b.mentorId === memberId ? 'mentor' : 'learner',
          mentorId: eb.mentorId,
          mentorName: eb.mentorName,
          learnerId: eb.learnerId,
          learnerName: eb.learnerName,
          category: eb.category,
          duration: eb.duration,
          cost: eb.cost,
          start: eb.start,
          end: eb.end,
          rated: eb.rated,
          rating: eb.rating
        });
      }
    }

    // 2. Open future slots across all offers (excluding own offers? Keep all open slots, mark isOwn so UI clearly indicates)
    for (var j = 0; j < state.offers.length; j++) {
      var o = state.offers[j];
      var mentor = getMemberById(o.mentorId, state);
      var openSlots = getOpenSlots(o, now);
      for (var k = 0; k < openSlots.length; k++) {
        var sl = openSlots[k];
        events.push({
          eventType: 'available',
          id: sl.id,
          offerId: o.id,
          slotId: sl.id,
          title: o.title,
          status: 'Available',
          isOwnOffer: o.mentorId === memberId,
          mentorId: o.mentorId,
          mentorName: mentor ? mentor.name : 'Unknown',
          mentorRole: mentor ? mentor.role : '',
          mentorAvatar: mentor ? mentor.avatar : '??',
          category: o.category,
          level: o.level,
          duration: o.duration,
          cost: o.cost,
          avgRating: getOfferAverageRating(o),
          start: sl.start,
          end: sl.start + o.duration * MIN_MS
        });
      }
    }

    events.sort(function (a, b) {
      return a.start - b.start;
    });
    return events;
  }

  function getNotifications(memberId) {
    var state = loadState();
    var readMap = (state.readNotifications && state.readNotifications[memberId]) || {};
    var now = Date.now();
    var items = [];

    var mentorBookings = getMentorBookings(memberId);
    for (var i = 0; i < mentorBookings.length; i++) {
      var mb = mentorBookings[i];
      if (mb.status === 'Booked' && now >= mb.start) {
        items.push({
          id: 'notif-complete-' + mb.id,
          type: 'Action Required',
          tone: 'teal',
          title: 'Session ready to mark completed',
          body: mb.skillTitle + ' with ' + mb.learnerName + ' (' + mb.id + ') — complete to earn +' + mb.cost + ' cr.',
          timestamp: mb.start,
          targetView: 'mentor'
        });
      } else if (mb.status === 'Booked') {
        items.push({
          id: 'notif-incoming-' + mb.id,
          type: 'New Booking',
          tone: 'primary',
          title: 'Incoming booking from ' + mb.learnerName,
          body: mb.skillTitle + ' (' + mb.id + ') scheduled for ' + new Date(mb.start).toLocaleDateString() + '.',
          timestamp: mb.createdAt,
          targetView: 'mentor'
        });
      } else if (mb.status === 'Completed' && mb.rated) {
        items.push({
          id: 'notif-rated-' + mb.id,
          type: 'Rating Received',
          tone: 'amber',
          title: mb.learnerName + ' rated your session ' + mb.rating + '/5 ★',
          body: mb.skillTitle + ' (' + mb.id + ') rating added to your mentor score.',
          timestamp: mb.completedAt || mb.end,
          targetView: 'mentor'
        });
      }
    }

    var learnerBookings = getLearnerBookings(memberId);
    for (var j = 0; j < learnerBookings.length; j++) {
      var lb = learnerBookings[j];
      if (lb.status === 'Completed' && !lb.rated) {
        items.push({
          id: 'notif-rate-' + lb.id,
          type: 'Rating Pending',
          tone: 'amber',
          title: 'Rate your completed session',
          body: 'Leave a 1–5 star rating for ' + lb.skillTitle + ' with ' + lb.mentorName + '.',
          timestamp: lb.completedAt || lb.end,
          targetView: 'sessions'
        });
      } else if (lb.status === 'Booked' && lb.start > now && lb.start - now < TWO_HOURS_MS) {
        items.push({
          id: 'notif-soon-' + lb.id,
          type: 'Starting Soon',
          tone: 'primary',
          title: 'Session starts within 2 hours',
          body: lb.skillTitle + ' with ' + lb.mentorName + ' (' + lb.id + ').',
          timestamp: lb.createdAt,
          targetView: 'sessions'
        });
      } else if (lb.status === 'Booked') {
        items.push({
          id: 'notif-booked-' + lb.id,
          type: 'Booking Confirmed',
          tone: 'primary',
          title: 'Booking confirmed (' + lb.id + ')',
          body: lb.skillTitle + ' with ' + lb.mentorName + ' (' + lb.cost + ' cr deducted).',
          timestamp: lb.createdAt,
          targetView: 'sessions'
        });
      }
    }

    var ledger = getLedger(memberId);
    for (var k = 0; k < ledger.length; k++) {
      var tx = ledger[k];
      if (tx.type === 'refund') {
        items.push({
          id: 'notif-refund-' + tx.id,
          type: 'Refund Processed',
          tone: 'teal',
          title: 'Refund of +' + tx.amount + ' cr credited',
          body: 'Cancelled ' + tx.skillTitle + ' (' + tx.bookingId + ').',
          timestamp: tx.date,
          targetView: 'wallet'
        });
      } else if (tx.type === 'earning') {
        items.push({
          id: 'notif-earn-' + tx.id,
          type: 'Credits Earned',
          tone: 'success',
          title: 'Earned +' + tx.amount + ' cr from mentoring',
          body: tx.skillTitle + ' (' + tx.bookingId + ') added to your wallet.',
          timestamp: tx.date,
          targetView: 'wallet'
        });
      }
    }

    items.sort(function (a, b) {
      return (b.timestamp || 0) - (a.timestamp || 0);
    });

    return items.map(function (it) {
      it.read = !!readMap[it.id];
      return it;
    });
  }

  function markNotificationRead(memberIdArg, notifId) {
    var memberId = memberIdArg || getCurrentMemberId();
    var state = loadState();
    if (!state.readNotifications) state.readNotifications = {};
    if (!state.readNotifications[memberId]) state.readNotifications[memberId] = {};
    state.readNotifications[memberId][notifId] = true;
    saveState(state);
    return { ok: true };
  }

  function markAllNotificationsRead(memberIdArg) {
    var memberId = memberIdArg || getCurrentMemberId();
    var list = getNotifications(memberId);
    var state = loadState();
    if (!state.readNotifications) state.readNotifications = {};
    if (!state.readNotifications[memberId]) state.readNotifications[memberId] = {};
    for (var i = 0; i < list.length; i++) {
      state.readNotifications[memberId][list[i].id] = true;
    }
    saveState(state);
    return { ok: true, message: 'All notifications marked as read.' };
  }

  function getDashboardData(memberId) {
    var now = Date.now();
    var wallet = getWalletAnalytics(memberId);
    var learnerBookings = getLearnerBookings(memberId);
    var mentorBookings = getMentorBookings(memberId);
    var ledger = getLedger(memberId);

    var upcoming = learnerBookings
      .concat(mentorBookings)
      .filter(function (b) {
        return b.status === 'Booked';
      })
      .sort(function (a, b) {
        return a.start - b.start;
      });

    var recommended = getOffers({ sortBy: 'rating_desc' })
      .filter(function (o) {
        return o.mentorId !== memberId && !o.isFullyBooked;
      })
      .slice(0, 3);

    var popularMentors = getLeaderboard('all').slice(0, 4);

    return {
      balance: wallet.balance,
      activeBookingsCount: learnerBookings.filter(function (b) {
        return b.status === 'Booked';
      }).length,
      upcomingSessions: upcoming.slice(0, 5),
      skillsLearned: wallet.completedLearning,
      skillsTaught: wallet.completedTeaching,
      totalEarned: wallet.totalEarned,
      totalSpent: wallet.totalSpent,
      recentActivity: ledger.slice(0, 6),
      recommendedSkills: recommended,
      popularMentors: popularMentors,
      readyToCompleteCount: mentorBookings.filter(function (b) {
        return b.status === 'Booked' && now >= b.start;
      }).length
    };
  }

  // --- Centralized Booking Validation (Strict 6-step order) ---

  function validateBookingInternal(state, now, offerId, slotId, learnerId) {
    var learner = getMemberById(learnerId, state);
    if (!learner) {
      return { ok: false, message: 'Invalid learner selected.' };
    }

    var offer = null;
    for (var i = 0; i < state.offers.length; i++) {
      if (state.offers[i].id === offerId) {
        offer = state.offers[i];
        break;
      }
    }
    if (!offer) {
      return { ok: false, message: 'Offer not found.' };
    }

    // 1. Own offer
    if (offer.mentorId === learnerId) {
      return { ok: false, message: 'You cannot book your own offer.' };
    }

    var slot = null;
    for (var j = 0; j < offer.slots.length; j++) {
      if (offer.slots[j].id === slotId) {
        slot = offer.slots[j];
        break;
      }
    }
    if (!slot) {
      return { ok: false, message: 'Slot unavailable.' };
    }

    // 2. Slot already taken
    if (slot.learnerId !== null || slot.bookingId !== null) {
      return { ok: false, message: 'Slot unavailable.' };
    }

    // 3. Slot start in the past
    if (slot.start <= now) {
      return { ok: false, message: 'This slot is in the past.' };
    }

    // 4. Learner already has 3 active (Booked) bookings
    var activeBookings = state.bookings.filter(function (b) {
      return b.learnerId === learnerId && b.status === 'Booked';
    });
    if (activeBookings.length >= MAX_ACTIVE_BOOKINGS) {
      return { ok: false, message: 'Booking limit reached (3 active).' };
    }

    // 5. Overlap with any other Booked session of the learner
    var start = slot.start;
    var end = slot.start + offer.duration * MIN_MS;
    for (var k = 0; k < activeBookings.length; k++) {
      var other = activeBookings[k];
      if (start < other.end && end > other.start) {
        return { ok: false, message: 'Time clash with another session.' };
      }
    }

    // 6. Insufficient credits
    var balance = calculateWalletBalance(learnerId, state);
    if (balance < offer.cost) {
      return { ok: false, message: 'Not enough credits.' };
    }

    return { ok: true, offer: offer, slot: slot, start: start, end: end };
  }

  function validateBooking(offerId, slotId, learnerIdArg) {
    var learnerId = learnerIdArg || getCurrentMemberId();
    var res = validateBookingInternal(loadState(), Date.now(), offerId, slotId, learnerId);
    return { ok: res.ok, message: res.ok ? 'Valid booking.' : res.message };
  }

  // --- MUTATION 1: Create Booking / Book Slot ---

  function createBooking(offerId, slotId, learnerIdArg) {
    var learnerId = learnerIdArg || getCurrentMemberId();

    return runMutation(
      function validate(state, now) {
        return validateBookingInternal(state, now, offerId, slotId, learnerId);
      },
      function mutate(state, now, ctx) {
        var existingBookingIds = new Set(
          state.bookings.map(function (b) {
            return b.id;
          })
        );
        var existingLedgerIds = new Set(
          state.ledger.map(function (l) {
            return l.id;
          })
        );

        var bookingId = generateCode('BK', existingBookingIds);
        var booking = {
          id: bookingId,
          offerId: ctx.offer.id,
          slotId: ctx.slot.id,
          learnerId: learnerId,
          mentorId: ctx.offer.mentorId,
          start: ctx.start,
          end: ctx.end,
          cost: ctx.offer.cost,
          status: 'Booked',
          rated: false,
          rating: null,
          createdAt: now,
          completedAt: null
        };

        ctx.slot.learnerId = learnerId;
        ctx.slot.bookingId = bookingId;
        state.bookings.push(booking);

        state.ledger.push({
          id: generateCode('LDG', existingLedgerIds),
          memberId: learnerId,
          type: 'booking',
          amount: -ctx.offer.cost,
          date: now,
          bookingId: bookingId,
          skillTitle: ctx.offer.title
        });

        return {
          ok: true,
          message:
            'Booking confirmed! ID: ' +
            bookingId +
            ' (' +
            ctx.offer.cost +
            ' credit' +
            (ctx.offer.cost === 1 ? '' : 's') +
            ' deducted).',
          booking: enrichBooking(booking, state)
        };
      }
    );
  }

  function bookSlot(offerId, slotId, learnerIdArg) {
    return createBooking(offerId, slotId, learnerIdArg);
  }

  // --- MUTATION 2: Cancel Booking ---

  function cancelBooking(bookingId, learnerIdArg) {
    var learnerId = learnerIdArg || getCurrentMemberId();

    return runMutation(
      function validate(state) {
        var booking = null;
        for (var i = 0; i < state.bookings.length; i++) {
          if (state.bookings[i].id === bookingId) {
            booking = state.bookings[i];
            break;
          }
        }
        if (!booking) {
          return { ok: false, message: 'Booking not found.' };
        }
        if (booking.learnerId !== learnerId) {
          return { ok: false, message: 'You can only cancel your own bookings.' };
        }
        if (booking.status !== 'Booked') {
          return {
            ok: false,
            message: 'Only active (Booked) sessions can be cancelled.'
          };
        }
        return { ok: true, booking: booking };
      },
      function mutate(state, now, ctx) {
        var booking = ctx.booking;
        var timeUntilStart = booking.start - now;
        var isFullRefund = timeUntilStart >= TWO_HOURS_MS;
        var refundAmount = isFullRefund ? booking.cost : Math.floor(booking.cost * 0.5);

        var skillTitle = 'Session';
        for (var i = 0; i < state.offers.length; i++) {
          if (state.offers[i].id === booking.offerId) {
            skillTitle = state.offers[i].title;
            var slots = state.offers[i].slots;
            for (var j = 0; j < slots.length; j++) {
              if (slots[j].id === booking.slotId) {
                slots[j].learnerId = null;
                slots[j].bookingId = null;
                break;
              }
            }
            break;
          }
        }

        booking.status = 'Cancelled';

        var existingLedgerIds = new Set(
          state.ledger.map(function (l) {
            return l.id;
          })
        );
        state.ledger.push({
          id: generateCode('LDG', existingLedgerIds),
          memberId: booking.learnerId,
          type: 'refund',
          amount: refundAmount,
          date: now,
          bookingId: booking.id,
          skillTitle: skillTitle
        });

        var policyLabel = isFullRefund ? 'Full refund' : '50% late-cancel refund';
        return {
          ok: true,
          refundAmount: refundAmount,
          isFullRefund: isFullRefund,
          message:
            'Booking ' +
            booking.id +
            ' cancelled. ' +
            policyLabel +
            ' of ' +
            refundAmount +
            ' credit' +
            (refundAmount === 1 ? '' : 's') +
            ' issued.',
          booking: enrichBooking(booking, state)
        };
      }
    );
  }

  // --- MUTATION 3: Complete Session (Mentor Desk) ---

  function completeSession(bookingId, mentorIdArg) {
    var mentorId = mentorIdArg || getCurrentMemberId();

    return runMutation(
      function validate(state, now) {
        var booking = null;
        for (var i = 0; i < state.bookings.length; i++) {
          if (state.bookings[i].id === bookingId) {
            booking = state.bookings[i];
            break;
          }
        }
        if (!booking) {
          return { ok: false, message: 'Booking not found.' };
        }
        if (booking.mentorId !== mentorId) {
          return { ok: false, message: 'Only the mentor for this session can mark it completed.' };
        }
        if (booking.status === 'Cancelled') {
          return { ok: false, message: 'Cancelled bookings cannot be marked completed.' };
        }
        if (booking.status === 'Completed') {
          return { ok: false, message: 'Booking is already completed.' };
        }
        if (now < booking.start) {
          return { ok: false, message: 'Cannot mark completed before the session start time.' };
        }
        return { ok: true, booking: booking };
      },
      function mutate(state, now, ctx) {
        var booking = ctx.booking;
        booking.status = 'Completed';
        booking.completedAt = now;

        var skillTitle = 'Session';
        for (var i = 0; i < state.offers.length; i++) {
          if (state.offers[i].id === booking.offerId) {
            skillTitle = state.offers[i].title;
            break;
          }
        }

        var existingLedgerIds = new Set(
          state.ledger.map(function (l) {
            return l.id;
          })
        );
        state.ledger.push({
          id: generateCode('LDG', existingLedgerIds),
          memberId: booking.mentorId,
          type: 'earning',
          amount: booking.cost,
          date: now,
          bookingId: booking.id,
          skillTitle: skillTitle
        });

        return {
          ok: true,
          earnedCredits: booking.cost,
          message:
            'Session ' +
            booking.id +
            ' marked completed! You earned +' +
            booking.cost +
            ' credit' +
            (booking.cost === 1 ? '' : 's') +
            '.',
          booking: enrichBooking(booking, state)
        };
      }
    );
  }

  function completeBooking(bookingId, mentorIdArg) {
    return completeSession(bookingId, mentorIdArg);
  }

  // --- MUTATION 4: Submit Rating (Once Only) ---

  function submitRating(bookingId, ratingValue, learnerIdArg) {
    var learnerId = learnerIdArg || getCurrentMemberId();
    var ratingNum = Number(ratingValue);

    return runMutation(
      function validate(state) {
        var booking = null;
        for (var i = 0; i < state.bookings.length; i++) {
          if (state.bookings[i].id === bookingId) {
            booking = state.bookings[i];
            break;
          }
        }
        if (!booking) {
          return { ok: false, message: 'Booking not found.' };
        }
        if (booking.learnerId !== learnerId) {
          return { ok: false, message: 'Only the learner can rate this session.' };
        }
        if (booking.status !== 'Completed') {
          return { ok: false, message: 'You can only rate a completed session.' };
        }
        if (booking.rated) {
          return { ok: false, message: 'You have already rated this session.' };
        }
        if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
          return { ok: false, message: 'Rating must be a whole number between 1 and 5.' };
        }

        var offer = null;
        for (var j = 0; j < state.offers.length; j++) {
          if (state.offers[j].id === booking.offerId) {
            offer = state.offers[j];
            break;
          }
        }
        if (!offer) {
          return { ok: false, message: 'Associated offer not found.' };
        }

        return { ok: true, booking: booking, offer: offer };
      },
      function mutate(state, now, ctx) {
        ctx.booking.rated = true;
        ctx.booking.rating = ratingNum;
        ctx.offer.ratings.push(ratingNum);
        var newAvg = getOfferAverageRating(ctx.offer);

        return {
          ok: true,
          newAverageRating: newAvg,
          message:
            'Thanks for rating ' +
            ctx.offer.title +
            ' (' +
            ratingNum +
            '/5). New average: ' +
            newAvg.toFixed(1) +
            '★.',
          booking: enrichBooking(ctx.booking, state)
        };
      }
    );
  }

  function rateBooking(bookingId, ratingValue, learnerIdArg) {
    return submitRating(bookingId, ratingValue, learnerIdArg);
  }

  // --- MUTATION 5: Create Offer ---

  function createOffer(payload, mentorIdArg) {
    var mentorId = mentorIdArg || getCurrentMemberId();
    var data = payload || {};

    return runMutation(
      function validate(state, now) {
        var errors = {};
        var mentor = getMemberById(mentorId, state);
        if (!mentor) {
          return { ok: false, message: 'Invalid mentor account.', errors: { form: 'Invalid mentor.' } };
        }

        var title = typeof data.title === 'string' ? data.title.trim() : '';
        if (title.length < 3) {
          errors.title = 'Enter a skill title (at least 3 characters).';
        }

        var category = typeof data.category === 'string' ? data.category.trim() : '';
        if (!category) {
          errors.category = 'Select a category.';
        }

        var level = data.level;
        if (VALID_LEVELS.indexOf(level) === -1) {
          errors.level = 'Choose Beginner, Intermediate, or Advanced.';
        }

        var duration = Number(data.duration);
        if (VALID_DURATIONS.indexOf(duration) === -1) {
          errors.duration = 'Duration must be 30 or 60 minutes.';
        }

        var cost = Number(data.cost);
        if (!Number.isInteger(cost) || cost < 1 || cost > 5) {
          errors.cost = 'Cost must be a whole number between 1 and 5 credits.';
        }

        var rawSlots = Array.isArray(data.slots) ? data.slots : [];
        var parsedStarts = [];
        if (rawSlots.length === 0) {
          errors.slots = 'Add at least one future time slot.';
        } else {
          var seenStarts = {};
          for (var i = 0; i < rawSlots.length; i++) {
            var val = rawSlots[i];
            var ts = typeof val === 'number' ? val : Date.parse(val);
            if (!Number.isFinite(ts)) {
              errors.slots = 'Slot #' + (i + 1) + ' is not a valid date/time.';
              break;
            }
            if (ts <= now) {
              errors.slots = 'Slot #' + (i + 1) + ' must be in the future.';
              break;
            }
            if (seenStarts[ts]) {
              errors.slots = 'Duplicate time slots are not allowed.';
              break;
            }
            seenStarts[ts] = true;
            parsedStarts.push(ts);
          }
        }

        if (Object.keys(errors).length > 0) {
          var firstKey = Object.keys(errors)[0];
          return {
            ok: false,
            message: errors[firstKey],
            errors: errors
          };
        }

        return {
          ok: true,
          clean: {
            title: title,
            category: category,
            level: level,
            duration: duration,
            cost: cost,
            description:
              typeof data.description === 'string' ? data.description.trim() : '',
            starts: parsedStarts.sort(function (a, b) {
              return a - b;
            })
          }
        };
      },
      function mutate(state, now, ctx) {
        var existingOfferIds = new Set(
          state.offers.map(function (o) {
            return o.id;
          })
        );
        var offerId = generateCode('OFF', existingOfferIds);
        var slots = ctx.clean.starts.map(function (ts, idx) {
          return {
            id: offerId + '-S' + (idx + 1),
            start: ts,
            learnerId: null,
            bookingId: null
          };
        });

        var newOffer = {
          id: offerId,
          title: ctx.clean.title,
          mentorId: mentorId,
          category: ctx.clean.category,
          level: ctx.clean.level,
          duration: ctx.clean.duration,
          cost: ctx.clean.cost,
          description: ctx.clean.description,
          ratings: [],
          slots: slots
        };

        state.offers.unshift(newOffer);

        return {
          ok: true,
          message:
            'Offer "' +
            newOffer.title +
            '" published with ' +
            slots.length +
            ' open slot' +
            (slots.length === 1 ? '' : 's') +
            '.',
          offer: deepClone(newOffer)
        };
      }
    );
  }

  // --- MUTATION 6: Reset Demo ---

  function resetDemo() {
    var fresh = Seed.createSeedData(Date.now());
    saveState(fresh);
    storageSet(MEMBER_KEY, fresh.members[0].id);
    return {
      ok: true,
      message: 'Demo data reset relative to current time.'
    };
  }

  function getState() {
    return deepClone(loadState());
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    STARTING_CREDITS: STARTING_CREDITS,
    MAX_ACTIVE_BOOKINGS: MAX_ACTIVE_BOOKINGS,
    TWO_HOURS_MS: TWO_HOURS_MS,
    VALID_LEVELS: VALID_LEVELS.slice(),
    VALID_DURATIONS: VALID_DURATIONS.slice(),
    VALID_CATEGORIES: VALID_CATEGORIES.slice(),
    getState: getState,
    getMembers: getMembers,
    getCurrentMemberId: getCurrentMemberId,
    getCurrentMember: getCurrentMember,
    setCurrentMember: setCurrentMember,
    getTheme: getTheme,
    setTheme: setTheme,
    getSidebarCollapsed: getSidebarCollapsed,
    setSidebarCollapsed: setSidebarCollapsed,
    calculateWalletBalance: calculateWalletBalance,
    getBalance: getBalance,
    getReconciliation: getReconciliation,
    getLedger: getLedger,
    getWalletAnalytics: getWalletAnalytics,
    exportLedgerCsv: exportLedgerCsv,
    getOfferAverageRating: getOfferAverageRating,
    getOpenSlots: getOpenSlots,
    getCategories: getCategories,
    getOfferById: getOfferById,
    getOffers: getOffers,
    getLeaderboard: getLeaderboard,
    getTopMentors: getTopMentors,
    getLearnerBookings: getLearnerBookings,
    getMentorBookings: getMentorBookings,
    getMentorOffers: getMentorOffers,
    getCalendarEvents: getCalendarEvents,
    getNotifications: getNotifications,
    markNotificationRead: markNotificationRead,
    markAllNotificationsRead: markAllNotificationsRead,
    getDashboardData: getDashboardData,
    validateBooking: validateBooking,
    createBooking: createBooking,
    bookSlot: bookSlot,
    cancelBooking: cancelBooking,
    completeSession: completeSession,
    completeBooking: completeBooking,
    submitRating: submitRating,
    rateBooking: rateBooking,
    createOffer: createOffer,
    resetDemo: resetDemo
  };
});
