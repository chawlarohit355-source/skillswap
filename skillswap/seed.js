(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.SkillSwapSeed = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var HOUR = 60 * 60 * 1000;
  var MIN = 60 * 1000;
  var DAY = 24 * HOUR;

  function roundToQuarterHour(ts) {
    var q = 15 * MIN;
    return Math.round(ts / q) * q;
  }

  function createSeedData(baseNow) {
    var now = typeof baseNow === 'number' ? baseNow : Date.now();

    var members = [
      {
        id: 'm1',
        name: 'Aarav Mehta',
        role: 'Backend & Systems Engineer',
        avatar: 'AM',
        color: '#17365D',
        teaches: ['Python Asyncio', 'Linux & DevOps', 'System Design'],
        learning: ['Figma Design Systems', 'PostgreSQL Tuning', 'Data Analysis']
      },
      {
        id: 'm2',
        name: 'Priya Nair',
        role: 'Product Designer',
        avatar: 'PN',
        color: '#16A89A',
        teaches: ['Figma Auto-Layout', 'UX Case Studies', 'Resume Reviews'],
        learning: ['Python Asyncio', 'SQL Analytics']
      },
      {
        id: 'm3',
        name: 'Rohan Kulkarni',
        role: 'Full-Stack Developer',
        avatar: 'RK',
        color: '#2B5B84',
        teaches: ['PostgreSQL Indexing', 'JavaScript Performance'],
        learning: ['DevOps Workflows', 'Prompt Engineering']
      },
      {
        id: 'm4',
        name: 'Ananya Sharma',
        role: 'Data & ML Analyst',
        avatar: 'AS',
        color: '#0F766E',
        teaches: ['Pandas EDA', 'Prompt Evals', 'SQL Window Functions'],
        learning: ['JavaScript Internals', 'UX Storytelling']
      },
      {
        id: 'm5',
        name: 'Kabir Verma',
        role: 'Technical Writer & DevRel',
        avatar: 'KV',
        color: '#3B4F6B',
        teaches: ['Technical Writing', 'Demo Pitching', 'Git Workflows'],
        learning: ['Python Backend', 'Figma Prototyping']
      }
    ];

    // Pre-computed timestamps relative to now for testability
    var tCompletedStart = now - 26 * HOUR; // Started 26h ago (already Completed, unrated)
    var tCompletableNow = now - 30 * MIN;  // Started 30m ago (Booked, mentor can complete now)
    var tHalfRefund = now + 60 * MIN;      // Starts in ~1h (Booked, <2h -> 50% refund)
    var tFullRefund = now + 5 * HOUR;      // Starts in ~5h (Booked, >=2h -> full refund)
    var tFutureMentor = now + 8 * HOUR;    // Starts in ~8h (Booked, mentor cannot complete yet)

    var tHistWeekly = now - 3 * DAY;       // Completed 3 days ago (in Weekly & Monthly)
    var tHistMonthly = now - 12 * DAY;     // Completed 12 days ago (in Monthly & All-Time, outside Weekly)

    var tFullBook1 = roundToQuarterHour(now + 1 * DAY + 2 * HOUR);
    var tFullBook2 = roundToQuarterHour(now + 2 * DAY + 3 * HOUR);
    var tFullBook3 = roundToQuarterHour(now + 3 * DAY + 1 * HOUR);

    var offers = [
      {
        id: 'off-1',
        title: 'Python Asyncio & Concurrency Deep Dive',
        mentorId: 'm1',
        category: 'Programming',
        level: 'Advanced',
        duration: 60,
        cost: 3,
        description: 'Event loops, task groups, semaphores, and debugging async bottlenecks in Python services.',
        ratings: [5, 5, 4],
        slots: [
          { id: 'sl-1a', start: tCompletableNow, learnerId: 'm2', bookingId: 'BK-SEED04' },
          { id: 'sl-1b', start: roundToQuarterHour(now + 1 * DAY + 4 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-1c', start: roundToQuarterHour(now + 3 * DAY + 5 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-2',
        title: 'Figma Auto-Layout & Design Systems',
        mentorId: 'm2',
        category: 'Design',
        level: 'Intermediate',
        duration: 60,
        cost: 2,
        description: 'Component libraries with variables, variants, and responsive auto-layout constraints.',
        ratings: [5, 4, 5],
        slots: [
          { id: 'sl-2a', start: tCompletedStart, learnerId: 'm1', bookingId: 'BK-SEED01' },
          { id: 'sl-2b', start: roundToQuarterHour(now + 1 * DAY + 6 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-2c', start: roundToQuarterHour(now + 4 * DAY + 2 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-3',
        title: 'PostgreSQL Indexing & Query Tuning',
        mentorId: 'm3',
        category: 'Programming',
        level: 'Advanced',
        duration: 60,
        cost: 3,
        description: 'Read EXPLAIN ANALYZE output, select B-tree vs GIN indexes, and fix slow joins.',
        ratings: [5, 5],
        slots: [
          { id: 'sl-3a', start: tHalfRefund, learnerId: 'm1', bookingId: 'BK-SEED02' },
          { id: 'sl-3b', start: roundToQuarterHour(now + 2 * DAY + 5 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-3c', start: roundToQuarterHour(now + 5 * DAY + 3 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-4',
        title: 'Pandas & Exploratory Data Analysis',
        mentorId: 'm4',
        category: 'Data & AI',
        level: 'Beginner',
        duration: 30,
        cost: 2,
        description: 'Clean messy CSVs, build groupby summaries, and spot anomalies quickly.',
        ratings: [4, 5, 4],
        slots: [
          { id: 'sl-4a', start: tFullRefund, learnerId: 'm1', bookingId: 'BK-SEED03' },
          { id: 'sl-4b', start: roundToQuarterHour(now + 1 * DAY + 8 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-4c', start: roundToQuarterHour(now + 4 * DAY + 6 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-5',
        title: 'Linux Shell & DevOps Productivity',
        mentorId: 'm1',
        category: 'Productivity & Tools',
        level: 'Intermediate',
        duration: 30,
        cost: 2,
        description: 'Automate daily workflows with bash pipelines, tmux, jq, and SSH configs.',
        ratings: [5, 4],
        slots: [
          { id: 'sl-5a', start: tFutureMentor, learnerId: 'm3', bookingId: 'BK-SEED05' },
          { id: 'sl-5b', start: roundToQuarterHour(now + 2 * DAY + 1 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-5c', start: roundToQuarterHour(now + 5 * DAY + 4 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-6',
        title: 'Technical Writing for READMEs & RFCs',
        mentorId: 'm5',
        category: 'Communication',
        level: 'Beginner',
        duration: 30,
        cost: 1,
        description: 'Write concise architecture docs, engineering RFCs, and clear project READMEs.',
        ratings: [5, 4, 5],
        slots: [
          { id: 'sl-6a', start: roundToQuarterHour(now + 1 * DAY + 1 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-6b', start: roundToQuarterHour(now + 3 * DAY + 4 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-6c', start: roundToQuarterHour(now + 6 * DAY + 2 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-7',
        title: 'JavaScript Event Loop & DOM Performance',
        mentorId: 'm3',
        category: 'Programming',
        level: 'Intermediate',
        duration: 60,
        cost: 4,
        description: 'Microtasks, layout thrashing, and profiling slow browser renders in DevTools.',
        ratings: [4, 4, 5],
        slots: [
          { id: 'sl-7past', start: tHistWeekly, learnerId: 'm4', bookingId: 'BK-SEED09' },
          { id: 'sl-7a', start: roundToQuarterHour(now + 2 * DAY + 7 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-7b', start: roundToQuarterHour(now + 4 * DAY + 5 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-8',
        title: 'Mock Behavioral & System Design Interview',
        mentorId: 'm1',
        category: 'Career & Prep',
        level: 'Advanced',
        duration: 60,
        cost: 5,
        description: '45-minute live mock interview followed by 15 minutes of concrete rubric feedback.',
        ratings: [5, 5, 5, 4],
        slots: [
          { id: 'sl-8a', start: roundToQuarterHour(now + 3 * DAY + 2 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-8b', start: roundToQuarterHour(now + 6 * DAY + 5 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-9',
        title: 'Prompt Engineering & Eval Harness Basics',
        mentorId: 'm4',
        category: 'Data & AI',
        level: 'Intermediate',
        duration: 60,
        cost: 4,
        description: 'Design reproducible LLM evaluation sets, rubric graders, and structured outputs.',
        ratings: [5, 5],
        slots: [
          { id: 'sl-9past', start: tHistMonthly, learnerId: 'm3', bookingId: 'BK-SEED10' },
          { id: 'sl-9a', start: roundToQuarterHour(now + 2 * DAY + 2 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-9b', start: roundToQuarterHour(now + 5 * DAY + 6 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-10',
        title: 'Public Speaking & Demo Day Pitch Polish',
        mentorId: 'm5',
        category: 'Communication',
        level: 'Intermediate',
        duration: 30,
        cost: 1,
        description: 'Tighten a 3-minute product demo, slide pacing, and technical Q&A answers.',
        ratings: [4, 5],
        slots: [
          { id: 'sl-10a', start: roundToQuarterHour(now + 1 * DAY + 9 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-10b', start: roundToQuarterHour(now + 4 * DAY + 1 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-11',
        title: 'Portfolio Storytelling & UX Case Studies',
        mentorId: 'm2',
        category: 'Design',
        level: 'Beginner',
        duration: 30,
        cost: 2,
        description: 'Turn class projects into concise case studies highlighting tradeoffs and impact.',
        ratings: [5, 5, 4],
        slots: [
          { id: 'sl-11a', start: tFullBook1, learnerId: 'm3', bookingId: 'BK-SEED06' },
          { id: 'sl-11b', start: tFullBook2, learnerId: 'm4', bookingId: 'BK-SEED07' }
        ]
      },
      {
        id: 'off-12',
        title: 'SQL Window Functions Intensive',
        mentorId: 'm4',
        category: 'Data & AI',
        level: 'Advanced',
        duration: 60,
        cost: 5,
        description: 'Cohort retention, running totals, and ranking queries using OVER() clauses.',
        ratings: [5, 4, 5],
        slots: [
          { id: 'sl-12a', start: tFullBook3, learnerId: 'm2', bookingId: 'BK-SEED08' }
        ]
      },
      {
        id: 'off-13',
        title: 'Git Rebasing, Bisect & Clean PR Workflows',
        mentorId: 'm5',
        category: 'Productivity & Tools',
        level: 'Beginner',
        duration: 30,
        cost: 1,
        description: 'Interactive rebase, cherry-pick, and git bisect for clean commit histories.',
        ratings: [4],
        slots: [
          { id: 'sl-13a', start: roundToQuarterHour(now + 2 * DAY + 9 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-13b', start: roundToQuarterHour(now + 6 * DAY + 1 * HOUR), learnerId: null, bookingId: null }
        ]
      },
      {
        id: 'off-14',
        title: 'Resume Tear-Down for Software & Product Roles',
        mentorId: 'm2',
        category: 'Career & Prep',
        level: 'Beginner',
        duration: 30,
        cost: 3,
        description: 'Line-by-line bullet rewrites focused on measurable engineering outcomes.',
        ratings: [5, 4, 5],
        slots: [
          { id: 'sl-14a', start: roundToQuarterHour(now + 3 * DAY + 7 * HOUR), learnerId: null, bookingId: null },
          { id: 'sl-14b', start: roundToQuarterHour(now + 5 * DAY + 2 * HOUR), learnerId: null, bookingId: null }
        ]
      }
    ];

    var bookings = [
      {
        id: 'BK-SEED01',
        offerId: 'off-2',
        slotId: 'sl-2a',
        learnerId: 'm1',
        mentorId: 'm2',
        start: tCompletedStart,
        end: tCompletedStart + 60 * MIN,
        cost: 2,
        status: 'Completed',
        rated: false,
        rating: null,
        createdAt: now - 48 * HOUR,
        completedAt: now - 25 * HOUR
      },
      {
        id: 'BK-SEED02',
        offerId: 'off-3',
        slotId: 'sl-3a',
        learnerId: 'm1',
        mentorId: 'm3',
        start: tHalfRefund,
        end: tHalfRefund + 60 * MIN,
        cost: 3,
        status: 'Booked',
        rated: false,
        rating: null,
        createdAt: now - 12 * HOUR,
        completedAt: null
      },
      {
        id: 'BK-SEED03',
        offerId: 'off-4',
        slotId: 'sl-4a',
        learnerId: 'm1',
        mentorId: 'm4',
        start: tFullRefund,
        end: tFullRefund + 30 * MIN,
        cost: 2,
        status: 'Booked',
        rated: false,
        rating: null,
        createdAt: now - 10 * HOUR,
        completedAt: null
      },
      {
        id: 'BK-SEED04',
        offerId: 'off-1',
        slotId: 'sl-1a',
        learnerId: 'm2',
        mentorId: 'm1',
        start: tCompletableNow,
        end: tCompletableNow + 60 * MIN,
        cost: 3,
        status: 'Booked',
        rated: false,
        rating: null,
        createdAt: now - 18 * HOUR,
        completedAt: null
      },
      {
        id: 'BK-SEED05',
        offerId: 'off-5',
        slotId: 'sl-5a',
        learnerId: 'm3',
        mentorId: 'm1',
        start: tFutureMentor,
        end: tFutureMentor + 30 * MIN,
        cost: 2,
        status: 'Booked',
        rated: false,
        rating: null,
        createdAt: now - 8 * HOUR,
        completedAt: null
      },
      {
        id: 'BK-SEED06',
        offerId: 'off-11',
        slotId: 'sl-11a',
        learnerId: 'm3',
        mentorId: 'm2',
        start: tFullBook1,
        end: tFullBook1 + 30 * MIN,
        cost: 2,
        status: 'Booked',
        rated: false,
        rating: null,
        createdAt: now - 6 * HOUR,
        completedAt: null
      },
      {
        id: 'BK-SEED07',
        offerId: 'off-11',
        slotId: 'sl-11b',
        learnerId: 'm4',
        mentorId: 'm2',
        start: tFullBook2,
        end: tFullBook2 + 30 * MIN,
        cost: 2,
        status: 'Booked',
        rated: false,
        rating: null,
        createdAt: now - 5 * HOUR,
        completedAt: null
      },
      {
        id: 'BK-SEED08',
        offerId: 'off-12',
        slotId: 'sl-12a',
        learnerId: 'm2',
        mentorId: 'm4',
        start: tFullBook3,
        end: tFullBook3 + 60 * MIN,
        cost: 5,
        status: 'Booked',
        rated: false,
        rating: null,
        createdAt: now - 4 * HOUR,
        completedAt: null
      },
      {
        id: 'BK-SEED09',
        offerId: 'off-7',
        slotId: 'sl-7past',
        learnerId: 'm4',
        mentorId: 'm3',
        start: tHistWeekly,
        end: tHistWeekly + 60 * MIN,
        cost: 4,
        status: 'Completed',
        rated: true,
        rating: 5,
        createdAt: tHistWeekly - 12 * HOUR,
        completedAt: tHistWeekly + 65 * MIN
      },
      {
        id: 'BK-SEED10',
        offerId: 'off-9',
        slotId: 'sl-9past',
        learnerId: 'm3',
        mentorId: 'm4',
        start: tHistMonthly,
        end: tHistMonthly + 60 * MIN,
        cost: 4,
        status: 'Completed',
        rated: true,
        rating: 5,
        createdAt: tHistMonthly - 12 * HOUR,
        completedAt: tHistMonthly + 65 * MIN
      }
    ];

    var ledger = [
      {
        id: 'LDG-SEED01',
        memberId: 'm1',
        type: 'booking',
        amount: -2,
        date: now - 48 * HOUR,
        bookingId: 'BK-SEED01',
        skillTitle: 'Figma Auto-Layout & Design Systems'
      },
      {
        id: 'LDG-SEED02',
        memberId: 'm2',
        type: 'earning',
        amount: 2,
        date: now - 25 * HOUR,
        bookingId: 'BK-SEED01',
        skillTitle: 'Figma Auto-Layout & Design Systems'
      },
      {
        id: 'LDG-SEED03',
        memberId: 'm1',
        type: 'booking',
        amount: -3,
        date: now - 12 * HOUR,
        bookingId: 'BK-SEED02',
        skillTitle: 'PostgreSQL Indexing & Query Tuning'
      },
      {
        id: 'LDG-SEED04',
        memberId: 'm1',
        type: 'booking',
        amount: -2,
        date: now - 10 * HOUR,
        bookingId: 'BK-SEED03',
        skillTitle: 'Pandas & Exploratory Data Analysis'
      },
      {
        id: 'LDG-SEED05',
        memberId: 'm2',
        type: 'booking',
        amount: -3,
        date: now - 18 * HOUR,
        bookingId: 'BK-SEED04',
        skillTitle: 'Python Asyncio & Concurrency Deep Dive'
      },
      {
        id: 'LDG-SEED06',
        memberId: 'm3',
        type: 'booking',
        amount: -2,
        date: now - 8 * HOUR,
        bookingId: 'BK-SEED05',
        skillTitle: 'Linux Shell & DevOps Productivity'
      },
      {
        id: 'LDG-SEED07',
        memberId: 'm3',
        type: 'booking',
        amount: -2,
        date: now - 6 * HOUR,
        bookingId: 'BK-SEED06',
        skillTitle: 'Portfolio Storytelling & UX Case Studies'
      },
      {
        id: 'LDG-SEED08',
        memberId: 'm4',
        type: 'booking',
        amount: -2,
        date: now - 5 * HOUR,
        bookingId: 'BK-SEED07',
        skillTitle: 'Portfolio Storytelling & UX Case Studies'
      },
      {
        id: 'LDG-SEED09',
        memberId: 'm2',
        type: 'booking',
        amount: -5,
        date: now - 4 * HOUR,
        bookingId: 'BK-SEED08',
        skillTitle: 'SQL Window Functions Intensive'
      },
      {
        id: 'LDG-SEED10',
        memberId: 'm4',
        type: 'booking',
        amount: -4,
        date: tHistWeekly - 12 * HOUR,
        bookingId: 'BK-SEED09',
        skillTitle: 'JavaScript Event Loop & DOM Performance'
      },
      {
        id: 'LDG-SEED11',
        memberId: 'm3',
        type: 'earning',
        amount: 4,
        date: tHistWeekly + 65 * MIN,
        bookingId: 'BK-SEED09',
        skillTitle: 'JavaScript Event Loop & DOM Performance'
      },
      {
        id: 'LDG-SEED12',
        memberId: 'm3',
        type: 'booking',
        amount: -4,
        date: tHistMonthly - 12 * HOUR,
        bookingId: 'BK-SEED10',
        skillTitle: 'Prompt Engineering & Eval Harness Basics'
      },
      {
        id: 'LDG-SEED13',
        memberId: 'm4',
        type: 'earning',
        amount: 4,
        date: tHistMonthly + 65 * MIN,
        bookingId: 'BK-SEED10',
        skillTitle: 'Prompt Engineering & Eval Harness Basics'
      }
    ];

    return {
      version: 3,
      seededAt: now,
      members: members,
      offers: offers,
      bookings: bookings,
      ledger: ledger,
      readNotifications: {}
    };
  }

  return {
    createSeedData: createSeedData
  };
});
