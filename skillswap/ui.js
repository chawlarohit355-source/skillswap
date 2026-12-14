(function () {
  'use strict';

  var Store = window.SkillSwapStore;
  if (!Store) return;

  // --- UI State ---
  var uiState = {
    view: 'overview',
    marketplace: {
      search: '',
      category: 'All',
      level: 'All',
      sortBy: 'rating_desc',
      layout: 'grid'
    },
    sessionsFilter: 'All',
    walletFilter: 'all',
    calendar: {
      mode: 'month',
      anchorDate: new Date(),
      selectedEventKey: null
    },
    mentorTab: 'bookings',
    leaderboardPeriod: 'weekly',
    offerFormDraft: {
      title: '',
      category: 'Programming',
      level: 'Beginner',
      duration: '60',
      cost: '2',
      description: '',
      slots: []
    },
    offerFormErrors: {},
    notifOpen: false,
    moreSheetOpen: false
  };

  var VIEW_META = {
    overview: { title: 'Overview', crumb: 'SkillSwap / Overview' },
    marketplace: { title: 'Explore Skills', crumb: 'SkillSwap / Explore Skills' },
    sessions: { title: 'My Sessions', crumb: 'SkillSwap / My Sessions' },
    calendar: { title: 'Calendar', crumb: 'SkillSwap / Calendar' },
    wallet: { title: 'Wallet', crumb: 'SkillSwap / Wallet' },
    mentor: { title: 'Mentor Desk', crumb: 'SkillSwap / Mentor Desk' },
    leaderboard: { title: 'Leaderboard', crumb: 'SkillSwap / Leaderboard' },
    settings: { title: 'Settings', crumb: 'SkillSwap / Settings' }
  };

  // --- DOM Helpers ---
  function $(id) {
    return document.getElementById(id);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateTime(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function formatDateShort(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    return d.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
  }

  function formatTimeShort(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    return d.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function formatRelativeTime(ts) {
    if (!ts) return '';
    var diffSec = Math.floor((Date.now() - ts) / 1000);
    if (diffSec < 60) return 'Just now';
    var diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return diffMin + 'm ago';
    var diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return diffHr + 'h ago';
    var diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return diffDay + 'd ago';
    return formatDateShort(ts);
  }

  function toDatetimeLocalValue(ts) {
    var d = new Date(ts);
    var pad = function (n) {
      return n < 10 ? '0' + n : String(n);
    };
    return (
      d.getFullYear() +
      '-' +
      pad(d.getMonth() + 1) +
      '-' +
      pad(d.getDate()) +
      'T' +
      pad(d.getHours()) +
      ':' +
      pad(d.getMinutes())
    );
  }

  function ensureDefaultDraftSlots() {
    if (!uiState.offerFormDraft.slots || uiState.offerFormDraft.slots.length === 0) {
      var tomorrow = new Date(Date.now() + 26 * 60 * 60 * 1000);
      tomorrow.setMinutes(0, 0, 0);
      uiState.offerFormDraft.slots = [toDatetimeLocalValue(tomorrow.getTime())];
    }
  }

  // --- Toasts ---
  function showToast(message, type) {
    var container = $('toast-container');
    if (!container) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (type === 'error' ? 'toast-error' : 'toast-success');
    el.innerHTML =
      '<span>' +
      esc(message) +
      '</span>' +
      '<button type="button" class="toast-close" aria-label="Dismiss">&times;</button>';
    var closeBtn = el.querySelector('.toast-close');
    var dismiss = function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    };
    closeBtn.addEventListener('click', dismiss);
    container.appendChild(el);
    setTimeout(dismiss, 4200);
  }

  // --- Modal ---
  function openModal(title, bodyHtml, actions) {
    var backdrop = $('modal-backdrop');
    var titleEl = $('modal-title');
    var bodyEl = $('modal-body');
    var actionsEl = $('modal-actions');
    if (!backdrop) return;

    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    actionsEl.innerHTML = '';

    (actions || []).forEach(function (act) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = act.className || 'btn btn-secondary';
      btn.textContent = act.label;
      if (act.disabled) btn.disabled = true;
      btn.addEventListener('click', function () {
        if (act.onClick) act.onClick();
      });
      actionsEl.appendChild(btn);
    });

    backdrop.hidden = false;
  }

  function closeModal() {
    var backdrop = $('modal-backdrop');
    if (backdrop) backdrop.hidden = true;
  }

  // --- Theme & Sidebar State ---
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
  }

  function applySidebarCollapsed(collapsed) {
    var shell = $('app-shell');
    var toggleBtn = $('sidebar-collapse-btn');
    if (!shell) return;
    if (collapsed) {
      shell.classList.add('sidebar-collapsed');
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.setAttribute('aria-label', 'Expand sidebar');
        toggleBtn.setAttribute('title', 'Expand sidebar');
      }
    } else {
      shell.classList.remove('sidebar-collapsed');
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', 'true');
        toggleBtn.setAttribute('aria-label', 'Collapse sidebar');
        toggleBtn.setAttribute('title', 'Collapse sidebar');
      }
    }
  }

  // --- Top-Level Portal Notification Panel (Root-Cause Clipping Fix) ---
  function positionNotificationPanel() {
    var panel = $('notif-panel');
    var btn = $('notif-btn');
    if (!panel || !btn || panel.hidden) return;

    if (window.innerWidth <= 768) {
      panel.style.top = '';
      panel.style.left = '';
      panel.style.right = '';
      panel.style.bottom = '';
      return;
    }

    var panelW = 380;
    var margin = 16;
    var rect = btn.getBoundingClientRect();
    var left = rect.right - panelW;
    if (left < margin) left = margin;
    if (left + panelW > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - panelW - margin);
    }
    var top = Math.min(rect.bottom + 8, Math.max(16, window.innerHeight - 240));

    panel.style.top = Math.round(top) + 'px';
    panel.style.left = Math.round(left) + 'px';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  }

  function renderNotifications() {
    var memberId = Store.getCurrentMemberId();
    var items = Store.getNotifications(memberId);
    var unreadCount = items.filter(function (n) {
      return !n.read;
    }).length;

    var dot = $('notif-count');
    if (dot) {
      dot.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
      dot.hidden = unreadCount === 0;
    }

    var badge = $('notif-unread-badge');
    if (badge) {
      badge.textContent = unreadCount + ' unread';
    }

    var markAllBtn = $('notif-mark-all-btn');
    if (markAllBtn) {
      markAllBtn.disabled = unreadCount === 0;
      markAllBtn.style.opacity = unreadCount === 0 ? '0.45' : '1';
    }

    var list = $('notif-panel-list');
    if (!list) return;

    if (items.length === 0) {
      list.innerHTML =
        '<div class="empty-state">' +
        '<h3>No notifications yet</h3>' +
        '<p>Bookings, refunds, credits earned, and rating prompts will appear here.</p>' +
        '</div>';
      return;
    }

    list.innerHTML = items
      .map(function (n) {
        var toneClass =
          n.tone === 'teal'
            ? 'badge-teal'
            : n.tone === 'amber'
            ? 'badge-amber'
            : n.tone === 'success'
            ? 'badge-success'
            : 'badge-navy';
        return (
          '<button type="button" class="notif-row ' +
          (n.read ? '' : 'unread') +
          '" data-notif-id="' +
          esc(n.id) +
          '" data-notif-view="' +
          esc(n.targetView || 'overview') +
          '">' +
          '<div class="notif-row-meta">' +
          '<span class="badge ' +
          toneClass +
          '">' +
          esc(n.type) +
          '</span>' +
          '<span>' +
          esc(formatRelativeTime(n.timestamp)) +
          '</span>' +
          '</div>' +
          '<div class="notif-row-title">' +
          esc(n.title) +
          '</div>' +
          '<div class="notif-row-body">' +
          esc(n.body) +
          '</div>' +
          '</button>'
        );
      })
      .join('');
  }

  function openNotifications() {
    closeMoreSheet();
    uiState.notifOpen = true;
    renderNotifications();
    var panel = $('notif-panel');
    var backdrop = $('notif-backdrop');
    var btn = $('notif-btn');
    if (backdrop) backdrop.hidden = false;
    if (panel) panel.hidden = false;
    if (btn) btn.setAttribute('aria-expanded', 'true');
    positionNotificationPanel();
  }

  function closeNotifications() {
    uiState.notifOpen = false;
    var panel = $('notif-panel');
    var backdrop = $('notif-backdrop');
    var btn = $('notif-btn');
    if (panel) panel.hidden = true;
    if (backdrop) backdrop.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  // --- Mobile More Sheet ---
  function openMoreSheet() {
    closeNotifications();
    uiState.moreSheetOpen = true;
    var sheet = $('more-sheet');
    var backdrop = $('more-sheet-backdrop');
    var btn = $('mobile-more-btn');
    if (backdrop) backdrop.hidden = false;
    if (sheet) sheet.hidden = false;
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }

  function closeMoreSheet() {
    uiState.moreSheetOpen = false;
    var sheet = $('more-sheet');
    var backdrop = $('more-sheet-backdrop');
    var btn = $('mobile-more-btn');
    if (sheet) sheet.hidden = true;
    if (backdrop) backdrop.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  // --- Chrome Synchronization ---
  function syncChrome() {
    var member = Store.getCurrentMember();
    var members = Store.getMembers();
    var balance = Store.calculateWalletBalance(member.id);
    var offers = Store.getOffers();
    var learnerBookings = Store.getLearnerBookings(member.id);
    var activeLearner = learnerBookings.filter(function (b) {
      return b.status === 'Booked';
    }).length;
    var mentorBookings = Store.getMentorBookings(member.id);
    var activeMentor = mentorBookings.filter(function (b) {
      return b.status === 'Booked';
    }).length;

    // Member dropdowns (desktop sidebar + mobile more sheet)
    var optionsHtml = members
      .map(function (m) {
        var bal = Store.calculateWalletBalance(m.id);
        return (
          '<option value="' +
          esc(m.id) +
          '"' +
          (m.id === member.id ? ' selected' : '') +
          '>' +
          esc(m.name) +
          ' (' +
          bal +
          ' cr)</option>'
        );
      })
      .join('');
    var desktopSelect = $('member-select');
    var mobileSelect = $('mobile-member-select');
    if (desktopSelect) desktopSelect.innerHTML = optionsHtml;
    if (mobileSelect) mobileSelect.innerHTML = optionsHtml;

    // Avatars & Name
    var sideAv = $('sidebar-member-avatar');
    var topAv = $('topbar-member-avatar');
    var topName = $('topbar-member-name');
    if (sideAv) {
      sideAv.textContent = member.avatar;
      sideAv.style.background = member.color || '#17365D';
    }
    if (topAv) {
      topAv.textContent = member.avatar;
      topAv.style.background = member.color || '#17365D';
    }
    if (topName) topName.textContent = member.name;

    // Balance chip
    var balVal = $('balance-chip-value');
    if (balVal) balVal.textContent = balance + ' cr';

    // Nav badges
    var mktBadge = $('nav-count-marketplace');
    var sesBadge = $('nav-count-sessions');
    var walBadge = $('nav-count-wallet');
    var menBadge = $('nav-count-mentor');
    if (mktBadge) mktBadge.textContent = String(offers.length);
    if (sesBadge) sesBadge.textContent = String(activeLearner);
    if (walBadge) walBadge.textContent = String(balance);
    if (menBadge) menBadge.textContent = String(activeMentor);

    // Header title & breadcrumb
    var meta = VIEW_META[uiState.view] || VIEW_META.overview;
    var titleEl = $('topbar-title');
    var crumbEl = $('topbar-breadcrumb');
    if (titleEl) titleEl.textContent = meta.title;
    if (crumbEl) crumbEl.textContent = meta.crumb;

    // Active nav states (sidebar, bottom nav, mobile sheet)
    document.querySelectorAll('.sidebar-item[data-view]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-view') === uiState.view);
    });
    document.querySelectorAll('.bottom-nav-item[data-view]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-view') === uiState.view);
    });
    var moreBtn = $('mobile-more-btn');
    if (moreBtn) {
      var inMore =
        uiState.view === 'overview' ||
        uiState.view === 'mentor' ||
        uiState.view === 'leaderboard' ||
        uiState.view === 'settings';
      moreBtn.classList.toggle('active', inMore);
    }
    document.querySelectorAll('.sheet-nav-btn[data-view]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-view') === uiState.view);
    });

    // Global search value sync
    var globalSearch = $('global-search-input');
    if (globalSearch && document.activeElement !== globalSearch) {
      globalSearch.value = uiState.marketplace.search;
    }

    renderNotifications();
  }

  function navigateTo(view) {
    if (!VIEW_META[view]) return;
    uiState.view = view;
    closeMoreSheet();
    closeNotifications();
    renderAll();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  // --- Shared Peer Skill Card Renderer ---
  function renderPeerCard(offer, currentMemberId) {
    var isOwn = offer.mentorId === currentMemberId;
    var ratingLabel =
      offer.ratingCount > 0
        ? '★ ' + offer.avgRating.toFixed(1) + ' (' + offer.ratingCount + ')'
        : 'New Mentor';

    var availabilityBadge = offer.isFullyBooked
      ? '<span class="badge badge-danger">Fully Booked</span>'
      : '<span class="badge badge-teal">' +
        offer.openSlotsCount +
        ' open slot' +
        (offer.openSlotsCount === 1 ? '' : 's') +
        '</span>';

    var learningHtml = '';
    if (offer.mentorLearning && offer.mentorLearning.length > 0) {
      learningHtml =
        '<div class="skill-tags-block">' +
        '<span>Wants to learn: <strong>' +
        esc(offer.mentorLearning.join(', ')) +
        '</strong></span>' +
        '</div>';
    }

    var actionBtn = '';
    if (isOwn) {
      actionBtn =
        '<button type="button" class="btn btn-locked btn-sm" data-own-offer-block="1">Your Offer</button>';
    } else if (offer.isFullyBooked) {
      actionBtn =
        '<button type="button" class="btn btn-secondary btn-sm" disabled>Fully Booked</button>';
    } else {
      actionBtn =
        '<button type="button" class="btn btn-primary btn-sm" data-open-offer="' +
        esc(offer.id) +
        '">Book Session</button>';
    }

    return (
      '<article class="peer-card">' +
      '<div class="peer-card-main">' +
      '<div class="peer-header">' +
      '<div class="peer-identity">' +
      '<span class="peer-avatar" style="background:' +
      esc(offer.mentorColor || '#17365D') +
      '">' +
      esc(offer.mentorAvatar) +
      '</span>' +
      '<div>' +
      '<div class="peer-name">' +
      esc(offer.mentorName) +
      '</div>' +
      '<div class="peer-role">' +
      esc(offer.mentorRole || 'Peer Mentor') +
      '</div>' +
      '</div>' +
      '</div>' +
      '<span class="badge badge-amber">' +
      esc(ratingLabel) +
      '</span>' +
      '</div>' +
      '<div style="margin-top:0.65rem;">' +
      '<h3 class="skill-heading">' +
      esc(offer.title) +
      '</h3>' +
      (offer.description
        ? '<p class="skill-desc" style="margin-top:0.25rem;">' + esc(offer.description) + '</p>'
        : '') +
      '</div>' +
      '<div class="badges-row" style="margin-top:0.65rem;">' +
      '<span class="badge badge-navy">' +
      esc(offer.category) +
      '</span>' +
      '<span class="badge">' +
      esc(offer.level) +
      '</span>' +
      '<span class="badge">' +
      esc(offer.duration) +
      ' min</span>' +
      availabilityBadge +
      '</div>' +
      (learningHtml ? '<div style="margin-top:0.55rem;">' + learningHtml + '</div>' : '') +
      '</div>' +
      '<div class="peer-card-actions">' +
      '<span class="price-tag">' +
      esc(offer.cost) +
      ' credit' +
      (offer.cost === 1 ? '' : 's') +
      '</span>' +
      actionBtn +
      '</div>' +
      '</article>'
    );
  }

  // --- Modals for Core Actions ---
  function openOfferBookingModal(offerId, preselectedSlotId) {
    var offer = Store.getOfferById(offerId);
    var memberId = Store.getCurrentMemberId();
    if (!offer) {
      showToast('Offer not found.', 'error');
      return;
    }

    if (offer.mentorId === memberId) {
      showToast('You cannot book your own offer.', 'error');
      return;
    }

    if (offer.openSlots.length === 0) {
      showToast('This offer is fully booked.', 'error');
      return;
    }

    var balance = Store.calculateWalletBalance(memberId);
    var slotOptions = offer.openSlots
      .map(function (sl) {
        var selected = preselectedSlotId && preselectedSlotId === sl.id ? ' selected' : '';
        return (
          '<option value="' +
          esc(sl.id) +
          '"' +
          selected +
          '>' +
          esc(formatDateTime(sl.start)) +
          ' (' +
          offer.duration +
          ' min)</option>'
        );
      })
      .join('');

    var bodyHtml =
      '<div style="display:flex; flex-direction:column; gap:0.75rem;">' +
      '<div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem;">' +
      '<div><strong>' +
      esc(offer.title) +
      '</strong><div style="font-size:0.8rem; color:var(--text-muted);">Mentor: ' +
      esc(offer.mentorName) +
      ' · ' +
      esc(offer.level) +
      ' · ' +
      esc(offer.duration) +
      ' min</div></div>' +
      '<span class="badge badge-navy">' +
      esc(offer.cost) +
      ' cr</span>' +
      '</div>' +
      '<div class="field-group">' +
      '<label for="modal-slot-select" class="field-label">Select an Open Time Slot</label>' +
      '<select id="modal-slot-select" class="select-control">' +
      slotOptions +
      '</select>' +
      '</div>' +
      '<div id="modal-booking-check" style="font-size:0.81rem; padding:0.55rem 0.7rem; border-radius:8px; background:var(--surface-subtle); border:1px solid var(--border);">' +
      'Your wallet balance: <strong>' +
      balance +
      ' cr</strong> → after booking: <strong>' +
      (balance - offer.cost) +
      ' cr</strong>.' +
      '</div>' +
      '</div>';

    openModal('Book Skill Session', bodyHtml, [
      {
        label: 'Cancel',
        className: 'btn btn-secondary',
        onClick: closeModal
      },
      {
        label: 'Confirm Booking (' + offer.cost + ' cr)',
        className: 'btn btn-primary',
        onClick: function () {
          var sel = $('modal-slot-select');
          var slotId = sel ? sel.value : offer.openSlots[0].id;
          var res = Store.createBooking(offer.id, slotId, memberId);
          if (res.ok) {
            closeModal();
            showToast(res.message, 'success');
            renderAll();
          } else {
            showToast(res.message, 'error');
            var box = $('modal-booking-check');
            if (box) {
              box.style.borderColor = 'var(--danger)';
              box.style.color = 'var(--danger)';
              box.textContent = res.message;
            }
          }
        }
      }
    ]);
  }

  function openCancelBookingModal(bookingId) {
    var memberId = Store.getCurrentMemberId();
    var bookings = Store.getLearnerBookings(memberId);
    var booking = bookings.find(function (b) {
      return b.id === bookingId;
    });
    if (!booking) return;

    var timeLeft = booking.start - Date.now();
    var isFull = timeLeft >= Store.TWO_HOURS_MS;
    var refundAmt = isFull ? booking.cost : Math.floor(booking.cost * 0.5);

    var policyText = isFull
      ? 'More than 2 hours before start — eligible for a <strong>full refund of ' +
        refundAmt +
        ' credit' +
        (refundAmt === 1 ? '' : 's') +
        '</strong>.'
      : 'Less than 2 hours before start — eligible for a <strong>50% late-cancel refund of ' +
        refundAmt +
        ' credit' +
        (refundAmt === 1 ? '' : 's') +
        '</strong> (floored).';

    var bodyHtml =
      '<p style="margin:0 0 0.65rem;">Cancel <strong>' +
      esc(booking.skillTitle) +
      '</strong> (<span class="mono">' +
      esc(booking.id) +
      '</span>) scheduled for <strong>' +
      esc(formatDateTime(booking.start)) +
      '</strong>?</p>' +
      '<div style="padding:0.65rem 0.8rem; border-radius:8px; background:var(--surface-subtle); border:1px solid var(--border); font-size:0.83rem;">' +
      policyText +
      '<br/>The time slot will immediately reopen for other learners.</div>';

    openModal('Cancel Session', bodyHtml, [
      { label: 'Keep Booking', className: 'btn btn-secondary', onClick: closeModal },
      {
        label: 'Confirm Cancellation',
        className: 'btn btn-danger',
        onClick: function () {
          var res = Store.cancelBooking(booking.id, memberId);
          closeModal();
          showToast(res.message, res.ok ? 'success' : 'error');
          renderAll();
        }
      }
    ]);
  }

  function openResetDemoModal() {
    openModal(
      'Reset Demo Data',
      '<p style="margin:0;">This restores all 5 demo members, 14 offers, bookings, and ledger entries with fresh time slots relative to right now. Your custom changes will be cleared.</p>',
      [
        { label: 'Cancel', className: 'btn btn-secondary', onClick: closeModal },
        {
          label: 'Reset Demo',
          className: 'btn btn-danger',
          onClick: function () {
            var res = Store.resetDemo();
            closeModal();
            uiState.marketplace.search = '';
            uiState.marketplace.category = 'All';
            uiState.marketplace.level = 'All';
            showToast(res.message, 'success');
            renderAll();
          }
        }
      ]
    );
  }

  // --- VIEW 1: Overview ---
  function renderOverviewView() {
    var member = Store.getCurrentMember();
    var data = Store.getDashboardData(member.id);
    var rec = Store.getReconciliation(member.id);

    var upcomingHtml = '';
    if (data.upcomingSessions.length === 0) {
      upcomingHtml =
        '<div class="empty-state">' +
        '<h3>No upcoming sessions</h3>' +
        '<p>Browse Explore Skills to book your next peer learning session.</p>' +
        '</div>';
    } else {
      upcomingHtml =
        '<div class="list-rows">' +
        data.upcomingSessions
          .map(function (b) {
            var isMentor = b.mentorId === member.id;
            var canComplete = isMentor && Date.now() >= b.start;
            var actionHtml = isMentor
              ? '<button type="button" class="btn btn-teal btn-sm" data-complete-booking="' +
                esc(b.id) +
                '"' +
                (canComplete ? '' : ' disabled title="Available at session start time"') +
                '>Mark Completed</button>'
              : '<button type="button" class="btn btn-outline-danger btn-sm" data-cancel-booking="' +
                esc(b.id) +
                '">Cancel</button>';

            return (
              '<div class="list-row">' +
              '<div>' +
              '<div style="font-weight:700; font-size:0.89rem;">' +
              esc(b.skillTitle) +
              '</div>' +
              '<div style="font-size:0.78rem; color:var(--text-muted);">' +
              (isMentor ? 'Learner: ' + esc(b.learnerName) : 'Mentor: ' + esc(b.mentorName)) +
              ' · ' +
              esc(formatDateTime(b.start)) +
              ' · <span class="mono">' +
              esc(b.id) +
              '</span></div>' +
              '</div>' +
              '<div style="display:flex; align-items:center; gap:0.5rem;">' +
              '<span class="badge ' +
              (isMentor ? 'badge-teal' : 'badge-navy') +
              '">' +
              (isMentor ? 'Teaching' : 'Learning') +
              '</span>' +
              actionHtml +
              '</div>' +
              '</div>'
            );
          })
          .join('') +
        '</div>';
    }

    var activityHtml = '';
    if (data.recentActivity.length === 0) {
      activityHtml =
        '<div class="empty-state">' +
        '<h3>No credit activity yet</h3>' +
        '<p>You start with 10 time credits. Book or complete a session to see ledger entries.</p>' +
        '</div>';
    } else {
      activityHtml =
        '<div class="list-rows">' +
        data.recentActivity
          .map(function (tx) {
            var pos = tx.amount >= 0;
            return (
              '<div class="list-row">' +
              '<div>' +
              '<div style="font-weight:600; font-size:0.85rem;">' +
              esc(tx.skillTitle) +
              '</div>' +
              '<div style="font-size:0.76rem; color:var(--text-muted);">' +
              esc(tx.type.toUpperCase()) +
              ' · ' +
              esc(formatDateTime(tx.date)) +
              '</div>' +
              '</div>' +
              '<span class="' +
              (pos ? 'amount-pos' : 'amount-neg') +
              '">' +
              (pos ? '+' : '') +
              esc(tx.amount) +
              ' cr</span>' +
              '</div>'
            );
          })
          .join('') +
        '</div>';
    }

    var recommendedHtml = data.recommendedSkills
      .map(function (o) {
        return renderPeerCard(o, member.id);
      })
      .join('');

    return (
      '<div class="page-bar">' +
      '<div>' +
      '<div style="font-size:1.05rem; font-weight:700;">Welcome back, ' +
      esc(member.name) +
      '</div>' +
      '<p class="page-sub">' +
      esc(member.role) +
      ' · ' +
      esc(rec.formulaText) +
      '</p>' +
      '</div>' +
      '<div style="display:flex; gap:0.5rem; flex-wrap:wrap;">' +
      '<button type="button" class="btn btn-primary btn-sm" data-nav-jump="marketplace">Explore Skills</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-nav-jump="mentor">Offer a Skill</button>' +
      '</div>' +
      '</div>' +
      '<section class="stats-strip">' +
      '<div class="stat-tile">' +
      '<div class="stat-label">Time Credits</div>' +
      '<div class="stat-val">' +
      esc(data.balance) +
      ' cr</div>' +
      '<div class="stat-note">Earned +' +
      esc(data.totalEarned) +
      ' · Spent -' +
      esc(data.totalSpent) +
      '</div>' +
      '</div>' +
      '<div class="stat-tile">' +
      '<div class="stat-label">Active Learner Bookings</div>' +
      '<div class="stat-val">' +
      esc(data.activeBookingsCount) +
      ' / 3</div>' +
      '<div class="stat-note">Max 3 active sessions</div>' +
      '</div>' +
      '<div class="stat-tile">' +
      '<div class="stat-label">Completed Sessions</div>' +
      '<div class="stat-val">' +
      esc(data.skillsLearned + data.skillsTaught) +
      '</div>' +
      '<div class="stat-note">' +
      esc(data.skillsLearned) +
      ' learned · ' +
      esc(data.skillsTaught) +
      ' taught</div>' +
      '</div>' +
      '<div class="stat-tile">' +
      '<div class="stat-label">Mentor Actions Ready</div>' +
      '<div class="stat-val">' +
      esc(data.readyToCompleteCount) +
      '</div>' +
      '<div class="stat-note">Ready to mark completed</div>' +
      '</div>' +
      '</section>' +
      '<div class="split-2">' +
      '<section class="surface-box">' +
      '<div class="surface-header">' +
      '<h2 class="surface-title">Upcoming Schedule</h2>' +
      '<button type="button" class="btn-link" data-nav-jump="sessions">View all</button>' +
      '</div>' +
      upcomingHtml +
      '</section>' +
      '<section class="surface-box">' +
      '<div class="surface-header">' +
      '<h2 class="surface-title">Recent Credit Ledger</h2>' +
      '<button type="button" class="btn-link" data-nav-jump="wallet">Open Wallet</button>' +
      '</div>' +
      activityHtml +
      '</section>' +
      '</div>' +
      '<section class="surface-box">' +
      '<div class="surface-header">' +
      '<h2 class="surface-title">Recommended Open Sessions</h2>' +
      '<button type="button" class="btn-link" data-nav-jump="marketplace">Browse all offers</button>' +
      '</div>' +
      '<div class="cards-grid">' +
      recommendedHtml +
      '</div>' +
      '</section>'
    );
  }

  // --- VIEW 2: Explore Skills (Marketplace) ---
  function renderMarketplaceView() {
    var memberId = Store.getCurrentMemberId();
    var categories = ['All'].concat(Store.getCategories());
    var levels = ['All'].concat(Store.VALID_LEVELS);
    var offers = Store.getOffers(uiState.marketplace);

    var catOpts = categories
      .map(function (c) {
        return (
          '<option value="' +
          esc(c) +
          '"' +
          (uiState.marketplace.category === c ? ' selected' : '') +
          '>' +
          esc(c === 'All' ? 'All Categories' : c) +
          '</option>'
        );
      })
      .join('');

    var levelOpts = levels
      .map(function (l) {
        return (
          '<option value="' +
          esc(l) +
          '"' +
          (uiState.marketplace.level === l ? ' selected' : '') +
          '>' +
          esc(l === 'All' ? 'All Levels' : l) +
          '</option>'
        );
      })
      .join('');

    var sortOpts = [
      { v: 'rating_desc', l: 'Rating: High to Low' },
      { v: 'rating_asc', l: 'Rating: Low to High' },
      { v: 'cost_asc', l: 'Cost: Low to High' },
      { v: 'cost_desc', l: 'Cost: High to Low' }
    ]
      .map(function (s) {
        return (
          '<option value="' +
          s.v +
          '"' +
          (uiState.marketplace.sortBy === s.v ? ' selected' : '') +
          '>' +
          s.l +
          '</option>'
        );
      })
      .join('');

    var gridHtml = '';
    if (offers.length === 0) {
      gridHtml =
        '<div class="surface-box"><div class="empty-state">' +
        '<h3>No matching skill offers</h3>' +
        '<p>Try clearing your search or adjusting category and level filters.</p>' +
        '<button type="button" class="btn btn-secondary btn-sm" id="clear-mkt-filters" style="margin-top:0.75rem;">Clear Filters</button>' +
        '</div></div>';
    } else {
      gridHtml =
        '<div class="cards-grid ' +
        (uiState.marketplace.layout === 'list' ? 'list-mode' : '') +
        '">' +
        offers
          .map(function (o) {
            return renderPeerCard(o, memberId);
          })
          .join('') +
        '</div>';
    }

    return (
      '<div class="page-bar">' +
      '<div>' +
      '<div style="font-weight:700;">Peer Skill Marketplace</div>' +
      '<p class="page-sub">Showing ' +
      offers.length +
      ' skill offer' +
      (offers.length === 1 ? '' : 's') +
      ' · Book directly with time credits (1–5 cr)</p>' +
      '</div>' +
      '<button type="button" class="btn btn-teal btn-sm" data-nav-jump="mentor">+ Publish Offer</button>' +
      '</div>' +
      '<div class="filter-toolbar">' +
      '<div class="field-group">' +
      '<label for="mkt-search" class="field-label">Search Skill or Mentor</label>' +
      '<input id="mkt-search" type="search" class="input-control" placeholder="e.g. React, Priya, SQL..." value="' +
      esc(uiState.marketplace.search) +
      '" />' +
      '</div>' +
      '<div class="field-group">' +
      '<label for="mkt-category" class="field-label">Category</label>' +
      '<select id="mkt-category" class="select-control">' +
      catOpts +
      '</select>' +
      '</div>' +
      '<div class="field-group">' +
      '<label for="mkt-level" class="field-label">Level</label>' +
      '<select id="mkt-level" class="select-control">' +
      levelOpts +
      '</select>' +
      '</div>' +
      '<div class="field-group">' +
      '<label for="mkt-sort" class="field-label">Sort By</label>' +
      '<select id="mkt-sort" class="select-control">' +
      sortOpts +
      '</select>' +
      '</div>' +
      '<div class="view-toggle" role="group" aria-label="Layout">' +
      '<button type="button" class="view-toggle-btn ' +
      (uiState.marketplace.layout === 'grid' ? 'active' : '') +
      '" data-mkt-layout="grid">Grid</button>' +
      '<button type="button" class="view-toggle-btn ' +
      (uiState.marketplace.layout === 'list' ? 'active' : '') +
      '" data-mkt-layout="list">List</button>' +
      '</div>' +
      '</div>' +
      gridHtml
    );
  }

  // --- VIEW 3: My Sessions ---
  function renderSessionsView() {
    var memberId = Store.getCurrentMemberId();
    var all = Store.getLearnerBookings(memberId);
    var activeCount = all.filter(function (b) {
      return b.status === 'Booked';
    }).length;

    var filtered =
      uiState.sessionsFilter === 'All'
        ? all
        : all.filter(function (b) {
            return b.status === uiState.sessionsFilter;
          });

    var tabsHtml = ['All', 'Booked', 'Completed', 'Cancelled']
      .map(function (st) {
        return (
          '<button type="button" class="view-toggle-btn ' +
          (uiState.sessionsFilter === st ? 'active' : '') +
          '" data-session-filter="' +
          st +
          '">' +
          st +
          '</button>'
        );
      })
      .join('');

    var bodyHtml = '';
    if (filtered.length === 0) {
      bodyHtml =
        '<div class="empty-state">' +
        '<h3>No ' +
        (uiState.sessionsFilter === 'All' ? '' : uiState.sessionsFilter.toLowerCase() + ' ') +
        'sessions</h3>' +
        '<p>Bookings you make as a learner will appear here with cancellation and rating controls.</p>' +
        '<button type="button" class="btn btn-primary btn-sm" data-nav-jump="marketplace" style="margin-top:0.75rem;">Explore Skills</button>' +
        '</div>';
    } else {
      bodyHtml =
        '<div class="list-rows">' +
        filtered
          .map(function (b) {
            var statusClass =
              b.status === 'Booked'
                ? 'badge-navy'
                : b.status === 'Completed'
                ? 'badge-success'
                : 'badge-danger';

            var controls = '';
            if (b.status === 'Booked') {
              var isFull = b.start - Date.now() >= Store.TWO_HOURS_MS;
              controls =
                '<div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">' +
                '<span class="badge">' +
                (isFull ? '100% refund window' : '50% late-cancel window') +
                '</span>' +
                '<button type="button" class="btn btn-outline-danger btn-sm" data-cancel-booking="' +
                esc(b.id) +
                '">Cancel Session</button>' +
                '</div>';
            } else if (b.status === 'Completed' && !b.rated) {
              controls =
                '<div class="rating-controls">' +
                '<select class="select-control" style="width:auto; padding:0.32rem 0.55rem; font-size:0.8rem;" data-rating-select="' +
                esc(b.id) +
                '" aria-label="Select rating">' +
                '<option value="5">5 ★</option>' +
                '<option value="4">4 ★</option>' +
                '<option value="3">3 ★</option>' +
                '<option value="2">2 ★</option>' +
                '<option value="1">1 ★</option>' +
                '</select>' +
                '<button type="button" class="btn btn-teal btn-sm" data-submit-rating="' +
                esc(b.id) +
                '">Submit Rating</button>' +
                '</div>';
            } else if (b.status === 'Completed' && b.rated) {
              controls = '<span class="badge badge-amber">Rated ' + esc(b.rating) + '/5 ★</span>';
            }

            return (
              '<div class="list-row">' +
              '<div>' +
              '<div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">' +
              '<strong style="font-size:0.93rem;">' +
              esc(b.skillTitle) +
              '</strong>' +
              '<span class="badge ' +
              statusClass +
              '">' +
              esc(b.status) +
              '</span>' +
              '<span class="mono" style="color:var(--text-muted);">' +
              esc(b.id) +
              '</span>' +
              '</div>' +
              '<div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.2rem;">' +
              'Mentor: ' +
              esc(b.mentorName) +
              ' · ' +
              esc(formatDateTime(b.start)) +
              ' · ' +
              esc(b.duration) +
              ' min · ' +
              esc(b.cost) +
              ' cr' +
              '</div>' +
              '</div>' +
              controls +
              '</div>'
            );
          })
          .join('') +
        '</div>';
    }

    return (
      '<div class="page-bar">' +
      '<div>' +
      '<div style="font-weight:700;">Learner Bookings (' +
      activeCount +
      ' / 3 Active)</div>' +
      '<p class="page-sub">Cancel ≥2h before start for a full refund, or &lt;2h for 50% (floored). Rate completed sessions once.</p>' +
      '</div>' +
      '<div class="view-toggle">' +
      tabsHtml +
      '</div>' +
      '</div>' +
      '<section class="surface-box">' +
      bodyHtml +
      '</section>'
    );
  }

  // --- VIEW 4: Calendar ---
  function getEventKey(ev) {
    return ev.eventType + ':' + ev.id;
  }

  function sameDay(d1, d2) {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  }

  function renderCalendarView() {
    var memberId = Store.getCurrentMemberId();
    var events = Store.getCalendarEvents(memberId);
    var anchor = new Date(uiState.calendar.anchorDate.getTime());
    var today = new Date();
    var mode = uiState.calendar.mode;

    var selectedEvent =
      events.find(function (e) {
        return getEventKey(e) === uiState.calendar.selectedEventKey;
      }) ||
      events.find(function (e) {
        return e.eventType === 'booking' && e.status === 'Booked';
      }) ||
      events[0] ||
      null;

    if (selectedEvent) {
      uiState.calendar.selectedEventKey = getEventKey(selectedEvent);
    }

    var pillHtml = function (ev) {
      var cls =
        ev.eventType === 'available'
          ? 'ev-available'
          : ev.status === 'Booked'
          ? 'ev-booked'
          : ev.status === 'Completed'
          ? 'ev-completed'
          : 'ev-cancelled';
      return (
        '<button type="button" class="cal-event-pill ' +
        cls +
        '" data-cal-event="' +
        esc(getEventKey(ev)) +
        '" title="' +
        esc(ev.title) +
        '">' +
        esc(formatTimeShort(ev.start)) +
        ' ' +
        esc(ev.title) +
        '</button>'
      );
    };

    var rangeLabel = '';
    var calGridHtml = '';

    if (mode === 'month') {
      rangeLabel = anchor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      var firstOfMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
      var startDay = new Date(firstOfMonth);
      startDay.setDate(1 - firstOfMonth.getDay());

      var headers = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
        .map(function (w) {
          return '<div class="cal-weekday">' + w + '</div>';
        })
        .join('');

      var cells = [];
      for (var i = 0; i < 42; i++) {
        var cellDate = new Date(startDay);
        cellDate.setDate(startDay.getDate() + i);
        var dayEvents = events.filter(function (ev) {
          return sameDay(new Date(ev.start), cellDate);
        });
        var isOther = cellDate.getMonth() !== anchor.getMonth();
        var isToday = sameDay(cellDate, today);
        cells.push(
          '<div class="cal-day-cell ' +
            (isOther ? 'other-month' : '') +
            ' ' +
            (isToday ? 'is-today' : '') +
            '">' +
            '<div class="cal-day-num">' +
            cellDate.getDate() +
            '</div>' +
            dayEvents.slice(0, 3).map(pillHtml).join('') +
            (dayEvents.length > 3
              ? '<div style="font-size:0.68rem; color:var(--text-muted);">+' +
                (dayEvents.length - 3) +
                ' more</div>'
              : '') +
            '</div>'
        );
      }
      calGridHtml = '<div class="cal-month-grid">' + headers + cells.join('') + '</div>';
    } else if (mode === 'week') {
      var weekStart = new Date(anchor);
      weekStart.setDate(anchor.getDate() - anchor.getDay());
      var weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      rangeLabel = formatDateShort(weekStart.getTime()) + ' – ' + formatDateShort(weekEnd.getTime());

      var cols = [];
      for (var w = 0; w < 7; w++) {
        var d = new Date(weekStart);
        d.setDate(weekStart.getDate() + w);
        var evs = events.filter(function (ev) {
          return sameDay(new Date(ev.start), d);
        });
        cols.push(
          '<div class="cal-week-col">' +
            '<div class="cal-day-num" style="margin-bottom:0.2rem;">' +
            esc(d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })) +
            '</div>' +
            (evs.length > 0
              ? evs.map(pillHtml).join('')
              : '<span style="font-size:0.72rem; color:var(--text-muted);">No slots</span>') +
            '</div>'
        );
      }
      calGridHtml = '<div class="cal-week-grid">' + cols.join('') + '</div>';
    } else {
      rangeLabel = anchor.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric'
      });
      var dayEvs = events.filter(function (ev) {
        return sameDay(new Date(ev.start), anchor);
      });
      calGridHtml =
        dayEvs.length === 0
          ? '<div class="empty-state"><h3>No events on this day</h3><p>Use Prev/Next or switch to Month/Week to view scheduled sessions and open slots.</p></div>'
          : '<div class="list-rows">' +
            dayEvs
              .map(function (ev) {
                return (
                  '<div class="list-row">' +
                  '<div><strong>' +
                  esc(formatTimeShort(ev.start)) +
                  ' · ' +
                  esc(ev.title) +
                  '</strong><div style="font-size:0.78rem; color:var(--text-muted);">' +
                  esc(ev.mentorName) +
                  ' · ' +
                  esc(ev.status) +
                  '</div></div>' +
                  '<button type="button" class="btn btn-secondary btn-sm" data-cal-event="' +
                  esc(getEventKey(ev)) +
                  '">Inspect</button>' +
                  '</div>'
                );
              })
              .join('') +
            '</div>';
    }

    var detailHtml = '';
    if (!selectedEvent) {
      detailHtml =
        '<div class="empty-state"><h3>Select a slot or session</h3><p>Click any event on the calendar to inspect or book.</p></div>';
    } else {
      var actionBtn = '';
      if (selectedEvent.eventType === 'available') {
        if (selectedEvent.isOwnOffer) {
          actionBtn =
            '<button type="button" class="btn btn-locked btn-sm" data-own-offer-block="1">Your Offer</button>';
        } else {
          actionBtn =
            '<button type="button" class="btn btn-primary btn-sm" data-open-offer="' +
            esc(selectedEvent.offerId) +
            '" data-preselect-slot="' +
            esc(selectedEvent.slotId) +
            '">Book This Slot (' +
            esc(selectedEvent.cost) +
            ' cr)</button>';
        }
      } else if (selectedEvent.status === 'Booked' && selectedEvent.role === 'learner') {
        actionBtn =
          '<button type="button" class="btn btn-outline-danger btn-sm" data-cancel-booking="' +
          esc(selectedEvent.bookingId) +
          '">Cancel Session</button>';
      } else if (selectedEvent.status === 'Booked' && selectedEvent.role === 'mentor') {
        var canComplete = Date.now() >= selectedEvent.start;
        actionBtn =
          '<button type="button" class="btn btn-teal btn-sm" data-complete-booking="' +
          esc(selectedEvent.bookingId) +
          '"' +
          (canComplete ? '' : ' disabled title="Available once session starts"') +
          '>Mark Completed</button>';
      }

      detailHtml =
        '<div style="display:flex; flex-direction:column; gap:0.65rem;">' +
        '<div class="badges-row">' +
        '<span class="badge badge-navy">' +
        esc(selectedEvent.status) +
        '</span>' +
        '<span class="badge">' +
        esc(selectedEvent.category || 'Session') +
        '</span>' +
        '<span class="badge badge-teal">' +
        esc(selectedEvent.cost) +
        ' cr</span>' +
        '</div>' +
        '<h3 style="margin:0; font-size:1rem;">' +
        esc(selectedEvent.title) +
        '</h3>' +
        '<div style="font-size:0.83rem; color:var(--text-secondary);">' +
        '<div><strong>When:</strong> ' +
        esc(formatDateTime(selectedEvent.start)) +
        ' (' +
        esc(selectedEvent.duration) +
        ' min)</div>' +
        '<div><strong>Mentor:</strong> ' +
        esc(selectedEvent.mentorName) +
        '</div>' +
        (selectedEvent.learnerName
          ? '<div><strong>Learner:</strong> ' + esc(selectedEvent.learnerName) + '</div>'
          : '') +
        (selectedEvent.bookingId
          ? '<div><strong>Booking ID:</strong> <span class="mono">' +
            esc(selectedEvent.bookingId) +
            '</span></div>'
          : '') +
        '</div>' +
        (actionBtn ? '<div style="margin-top:0.3rem;">' + actionBtn + '</div>' : '') +
        '</div>';
    }

    return (
      '<div class="calendar-layout">' +
      '<section class="surface-box">' +
      '<div class="cal-toolbar">' +
      '<div style="display:flex; align-items:center; gap:0.4rem;">' +
      '<button type="button" class="btn btn-secondary btn-sm" id="cal-prev">&larr;</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="cal-today">Today</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="cal-next">&rarr;</button>' +
      '<strong style="margin-left:0.4rem; font-size:0.95rem;">' +
      esc(rangeLabel) +
      '</strong>' +
      '</div>' +
      '<div class="view-toggle">' +
      ['month', 'week', 'day']
        .map(function (m) {
          return (
            '<button type="button" class="view-toggle-btn ' +
            (mode === m ? 'active' : '') +
            '" data-cal-mode="' +
            m +
            '">' +
            m.charAt(0).toUpperCase() +
            m.slice(1) +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      '</div>' +
      '<div class="cal-legend">' +
      '<span><i class="legend-dot" style="background:var(--teal);"></i>Available</span>' +
      '<span><i class="legend-dot" style="background:var(--navy);"></i>Booked</span>' +
      '<span><i class="legend-dot" style="background:var(--success);"></i>Completed</span>' +
      '<span><i class="legend-dot" style="background:var(--danger);"></i>Cancelled</span>' +
      '</div>' +
      '<div class="cal-scroll-wrap">' +
      calGridHtml +
      '</div>' +
      '</section>' +
      '<aside class="surface-box">' +
      '<div class="surface-header"><h2 class="surface-title">Slot &amp; Session Details</h2></div>' +
      detailHtml +
      '</aside>' +
      '</div>'
    );
  }

  // --- VIEW 5: Credit Wallet ---
  function renderWalletView() {
    var memberId = Store.getCurrentMemberId();
    var analytics = Store.getWalletAnalytics(memberId);
    var rec = Store.getReconciliation(memberId);
    var entries = Store.getLedger(memberId, uiState.walletFilter);

    var filterBtns = [
      { k: 'all', l: 'All' },
      { k: 'booking', l: 'Bookings' },
      { k: 'refund', l: 'Refunds' },
      { k: 'earning', l: 'Earnings' }
    ]
      .map(function (f) {
        return (
          '<button type="button" class="view-toggle-btn ' +
          (uiState.walletFilter === f.k ? 'active' : '') +
          '" data-wallet-filter="' +
          f.k +
          '">' +
          f.l +
          '</button>'
        );
      })
      .join('');

    var tableHtml = '';
    if (entries.length === 0) {
      tableHtml =
        '<div class="empty-state">' +
        '<h3>No ledger transactions yet</h3>' +
        '<p>Every booking deduction, refund, and mentoring earning is recorded here and reconciled from your 10 starting credits.</p>' +
        '</div>';
    } else {
      tableHtml =
        '<div class="table-wrap">' +
        '<table class="data-table">' +
        '<thead><tr><th>Date</th><th>Type</th><th>Session / Booking ID</th><th>Amount</th></tr></thead>' +
        '<tbody>' +
        entries
          .map(function (tx) {
            var pos = tx.amount >= 0;
            var typeBadge =
              tx.type === 'earning'
                ? 'badge-success'
                : tx.type === 'refund'
                ? 'badge-teal'
                : 'badge-navy';
            return (
              '<tr>' +
              '<td>' +
              esc(formatDateTime(tx.date)) +
              '</td>' +
              '<td><span class="badge ' +
              typeBadge +
              '">' +
              esc(tx.type) +
              '</span></td>' +
              '<td><strong>' +
              esc(tx.skillTitle) +
              '</strong> <span class="mono" style="color:var(--text-muted);">(' +
              esc(tx.bookingId) +
              ')</span></td>' +
              '<td class="' +
              (pos ? 'amount-pos' : 'amount-neg') +
              '">' +
              (pos ? '+' : '') +
              esc(tx.amount) +
              ' cr</td>' +
              '</tr>'
            );
          })
          .join('') +
        '</tbody></table></div>';
    }

    return (
      '<section class="wallet-card-navy">' +
      '<div>' +
      '<div class="wallet-eyebrow">Available Time Credits</div>' +
      '<div class="wallet-balance-figure">' +
      esc(analytics.balance) +
      ' credits</div>' +
      '<div class="reconcile-chip">Reconciliation: ' +
      esc(rec.formulaText) +
      '</div>' +
      '</div>' +
      '<div style="display:flex; gap:0.5rem; flex-wrap:wrap;">' +
      '<button type="button" class="btn btn-teal btn-sm" id="export-csv-btn">Export CSV</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-nav-jump="marketplace">Spend Credits</button>' +
      '</div>' +
      '</section>' +
      '<section class="wallet-stats-3">' +
      '<div class="stat-tile">' +
      '<div class="stat-label">Total Earned (Mentoring)</div>' +
      '<div class="stat-val" style="color:var(--success);">+' +
      esc(analytics.totalEarned) +
      ' cr</div>' +
      '<div class="stat-note">' +
      esc(analytics.completedTeaching) +
      ' completed teaching session' +
      (analytics.completedTeaching === 1 ? '' : 's') +
      '</div>' +
      '</div>' +
      '<div class="stat-tile">' +
      '<div class="stat-label">Total Spent (Bookings)</div>' +
      '<div class="stat-val" style="color:var(--navy);">-' +
      esc(analytics.totalSpent) +
      ' cr</div>' +
      '<div class="stat-note">' +
      esc(analytics.completedLearning) +
      ' completed learning session' +
      (analytics.completedLearning === 1 ? '' : 's') +
      '</div>' +
      '</div>' +
      '<div class="stat-tile">' +
      '<div class="stat-label">Refunds Received</div>' +
      '<div class="stat-val" style="color:var(--teal-hover);">+' +
      esc(analytics.totalRefunded) +
      ' cr</div>' +
      '<div class="stat-note">' +
      esc(analytics.transactionCount) +
      ' total ledger entries</div>' +
      '</div>' +
      '</section>' +
      '<section class="surface-box">' +
      '<div class="surface-header">' +
      '<h2 class="surface-title">Transaction Ledger</h2>' +
      '<div class="view-toggle">' +
      filterBtns +
      '</div>' +
      '</div>' +
      tableHtml +
      '</section>'
    );
  }

  // --- VIEW 6: Mentor Desk ---
  function renderMentorView() {
    ensureDefaultDraftSlots();
    var memberId = Store.getCurrentMemberId();
    var mentorBookings = Store.getMentorBookings(memberId);
    var mentorOffers = Store.getMentorOffers(memberId);
    var ratedBookings = mentorBookings.filter(function (b) {
      return b.status === 'Completed' && b.rated;
    });

    var draft = uiState.offerFormDraft;
    var errs = uiState.offerFormErrors || {};

    var catOpts = Store.VALID_CATEGORIES.map(function (c) {
      return (
        '<option value="' +
        esc(c) +
        '"' +
        (draft.category === c ? ' selected' : '') +
        '>' +
        esc(c) +
        '</option>'
      );
    }).join('');

    var levelOpts = Store.VALID_LEVELS.map(function (l) {
      return (
        '<option value="' +
        esc(l) +
        '"' +
        (draft.level === l ? ' selected' : '') +
        '>' +
        esc(l) +
        '</option>'
      );
    }).join('');

    var slotInputsHtml = draft.slots
      .map(function (val, idx) {
        return (
          '<div class="slot-input-row">' +
          '<input type="datetime-local" class="input-control offer-slot-input" data-slot-idx="' +
          idx +
          '" value="' +
          esc(val) +
          '" />' +
          (draft.slots.length > 1
            ? '<button type="button" class="icon-btn icon-btn-sm" data-remove-slot="' +
              idx +
              '" aria-label="Remove slot">&times;</button>'
            : '') +
          '</div>'
        );
      })
      .join('');

    var rightContent = '';
    if (uiState.mentorTab === 'bookings') {
      if (mentorBookings.length === 0) {
        rightContent =
          '<div class="empty-state"><h3>No incoming bookings yet</h3><p>When learners book your skill offers, they will appear here sorted by start time.</p></div>';
      } else {
        rightContent =
          '<div class="list-rows">' +
          mentorBookings
            .map(function (b) {
              var statusClass =
                b.status === 'Booked'
                  ? 'badge-navy'
                  : b.status === 'Completed'
                  ? 'badge-success'
                  : 'badge-danger';
              var canComplete = b.status === 'Booked' && Date.now() >= b.start;
              var actionHtml = '';
              if (b.status === 'Booked') {
                actionHtml =
                  '<button type="button" class="btn btn-teal btn-sm" data-complete-booking="' +
                  esc(b.id) +
                  '"' +
                  (canComplete ? '' : ' disabled title="Available once session start time arrives"') +
                  '>Mark Completed (+' +
                  esc(b.cost) +
                  ' cr)</button>';
              } else if (b.status === 'Completed') {
                actionHtml =
                  '<span class="badge badge-success">Earned +' + esc(b.cost) + ' cr</span>';
              }

              return (
                '<div class="list-row">' +
                '<div>' +
                '<div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">' +
                '<strong>' +
                esc(b.skillTitle) +
                '</strong>' +
                '<span class="badge ' +
                statusClass +
                '">' +
                esc(b.status) +
                '</span>' +
                '<span class="mono" style="color:var(--text-muted);">' +
                esc(b.id) +
                '</span>' +
                '</div>' +
                '<div style="font-size:0.79rem; color:var(--text-muted); margin-top:0.2rem;">' +
                'Learner: ' +
                esc(b.learnerName) +
                ' · ' +
                esc(formatDateTime(b.start)) +
                ' · ' +
                esc(b.duration) +
                ' min' +
                '</div>' +
                '</div>' +
                actionHtml +
                '</div>'
              );
            })
            .join('') +
          '</div>';
      }
    } else if (uiState.mentorTab === 'offers') {
      if (mentorOffers.length === 0) {
        rightContent =
          '<div class="empty-state"><h3>You have not published any offers</h3><p>Use the form on the left to create your first skill offer.</p></div>';
      } else {
        rightContent =
          '<div class="list-rows">' +
          mentorOffers
            .map(function (o) {
              return (
                '<div class="list-row">' +
                '<div>' +
                '<strong>' +
                esc(o.title) +
                '</strong>' +
                '<div style="font-size:0.79rem; color:var(--text-muted);">' +
                esc(o.category) +
                ' · ' +
                esc(o.level) +
                ' · ' +
                esc(o.duration) +
                ' min · ' +
                esc(o.cost) +
                ' cr</div>' +
                '</div>' +
                '<div class="badges-row">' +
                '<span class="badge ' +
                (o.openSlotsCount > 0 ? 'badge-teal' : 'badge-danger') +
                '">' +
                o.openSlotsCount +
                ' / ' +
                o.totalSlots +
                ' open</span>' +
                '<span class="badge badge-amber">' +
                (o.ratingCount > 0 ? '★ ' + o.avgRating.toFixed(1) : 'No ratings') +
                '</span>' +
                '</div>' +
                '</div>'
              );
            })
            .join('') +
          '</div>';
      }
    } else {
      if (ratedBookings.length === 0) {
        rightContent =
          '<div class="empty-state"><h3>No learner ratings yet</h3><p>Ratings from your completed sessions will show up here.</p></div>';
      } else {
        rightContent =
          '<div class="list-rows">' +
          ratedBookings
            .map(function (b) {
              return (
                '<div class="list-row">' +
                '<div>' +
                '<strong>' +
                esc(b.skillTitle) +
                '</strong>' +
                '<div style="font-size:0.79rem; color:var(--text-muted);">Rated by ' +
                esc(b.learnerName) +
                ' · ' +
                esc(formatDateShort(b.completedAt || b.end)) +
                '</div>' +
                '</div>' +
                '<span class="badge badge-amber">' +
                esc(b.rating) +
                ' / 5 ★</span>' +
                '</div>'
              );
            })
            .join('') +
          '</div>';
      }
    }

    return (
      '<div class="mentor-grid">' +
      '<section class="surface-box">' +
      '<div class="surface-header"><h2 class="surface-title">Publish a Skill Offer</h2></div>' +
      '<form id="create-offer-form" novalidate style="display:flex; flex-direction:column; gap:0.75rem;">' +
      '<div class="field-group">' +
      '<label for="offer-title" class="field-label">Skill Title</label>' +
      '<input id="offer-title" type="text" class="input-control" placeholder="e.g. React Hooks & State Workshop" value="' +
      esc(draft.title) +
      '" />' +
      '<div class="field-error">' +
      esc(errs.title || '') +
      '</div>' +
      '</div>' +
      '<div class="form-row-2">' +
      '<div class="field-group">' +
      '<label for="offer-category" class="field-label">Category</label>' +
      '<select id="offer-category" class="select-control">' +
      catOpts +
      '</select>' +
      '<div class="field-error">' +
      esc(errs.category || '') +
      '</div>' +
      '</div>' +
      '<div class="field-group">' +
      '<label for="offer-level" class="field-label">Level</label>' +
      '<select id="offer-level" class="select-control">' +
      levelOpts +
      '</select>' +
      '<div class="field-error">' +
      esc(errs.level || '') +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="form-row-2">' +
      '<div class="field-group">' +
      '<label for="offer-duration" class="field-label">Duration</label>' +
      '<select id="offer-duration" class="select-control">' +
      '<option value="30"' +
      (String(draft.duration) === '30' ? ' selected' : '') +
      '>30 minutes</option>' +
      '<option value="60"' +
      (String(draft.duration) === '60' ? ' selected' : '') +
      '>60 minutes</option>' +
      '</select>' +
      '<div class="field-error">' +
      esc(errs.duration || '') +
      '</div>' +
      '</div>' +
      '<div class="field-group">' +
      '<label for="offer-cost" class="field-label">Credit Cost (1–5)</label>' +
      '<input id="offer-cost" type="number" min="1" max="5" step="1" class="input-control" value="' +
      esc(draft.cost) +
      '" />' +
      '<div class="field-error">' +
      esc(errs.cost || '') +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="field-group">' +
      '<label for="offer-desc" class="field-label">Short Description</label>' +
      '<textarea id="offer-desc" rows="2" class="textarea-control" placeholder="What will learners practice in this session?">' +
      esc(draft.description) +
      '</textarea>' +
      '</div>' +
      '<div class="field-group">' +
      '<div style="display:flex; align-items:center; justify-content:space-between;">' +
      '<span class="field-label">Future Time Slots</span>' +
      '<button type="button" class="btn-link" id="add-slot-btn">+ Add Slot</button>' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:0.45rem;">' +
      slotInputsHtml +
      '</div>' +
      '<div class="field-error">' +
      esc(errs.slots || '') +
      '</div>' +
      '</div>' +
      '<button type="submit" class="btn btn-primary" style="width:100%;">Publish Offer</button>' +
      '</form>' +
      '</section>' +
      '<section class="surface-box">' +
      '<div class="surface-header">' +
      '<h2 class="surface-title">Mentor Operations</h2>' +
      '<div class="view-toggle">' +
      '<button type="button" class="view-toggle-btn ' +
      (uiState.mentorTab === 'bookings' ? 'active' : '') +
      '" data-mentor-tab="bookings">Incoming (' +
      mentorBookings.length +
      ')</button>' +
      '<button type="button" class="view-toggle-btn ' +
      (uiState.mentorTab === 'offers' ? 'active' : '') +
      '" data-mentor-tab="offers">My Offers (' +
      mentorOffers.length +
      ')</button>' +
      '<button type="button" class="view-toggle-btn ' +
      (uiState.mentorTab === 'ratings' ? 'active' : '') +
      '" data-mentor-tab="ratings">Ratings (' +
      ratedBookings.length +
      ')</button>' +
      '</div>' +
      '</div>' +
      rightContent +
      '</section>' +
      '</div>'
    );
  }

  // --- VIEW 7: Leaderboard ---
  function renderLeaderboardView() {
    var rows = Store.getLeaderboard(uiState.leaderboardPeriod);
    var top3 = rows.slice(0, 3);
    // Display podium order: #2, #1, #3
    var podiumOrder = [top3[1], top3[0], top3[2]].filter(Boolean);

    var periodBtns = [
      { k: 'weekly', l: 'Weekly (7d)' },
      { k: 'monthly', l: 'Monthly (30d)' },
      { k: 'all', l: 'All-Time' }
    ]
      .map(function (p) {
        return (
          '<button type="button" class="view-toggle-btn ' +
          (uiState.leaderboardPeriod === p.k ? 'active' : '') +
          '" data-lb-period="' +
          p.k +
          '">' +
          p.l +
          '</button>'
        );
      })
      .join('');

    var podiumHtml = podiumOrder
      .map(function (m) {
        return (
          '<div class="podium-card ' +
          (m.rank === 1 ? 'rank-1' : '') +
          '">' +
          '<span class="badge ' +
          (m.rank === 1 ? 'badge-teal' : 'badge-navy') +
          '">#' +
          m.rank +
          '</span>' +
          '<span class="podium-avatar" style="background:' +
          esc(m.color || '#17365D') +
          '">' +
          esc(m.avatar) +
          '</span>' +
          '<div style="font-weight:700; font-size:0.94rem;">' +
          esc(m.name) +
          '</div>' +
          '<div style="font-size:0.76rem; color:var(--text-muted);">' +
          esc(m.role) +
          '</div>' +
          '<div style="font-size:0.84rem; font-weight:700; margin-top:0.2rem;">' +
          m.completedSessions +
          ' completed · +' +
          m.earnedCredits +
          ' cr</div>' +
          '<span class="badge badge-amber">' +
          (m.ratingCount > 0 ? '★ ' + m.avgRating.toFixed(1) : 'No ratings') +
          '</span>' +
          '</div>'
        );
      })
      .join('');

    var tableRows = rows
      .map(function (r) {
        return (
          '<tr>' +
          '<td><strong>#' +
          r.rank +
          '</strong></td>' +
          '<td><strong>' +
          esc(r.name) +
          '</strong><div style="font-size:0.75rem; color:var(--text-muted);">' +
          esc(r.role) +
          '</div></td>' +
          '<td>' +
          r.completedSessions +
          '</td>' +
          '<td class="amount-pos">+' +
          r.earnedCredits +
          ' cr</td>' +
          '<td>' +
          (r.ratingCount > 0 ? '★ ' + r.avgRating.toFixed(1) + ' (' + r.ratingCount + ')' : '—') +
          '</td>' +
          '<td>' +
          r.offerCount +
          '</td>' +
          '</tr>'
        );
      })
      .join('');

    return (
      '<div class="page-bar">' +
      '<div>' +
      '<div style="font-weight:700;">Mentor Leaderboard</div>' +
      '<p class="page-sub">Rankings computed strictly from completed mentoring sessions and verified credits earned.</p>' +
      '</div>' +
      '<div class="view-toggle">' +
      periodBtns +
      '</div>' +
      '</div>' +
      '<section class="podium-grid">' +
      podiumHtml +
      '</section>' +
      '<section class="surface-box">' +
      '<div class="surface-header"><h2 class="surface-title">All Mentors</h2></div>' +
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      '<thead><tr><th>Rank</th><th>Mentor</th><th>Completed</th><th>Credits Earned</th><th>Avg Rating</th><th>Offers</th></tr></thead>' +
      '<tbody>' +
      tableRows +
      '</tbody>' +
      '</table>' +
      '</div>' +
      '</section>'
    );
  }

  // --- VIEW 8: Settings ---
  function renderSettingsView() {
    var theme = Store.getTheme();
    var collapsed = Store.getSidebarCollapsed();
    var member = Store.getCurrentMember();
    var rec = Store.getReconciliation(member.id);

    return (
      '<section class="surface-box" style="max-width:740px;">' +
      '<div class="surface-header"><h2 class="surface-title">Workspace Preferences</h2></div>' +
      '<div class="list-rows">' +
      '<div class="list-row">' +
      '<div>' +
      '<strong>Appearance Theme</strong>' +
      '<div style="font-size:0.8rem; color:var(--text-muted);">Light commercial theme is default; switch to Dark if preferred.</div>' +
      '</div>' +
      '<div class="view-toggle">' +
      '<button type="button" class="view-toggle-btn ' +
      (theme === 'light' ? 'active' : '') +
      '" data-set-theme="light">Light</button>' +
      '<button type="button" class="view-toggle-btn ' +
      (theme === 'dark' ? 'active' : '') +
      '" data-set-theme="dark">Dark</button>' +
      '</div>' +
      '</div>' +
      '<div class="list-row">' +
      '<div>' +
      '<strong>Desktop Sidebar Layout</strong>' +
      '<div style="font-size:0.8rem; color:var(--text-muted);">Persisted in localStorage across navigation and page reloads.</div>' +
      '</div>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="settings-toggle-sidebar">' +
      (collapsed ? 'Expand Sidebar' : 'Collapse Sidebar') +
      '</button>' +
      '</div>' +
      '<div class="list-row">' +
      '<div>' +
      '<strong>Student Identification</strong>' +
      '<div style="font-size:0.8rem; color:var(--text-muted);">Displayed in the application header on desktop and mobile.</div>' +
      '</div>' +
      '<span class="roll-badge">Student Roll No. 2601040055</span>' +
      '</div>' +
      '<div class="list-row">' +
      '<div>' +
      '<strong>Active Demo Member</strong>' +
      '<div style="font-size:0.8rem; color:var(--text-muted);">' +
      esc(member.name) +
      ' · ' +
      esc(rec.formulaText) +
      '</div>' +
      '</div>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-nav-jump="wallet">Inspect Wallet</button>' +
      '</div>' +
      '<div class="list-row">' +
      '<div>' +
      '<strong>Reset Seed Data</strong>' +
      '<div style="font-size:0.8rem; color:var(--text-muted);">Regenerates all demo offers and slots relative to the current clock.</div>' +
      '</div>' +
      '<button type="button" class="btn btn-outline-danger btn-sm" id="settings-reset-btn">Reset Demo Data</button>' +
      '</div>' +
      '</div>' +
      '</section>'
    );
  }

  // --- Main Render Dispatcher ---
  function renderMain() {
    var main = $('app-main');
    if (!main) return;
    var html = '';
    if (uiState.view === 'overview') html = renderOverviewView();
    else if (uiState.view === 'marketplace') html = renderMarketplaceView();
    else if (uiState.view === 'sessions') html = renderSessionsView();
    else if (uiState.view === 'calendar') html = renderCalendarView();
    else if (uiState.view === 'wallet') html = renderWalletView();
    else if (uiState.view === 'mentor') html = renderMentorView();
    else if (uiState.view === 'leaderboard') html = renderLeaderboardView();
    else if (uiState.view === 'settings') html = renderSettingsView();

    main.innerHTML = html;
  }

  function renderAll() {
    syncChrome();
    renderMain();
  }

  // --- Event Binding ---
  function bindEvents() {
    // Desktop sidebar navigation
    document.querySelectorAll('.sidebar-item[data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        navigateTo(btn.getAttribute('data-view'));
      });
    });

    // Mobile bottom navigation
    document.querySelectorAll('.bottom-nav-item[data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        navigateTo(btn.getAttribute('data-view'));
      });
    });

    // Mobile More sheet nav
    document.querySelectorAll('.sheet-nav-btn[data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        navigateTo(btn.getAttribute('data-view'));
      });
    });

    var moreBtn = $('mobile-more-btn');
    if (moreBtn) {
      moreBtn.addEventListener('click', function () {
        if (uiState.moreSheetOpen) closeMoreSheet();
        else openMoreSheet();
      });
    }
    var moreClose = $('more-sheet-close');
    var moreBackdrop = $('more-sheet-backdrop');
    if (moreClose) moreClose.addEventListener('click', closeMoreSheet);
    if (moreBackdrop) moreBackdrop.addEventListener('click', closeMoreSheet);

    // Brand click -> Overview
    var brandBtn = $('brand-home-btn');
    if (brandBtn) {
      brandBtn.addEventListener('click', function () {
        navigateTo('overview');
      });
    }

    // Sidebar edge collapse toggle
    var collapseBtn = $('sidebar-collapse-btn');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', function () {
        var next = !Store.getSidebarCollapsed();
        Store.setSidebarCollapsed(next);
        applySidebarCollapsed(next);
      });
    }

    // Clicking avatar when collapsed expands sidebar
    var avatarTrigger = $('sidebar-avatar-trigger');
    if (avatarTrigger) {
      avatarTrigger.addEventListener('click', function () {
        if (Store.getSidebarCollapsed()) {
          Store.setSidebarCollapsed(false);
          applySidebarCollapsed(false);
          var sel = $('member-select');
          if (sel) sel.focus();
        }
      });
    }

    // Member switchers
    var handleMemberSwitch = function (memberId) {
      var res = Store.setCurrentMember(memberId);
      if (res.ok) {
        showToast(res.message, 'success');
        closeMoreSheet();
        renderAll();
      }
    };
    var desktopSelect = $('member-select');
    var mobileSelect = $('mobile-member-select');
    if (desktopSelect) {
      desktopSelect.addEventListener('change', function (e) {
        handleMemberSwitch(e.target.value);
      });
    }
    if (mobileSelect) {
      mobileSelect.addEventListener('change', function (e) {
        handleMemberSwitch(e.target.value);
      });
    }

    // Balance chip -> Wallet
    var balChip = $('balance-chip');
    if (balChip) {
      balChip.addEventListener('click', function () {
        navigateTo('wallet');
      });
    }

    // Reset Demo buttons
    var resetBtn = $('reset-demo-btn');
    var mobileResetBtn = $('mobile-reset-btn');
    if (resetBtn) resetBtn.addEventListener('click', openResetDemoModal);
    if (mobileResetBtn) {
      mobileResetBtn.addEventListener('click', function () {
        closeMoreSheet();
        openResetDemoModal();
      });
    }

    // Global search input -> Explore Skills
    var globalSearch = $('global-search-input');
    if (globalSearch) {
      globalSearch.addEventListener('input', function (e) {
        uiState.marketplace.search = e.target.value;
        if (uiState.view !== 'marketplace') {
          uiState.view = 'marketplace';
        }
        renderAll();
      });
    }

    // Notifications portal controls
    var notifBtn = $('notif-btn');
    var notifClose = $('notif-close-btn');
    var notifBackdrop = $('notif-backdrop');
    var notifMarkAll = $('notif-mark-all-btn');
    var notifList = $('notif-panel-list');

    if (notifBtn) {
      notifBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (uiState.notifOpen) closeNotifications();
        else openNotifications();
      });
    }
    if (notifClose) notifClose.addEventListener('click', closeNotifications);
    if (notifBackdrop) notifBackdrop.addEventListener('click', closeNotifications);
    if (notifMarkAll) {
      notifMarkAll.addEventListener('click', function () {
        var res = Store.markAllNotificationsRead(Store.getCurrentMemberId());
        renderNotifications();
        showToast(res.message, 'success');
      });
    }
    if (notifList) {
      notifList.addEventListener('click', function (e) {
        var row = e.target.closest('.notif-row');
        if (!row) return;
        var notifId = row.getAttribute('data-notif-id');
        var targetView = row.getAttribute('data-notif-view') || 'overview';
        Store.markNotificationRead(Store.getCurrentMemberId(), notifId);
        closeNotifications();
        navigateTo(targetView);
      });
    }

    // Modal close handlers
    var modalCloseX = $('modal-close-x');
    var modalBackdrop = $('modal-backdrop');
    if (modalCloseX) modalCloseX.addEventListener('click', closeModal);
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', function (e) {
        if (e.target === modalBackdrop) closeModal();
      });
    }

    // Escape key & resize handler
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeNotifications();
        closeMoreSheet();
        closeModal();
      }
    });
    window.addEventListener('resize', function () {
      if (uiState.notifOpen) positionNotificationPanel();
    });

    // Delegated main content interactions
    var main = $('app-main');
    if (!main) return;

    main.addEventListener('click', function (e) {
      var target = e.target.closest('button');
      if (!target) return;

      if (target.hasAttribute('data-nav-jump')) {
        navigateTo(target.getAttribute('data-nav-jump'));
        return;
      }

      if (target.hasAttribute('data-own-offer-block')) {
        showToast('You cannot book your own offer.', 'error');
        return;
      }

      if (target.hasAttribute('data-open-offer')) {
        openOfferBookingModal(
          target.getAttribute('data-open-offer'),
          target.getAttribute('data-preselect-slot')
        );
        return;
      }

      if (target.hasAttribute('data-cancel-booking')) {
        openCancelBookingModal(target.getAttribute('data-cancel-booking'));
        return;
      }

      if (target.hasAttribute('data-complete-booking')) {
        var bId = target.getAttribute('data-complete-booking');
        var res = Store.completeSession(bId, Store.getCurrentMemberId());
        showToast(res.message, res.ok ? 'success' : 'error');
        renderAll();
        return;
      }

      if (target.hasAttribute('data-submit-rating')) {
        var rId = target.getAttribute('data-submit-rating');
        var sel = main.querySelector('[data-rating-select="' + rId + '"]');
        var val = sel ? Number(sel.value) : 5;
        var rRes = Store.submitRating(rId, val, Store.getCurrentMemberId());
        showToast(rRes.message, rRes.ok ? 'success' : 'error');
        renderAll();
        return;
      }

      if (target.hasAttribute('data-mkt-layout')) {
        uiState.marketplace.layout = target.getAttribute('data-mkt-layout');
        renderMain();
        return;
      }

      if (target.id === 'clear-mkt-filters') {
        uiState.marketplace.search = '';
        uiState.marketplace.category = 'All';
        uiState.marketplace.level = 'All';
        renderAll();
        return;
      }

      if (target.hasAttribute('data-session-filter')) {
        uiState.sessionsFilter = target.getAttribute('data-session-filter');
        renderMain();
        return;
      }

      if (target.hasAttribute('data-wallet-filter')) {
        uiState.walletFilter = target.getAttribute('data-wallet-filter');
        renderMain();
        return;
      }

      if (target.id === 'export-csv-btn') {
        var csv = Store.exportLedgerCsv(Store.getCurrentMemberId());
        var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'skillswap-ledger-' + Store.getCurrentMemberId() + '.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('Ledger exported to CSV.', 'success');
        return;
      }

      // Calendar controls
      if (target.hasAttribute('data-cal-mode')) {
        uiState.calendar.mode = target.getAttribute('data-cal-mode');
        renderMain();
        return;
      }
      if (target.id === 'cal-today') {
        uiState.calendar.anchorDate = new Date();
        renderMain();
        return;
      }
      if (target.id === 'cal-prev' || target.id === 'cal-next') {
        var dir = target.id === 'cal-next' ? 1 : -1;
        var d = new Date(uiState.calendar.anchorDate.getTime());
        if (uiState.calendar.mode === 'month') d.setMonth(d.getMonth() + dir);
        else if (uiState.calendar.mode === 'week') d.setDate(d.getDate() + dir * 7);
        else d.setDate(d.getDate() + dir);
        uiState.calendar.anchorDate = d;
        renderMain();
        return;
      }
      if (target.hasAttribute('data-cal-event')) {
        uiState.calendar.selectedEventKey = target.getAttribute('data-cal-event');
        renderMain();
        return;
      }

      // Mentor desk controls
      if (target.hasAttribute('data-mentor-tab')) {
        uiState.mentorTab = target.getAttribute('data-mentor-tab');
        renderMain();
        return;
      }
      if (target.id === 'add-slot-btn') {
        syncOfferFormDraftFromDom();
        var nextTs = Date.now() + (26 + uiState.offerFormDraft.slots.length * 4) * 60 * 60 * 1000;
        var nd = new Date(nextTs);
        nd.setMinutes(0, 0, 0);
        uiState.offerFormDraft.slots.push(toDatetimeLocalValue(nd.getTime()));
        renderMain();
        return;
      }
      if (target.hasAttribute('data-remove-slot')) {
        syncOfferFormDraftFromDom();
        var idx = Number(target.getAttribute('data-remove-slot'));
        uiState.offerFormDraft.slots.splice(idx, 1);
        renderMain();
        return;
      }

      // Leaderboard period
      if (target.hasAttribute('data-lb-period')) {
        uiState.leaderboardPeriod = target.getAttribute('data-lb-period');
        renderMain();
        return;
      }

      // Settings controls
      if (target.hasAttribute('data-set-theme')) {
        var nextTheme = Store.setTheme(target.getAttribute('data-set-theme'));
        applyTheme(nextTheme);
        renderMain();
        return;
      }
      if (target.id === 'settings-toggle-sidebar') {
        var nextCol = !Store.getSidebarCollapsed();
        Store.setSidebarCollapsed(nextCol);
        applySidebarCollapsed(nextCol);
        renderMain();
        return;
      }
      if (target.id === 'settings-reset-btn') {
        openResetDemoModal();
      }
    });

    // Marketplace filters & form inputs
    main.addEventListener('input', function (e) {
      if (e.target.id === 'mkt-search') {
        uiState.marketplace.search = e.target.value;
        var pos = e.target.selectionStart;
        renderAll();
        var input = $('mkt-search');
        if (input) {
          input.focus();
          if (typeof pos === 'number') input.setSelectionRange(pos, pos);
        }
      }
    });

    main.addEventListener('change', function (e) {
      if (e.target.id === 'mkt-category') {
        uiState.marketplace.category = e.target.value;
        renderMain();
      } else if (e.target.id === 'mkt-level') {
        uiState.marketplace.level = e.target.value;
        renderMain();
      } else if (e.target.id === 'mkt-sort') {
        uiState.marketplace.sortBy = e.target.value;
        renderMain();
      }
    });

    main.addEventListener('submit', function (e) {
      if (e.target.id !== 'create-offer-form') return;
      e.preventDefault();
      syncOfferFormDraftFromDom();

      var draft = uiState.offerFormDraft;
      var res = Store.createOffer(
        {
          title: draft.title,
          category: draft.category,
          level: draft.level,
          duration: Number(draft.duration),
          cost: Number(draft.cost),
          description: draft.description,
          slots: draft.slots
        },
        Store.getCurrentMemberId()
      );

      if (!res.ok) {
        uiState.offerFormErrors = res.errors || {};
        showToast(res.message, 'error');
        renderMain();
        return;
      }

      uiState.offerFormErrors = {};
      uiState.offerFormDraft = {
        title: '',
        category: 'Programming',
        level: 'Beginner',
        duration: '60',
        cost: '2',
        description: '',
        slots: []
      };
      ensureDefaultDraftSlots();
      showToast(res.message, 'success');
      renderAll();
    });
  }

  function syncOfferFormDraftFromDom() {
    var t = $('offer-title');
    var c = $('offer-category');
    var l = $('offer-level');
    var d = $('offer-duration');
    var cost = $('offer-cost');
    var desc = $('offer-desc');
    if (t) uiState.offerFormDraft.title = t.value;
    if (c) uiState.offerFormDraft.category = c.value;
    if (l) uiState.offerFormDraft.level = l.value;
    if (d) uiState.offerFormDraft.duration = d.value;
    if (cost) uiState.offerFormDraft.cost = cost.value;
    if (desc) uiState.offerFormDraft.description = desc.value;

    var slotInputs = document.querySelectorAll('.offer-slot-input');
    if (slotInputs.length > 0) {
      uiState.offerFormDraft.slots = Array.prototype.map.call(slotInputs, function (inp) {
        return inp.value;
      });
    }
  }

  // --- Init ---
  applyTheme(Store.getTheme());
  applySidebarCollapsed(Store.getSidebarCollapsed());
  ensureDefaultDraftSlots();
  bindEvents();
  renderAll();
})();
