/* Overview page: reminders and upcoming ceremonies.
   The "Coming up next" task list is filled by tasks.js. */
(() => {
  const app = window.WedPlan;
  if (!app?.profile) return;
  const { escape, list, dateLabel, daysUntil } = app;
  const storage = window.WedPlanStorage;

  /* "Start here": the step-by-step guide (steps are defined in app.js), so an empty Overview isn't a blank page.
     The next step is highlighted; it disappears once every step is done. Hiding it with × shrinks it to one
     line in the same place, so the guide can always be opened again (user testing: people closed it, then wanted it back). */
  function renderGuide() {
    const node = document.querySelector('#start-guide');
    if (!node) return;
    const steps = app.guideSteps();
    const doneCount = steps.filter(step => step.done).length;
    if (doneCount === steps.length) { node.hidden = true; return; }
    const next = steps.findIndex(step => !step.done);
    node.hidden = false;
    const hidden = storage?.get('guideHidden', false);
    node.classList.toggle('is-collapsed', Boolean(hidden));
    if (hidden) {
      node.innerHTML = `<div class="start-guide-head"><h2 id="start-guide-title">Step-by-step guide <span>· ${doneCount} of ${steps.length} done</span></h2>
        <button class="secondary-button guide-show" type="button" data-guide="show" aria-label="Show the step-by-step guide">Show <span aria-hidden="true">›</span></button></div>`;
      return;
    }
    // Compact: one short row per step (user testing: the big guide filled the whole phone screen)
    node.innerHTML = `<div class="start-guide-head"><h2 id="start-guide-title">${doneCount ? 'Next step' : 'Start here'} <span>· ${doneCount} of ${steps.length} done</span></h2>
        <button class="guide-close" type="button" data-guide="hide" aria-label="Hide the start guide">×</button></div>
      <ol class="start-steps">${steps.map((step, i) => {
        const mark = `<span class="start-step-mark" aria-hidden="true">${step.done ? '✓' : i + 1}</span>`;
        return step.done
          ? `<li class="start-step is-done">${mark}<span class="start-step-title">${step.title}<span class="visually-hidden"> (done)</span></span></li>`
          : `<li><a class="start-step${i === next ? ' is-next' : ''}" href="${step.href}">${mark}<span class="start-step-title">${step.title}${i === next ? `<small>${step.hint}</small>` : ''}</span>${i === next ? '<span class="start-step-go">Start <span aria-hidden="true">›</span></span>' : '<span class="start-step-arrow" aria-hidden="true">›</span>'}</a></li>`;
      }).join('')}</ol>`;
  }
  document.querySelector('#start-guide')?.addEventListener('click', event => {
    const action = event.target.closest('[data-guide]')?.dataset.guide;
    if (action === 'hide') {
      storage?.set('guideHidden', true);
      renderGuide();
      app.showToast('Guide hidden. Tap Show to open it again.', { label: 'Undo', run: () => { storage?.remove('guideHidden'); renderGuide(); } });
    }
    if (action === 'show') {
      // Bring back the list here and the step bars on the other pages
      storage?.remove('guideHidden');
      try { sessionStorage.removeItem('wedplan-guide-later'); } catch { /* ignore */ }
      renderGuide();
      document.querySelector('#start-guide .start-step.is-next')?.focus();
    }
  });

  /* First visit: the wedding poster comes first, so the couple sees their names, date and countdown
     (user testing: that moment is what makes people feel the app is theirs). After a short pause a small
     card grows in at the bottom, without darkening the poster, and offers step 1 of the guide.
     "Hide" shrinks it to a small "Show" pill that stays on the Overview until a ceremony is added;
     welcomeSeen remembers that it was hidden, so later visits start with the pill. */
  function showWelcome() {
    if (list('events').length) return;
    const first = app.profile?.[app.mySide === 'groom' ? 'groomName' : 'brideName']?.split(' ')[0] || '';
    const steps = app.guideSteps();
    const sheet = document.createElement('dialog');
    sheet.className = 'welcome-sheet';
    sheet.id = 'welcome-sheet';
    sheet.setAttribute('aria-labelledby', 'welcome-title');
    sheet.innerHTML = `<div class="welcome-sheet-head"><h2 id="welcome-title"><span aria-hidden="true">✿</span> Welcome${first ? `, ${escape(first)}` : ''}!</h2>
        <button class="welcome-hide" type="button" data-welcome="hide">Hide <span aria-hidden="true">▾</span></button></div>
      <p>Let’s plan your wedding together in ${steps.length} short steps.</p>
      <ol class="welcome-dots" aria-label="${steps.length} steps">${steps.map((step, n) => `<li${n === 0 ? ' class="is-next"' : ''} title="${escape(step.title)}"><span class="visually-hidden">${escape(step.title)}</span><span aria-hidden="true">${n + 1}</span></li>`).join('')}</ol>
      <a class="primary-button" href="pages/events.html#add" data-welcome="start">Start step 1: choose ceremonies <span aria-hidden="true">›</span></a>`;
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'welcome-pill';
    pill.setAttribute('aria-controls', 'welcome-sheet');
    pill.setAttribute('aria-expanded', 'false');
    pill.innerHTML = `<span aria-hidden="true">✿</span> Start planning <span class="welcome-pill-show">Show <span aria-hidden="true">▴</span></span>`;
    pill.hidden = true;
    document.body.append(sheet, pill);

    const openSheet = () => {
      pill.hidden = true;
      pill.setAttribute('aria-expanded', 'true');
      if (typeof sheet.show === 'function') sheet.show(); else sheet.setAttribute('open', '');
      // Two frames, so the browser draws the small starting size before it grows
      requestAnimationFrame(() => requestAnimationFrame(() => sheet.classList.add('is-open')));
    };
    const hideSheet = () => {
      storage?.set('welcomeSeen', true);
      sheet.classList.remove('is-open');
      pill.setAttribute('aria-expanded', 'false');
      window.setTimeout(() => {
        sheet.close?.(); sheet.removeAttribute('open');
        pill.hidden = false;
        requestAnimationFrame(() => pill.classList.add('is-in'));
      }, 320);
    };
    sheet.addEventListener('click', event => {
      const choice = event.target.closest('[data-welcome]')?.dataset.welcome;
      if (choice === 'start') storage?.set('welcomeSeen', true);
      if (choice === 'hide') { hideSheet(); pill.focus({ preventScroll: true }); }
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && sheet.classList.contains('is-open')) hideSheet(); });
    pill.addEventListener('click', () => { pill.classList.remove('is-in'); openSheet(); sheet.querySelector('[data-welcome="start"]').focus({ preventScroll: true }); });

    // Hidden before: start with the pill. First visit: let the poster be seen first, then open the card
    // (sooner if the person starts scrolling)
    if (storage?.get('welcomeSeen', false)) { pill.hidden = false; requestAnimationFrame(() => pill.classList.add('is-in')); return; }
    let shown = false;
    const firstOpen = () => { if (shown) return; shown = true; openSheet(); };
    window.setTimeout(firstOpen, 2500);
    window.addEventListener('scroll', function onScroll() { if (window.scrollY > 120) { window.removeEventListener('scroll', onScroll); firstOpen(); } }, { passive: true });
  }

  function renderEvents() {
    const upcoming = list('events')
      .filter(event => event.date && daysUntil(event.date) >= 0 && event.status !== 'done')
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4);
    const unscheduled = list('events').filter(event => !event.date).length;
    const node = document.querySelector('#upcoming-events');
    node.innerHTML = upcoming.length
      ? upcoming.map(event => `<a class="record-card mini" href="pages/events.html"><div class="record-card-main"><strong>${escape(event.name)}</strong><p>${escape(app.withBS(dateLabel(event.date), event.date))}${event.location ? ` · ${escape(event.location)}` : ''}</p></div><span class="days-badge">${daysUntil(event.date) === 0 ? 'Today' : `${daysUntil(event.date)} days`}</span></a>`).join('')
        + (unscheduled ? `<p class="panel-note">${unscheduled} more ${unscheduled === 1 ? 'ceremony needs' : 'ceremonies need'} a date.</p>` : '')
      : `<div class="dashboard-empty-task">${unscheduled ? `${unscheduled} ${unscheduled === 1 ? 'ceremony is' : 'ceremonies are'} waiting for a date.` : 'No ceremonies yet. Add Tika Talo, Swayamvar, Bidaai and more from Ceremonies.'}</div>`;
  }

  function renderAttention() {
    const items = app.reminders();
    const node = document.querySelector('#attention-list');
    node.innerHTML = items.length
      ? items.slice(0, 5).map(item => `<a class="record-card mini attention-${item.level}" href="${escape(item.href)}"><span class="attention-icon" aria-hidden="true">${item.level === 'warning' ? '!' : item.level === 'soon' ? '◷' : '✦'}</span><div class="record-card-main"><strong>${escape(item.text)}</strong><p>${escape(item.detail)}</p></div></a>`).join('')
      : '<div class="dashboard-empty-task">Nothing urgent. Enjoy this moment. ♥</div>';
  }

  /* Progress: how much is done across tasks, rituals, shopping, bookings and helpers */
  function renderProgress() {
    const node = document.querySelector('#progress-overview');
    if (!node) return;
    const mine = key => list(key).filter(item => (item.side || app.mySide) === app.mySide);
    const tasks = list('tasks');
    const tasksDone = tasks.filter(task => task.completed).length;
    const events = list('events');
    const rituals = events.flatMap(event => Array.isArray(event.rituals) ? event.rituals : []);
    const ritualsDone = rituals.filter(ritual => ritual.done).length;
    const guests = list('guests');
    const people = status => guests.filter(guest => !status || guest.status === status).reduce((sum, guest) => sum + (Number(guest.people) || 1), 0);
    const shopping = mine('shopping');
    const bookings = mine('bookings');
    const helpers = mine('helpers');
    const doneCount = shopping.filter(item => item.status === 'bought').length + bookings.filter(item => item.status === 'booked').length + helpers.filter(item => item.status === 'confirmed').length;

    const total = tasks.length + rituals.length + shopping.length + bookings.length + helpers.length;
    const done = tasksDone + ritualsDone + doneCount;
    const percent = total ? Math.round((done / total) * 100) : 0;
    const cheer = !total ? 'Your journey starts here'
      : percent === 100 ? 'Everything is ready. ♥'
      : percent >= 75 ? 'Almost there'
      : percent >= 40 ? 'Lovely progress'
      : percent > 0 ? 'A wonderful start'
      : 'Every journey begins with one step';

    /* Pace check against the planning fallacy: everyone thinks there's more time than there is.
       Spreads what's left over the weeks before the wedding and says calmly whether that's fine. */
    const left = total - done;
    const daysLeft = app.profile?.weddingDate ? daysUntil(app.profile.weddingDate) : null;
    let pace = '';
    if (left > 0 && daysLeft != null && daysLeft >= 0) {
      const weeks = Math.max(daysLeft / 7, 1);
      const perWeek = Math.ceil(left / weeks);
      const things = `${left} ${left === 1 ? 'thing' : 'things'} left, ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go`;
      const level = perWeek <= 5 ? 'ok' : perWeek <= 12 ? 'busy' : 'tight';
      const advice = { ok: 'You’re on track.', busy: 'A busy pace, but doable.', tight: 'That’s tight. Share some out to family.' }[level];
      pace = `<p class="pace-line pace-${level}"><span class="pace-dot" aria-hidden="true"></span><span><strong>${advice}</strong> ${things}: about ${perWeek} a week.${level === 'tight' ? ' <a href="pages/helpers.html">Hand out duties →</a>' : ''}</span></p>`;
    }

    const budget = app.profile?.budget;
    const planned = app.costTotals().total;
    const budgetUse = budget ? Math.round((planned / budget) * 100) : null;
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    const card = (href, label, value, of, foot, share, extra = '') => `<a class="stat-card progress-card${extra}" href="${href}">
      <span class="stat-label">${label}</span>
      <p class="stat-value">${value}${of ? ` <small>${of}</small>` : ''}</p>
      <span class="journey-track" aria-hidden="true"><span style="width:${Math.min(share, 100)}%"></span></span>
      <p class="stat-foot">${foot}</p>
    </a>`;

    node.innerHTML = `<article class="panel progress-summary">
        <div class="progress-ring" style="background: conic-gradient(var(--brand) 0 ${percent}%, var(--surface-soft) ${percent}% 100%)" role="img" aria-label="${percent}% of planning done"><div class="ring-inner"><strong>${percent}%</strong><small>done</small></div></div>
        <div class="focus-copy"><strong>${cheer}</strong><p>${total ? `${done} of ${total} things are done across your tasks, rituals, shopping, bookings and helpers.` : 'Add ceremonies, tasks and lists, and your progress will show here.'}</p>${pace}</div>
      </article>
      <div class="stats-grid progress-grid">
        ${card('pages/tasks.html', 'Tasks done', tasksDone, `of ${tasks.length}`, tasks.length ? `${tasks.length - tasksDone} still to do` : 'No tasks yet', pct(tasksDone, tasks.length))}
        ${card('pages/events.html', 'Rituals ready', ritualsDone, `of ${rituals.length}`, `Across ${events.length} ${events.length === 1 ? 'ceremony' : 'ceremonies'}`, pct(ritualsDone, rituals.length))}
        ${card('pages/guests.html', 'Guests confirmed', people('confirmed'), `of ${people()}`, guests.length ? `${people('notSent')} not invited yet` : 'No guests yet', pct(people('confirmed'), people()))}
        ${card('pages/budget.html', 'Budget planned', budgetUse == null ? '—' : `${budgetUse}%`, '', budget ? `${escape(app.money(planned))} of ${escape(app.money(budget))}` : 'Set a budget in your profile', budgetUse || 0, budgetUse > 100 ? ' is-over' : '')}
      </div>`;
  }

  /* After the wedding: the countdown becomes "days married", and the moments written on each ceremony are collected here */
  function renderAfterWedding() {
    const date = app.profile?.weddingDate;
    const married = date && daysUntil(date) < 0;
    if (married) {
      const days = -daysUntil(date);
      const banner = document.querySelector('.wedding-banner');
      const countdown = document.querySelector('[data-countdown]');
      document.querySelector('[data-days-remaining]').textContent = days;
      countdown?.querySelector('span') && (countdown.querySelector('span').textContent = days === 1 ? 'day married' : 'days married');
      countdown?.setAttribute('aria-label', `Married for ${days} ${days === 1 ? 'day' : 'days'}`);
      banner?.setAttribute('aria-label', 'Married');
      if (banner) {
        banner.querySelector('.banner-kicker').textContent = 'Happily married ♥';
        banner.querySelector('h2').textContent = 'Your journey together has begun.';
        banner.querySelector('.banner-copy > p:not([class])').textContent = 'Thank you for letting WedPlan be part of it.';
      }
    }
    const section = document.querySelector('#memories-section');
    if (!section) return;
    const moments = list('events').filter(event => event.memory).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
    section.hidden = !moments.length && !married;
    const ne = name => window.WedPlanNepali?.ceremonyName(name) || '';
    document.querySelector('#memories-list').innerHTML = moments.length
      ? moments.map(event => `<blockquote class="memory-quote"><span class="memory-mark" aria-hidden="true">♥</span><span><small>${escape(event.name)}${ne(event.name) ? ` · <span lang="ne">${escape(ne(event.name))}</span>` : ''}${event.date ? ` · ${escape(app.withBS(dateLabel(event.date), event.date))}` : ''}</small>${escape(event.memory)}</span></blockquote>`).join('')
      : '<div class="dashboard-empty-task">Write down a moment from each ceremony on the <a href="pages/events.html">Ceremonies</a> page, while it’s still fresh.</div>';
  }

  renderGuide();
  showWelcome();
  renderAfterWedding();
  renderProgress();
  renderEvents();
  renderAttention();
  // tasks.js updates the task list when a task is ticked; refresh reminders and progress too.
  document.querySelector('#task-list')?.addEventListener('change', () => window.setTimeout(() => { renderAttention(); renderProgress(); }, 0));
})();
