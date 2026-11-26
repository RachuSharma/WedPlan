(() => {
  const storage = window.WedPlanStorage;
  const form = document.querySelector('#profile-form');
  const familyList = document.querySelector('#family-list');
  const familySummary = document.querySelector('#family-summary');
  const error = document.querySelector('#setup-error');
  if (!storage || !form || !familyList) return;

  /* The budget takes whole numbers only and shows commas while typing (lakh/crore for rupees).
     Same idea as groupDigits in app.js, which this page doesn't load (user testing: minus budgets, unreadable long numbers) */
  const budgetInput = document.querySelector('#wedding-budget');
  const currencySelect = document.querySelector('#budget-currency');
  const groupDigits = value => {
    const digits = String(value ?? '').split('.')[0].replace(/\D/g, '').replace(/^0+(?=\d)/, ''); // whole rupees: anything after a decimal point is dropped
    const locale = ['NPR', 'INR'].includes(currencySelect.value) ? 'en-IN' : 'en-US';
    return digits ? new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Number(digits)) : '';
  };
  budgetInput.addEventListener('beforeinput', event => {
    if (event.inputType === 'insertText' && /\D/.test(event.data || '')) event.preventDefault();
  });
  budgetInput.addEventListener('input', () => {
    const digitsBefore = budgetInput.value.slice(0, budgetInput.selectionStart ?? budgetInput.value.length).replace(/\D/g, '').length;
    const formatted = groupDigits(budgetInput.value);
    if (formatted === budgetInput.value) return;
    budgetInput.value = formatted;
    let caret = 0;
    for (let seen = 0; caret < formatted.length && seen < digitsBefore; caret += 1) if (/\d/.test(formatted[caret])) seen += 1;
    budgetInput.setSelectionRange(caret, caret);
  });
  currencySelect.addEventListener('change', () => { budgetInput.value = groupDigits(budgetInput.value); });

  const profile = storage.get('profile', null);
  const labels = { mother: 'Mother', father: 'Father', brother: 'Brother', sister: 'Sister', brotherInLaw: 'Brother-in-law', sisterInLaw: 'Sister-in-law', uncle: 'Uncle', aunt: 'Aunt', grandparent: 'Grandparent', cousin: 'Cousin', other: 'Other' };
  let family = Array.isArray(profile?.familyMembers) ? profile.familyMembers : [];

  if (profile) {
    document.querySelector('#bride-name').value = profile.brideName || '';
    document.querySelector('#groom-name').value = profile.groomName || '';
    document.querySelector('#wedding-date').value = profile.weddingDate || '';
    document.querySelector('#wedding-location').value = profile.location || '';
    document.querySelector('#budget-currency').value = profile.currency || 'NPR';
    budgetInput.value = groupDigits(profile.budget || '');
    const side = form.querySelector(`[name="planningSide"][value="${profile.planningSide}"]`);
    if (side) side.checked = true;
  }

  /* First visit only: load a backup (from another device or from family) and go straight to the Overview */
  (function restoreFromBackup() {
    const card = document.querySelector('#setup-restore');
    const input = document.querySelector('#restore-file');
    const message = document.querySelector('#restore-error');
    if (!card || !input) return;
    if (profile) { card.hidden = true; document.querySelector('#setup-or').hidden = true; return; }
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      const text = await file.text().catch(() => '');
      if (storage.restore(text)) { location.href = '../index.html'; return; }
      message.textContent = 'That file isn’t a WedPlan backup. Choose the .json file downloaded from My details.';
      message.hidden = false;
    });
  })();

  /* The wedding date must be today or later, and no more than 100 years ahead (user testing: people picked
     past dates by mistake). An existing plan keeps its saved date, so a couple who are already married can still save. */
  const dateInput = document.querySelector('#wedding-date');
  const isoDay = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const today = new Date();
  const minDate = isoDay(today);
  const maxDate = isoDay(new Date(today.getFullYear() + 100, today.getMonth(), today.getDate()));
  const savedDate = profile?.weddingDate || '';
  dateInput.min = savedDate && savedDate < minDate ? savedDate : minDate;
  dateInput.max = maxDate;
  /* Phones ignore min/max in their date wheels and don't show the browser's pop-up, so a message
     appears right under the field as soon as a past date is picked (user testing: past dates on mobile).
     The value isn't reset: iPhone wheels pass through past dates while the month and year are being scrolled. */
  const dateError = document.createElement('small');
  dateError.className = 'date-error';
  dateError.id = 'wedding-date-error';
  dateError.setAttribute('role', 'alert');
  dateError.hidden = true;
  dateInput.insertAdjacentElement('afterend', dateError);
  dateInput.setAttribute('aria-describedby', dateError.id);
  function checkDate() {
    const value = dateInput.value;
    let message = '';
    if (value && value !== savedDate && value < minDate) message = 'This date has passed. Choose today or a later date.';
    else if (value && value > maxDate) message = 'Choose a date within the next 100 years.';
    dateInput.setCustomValidity(message);
    return message;
  }
  function showDateError() {
    const message = checkDate();
    dateError.textContent = message;
    dateError.hidden = !message;
    dateInput.toggleAttribute('aria-invalid', Boolean(message));
    return message;
  }
  // While picking, only clear an old message; show a new one once the date is chosen
  dateInput.addEventListener('input', () => { if (!checkDate()) showDateError(); });
  dateInput.addEventListener('change', showDateError);
  dateInput.addEventListener('blur', showDateError);

  /* Show the wedding date in Bikram Sambat too, since families usually fix the saait in BS */
  (function bsHint() {
    const input = document.querySelector('#wedding-date');
    if (!input || !window.WedPlanNepali) return;
    const hint = document.createElement('small');
    hint.className = 'bs-hint';
    hint.setAttribute('aria-live', 'polite');
    input.insertAdjacentElement('afterend', hint);
    const update = () => { const bs = window.WedPlanNepali.bsLabel(input.value); hint.textContent = bs ? `In Bikram Sambat: ${bs}` : ''; };
    input.addEventListener('input', update);
    update();
  })();

  function sideGuidance(side) {
    const family = side === 'groom' ? 'groom’s' : 'bride’s';
    return `You’re planning for the ${family} family. Shopping, bookings, expenses and ceremonies will be set to this side.`;
  }
  function planningSide() { return form.querySelector('[name="planningSide"]:checked')?.value || 'bride'; }
  function addFamilyRow(member = {}) {
    const row = document.createElement('div');
    row.className = 'family-member-row';
    row.innerHTML = `<label class="setup-field">Family side<select name="familySide"><option value="bride">Bride’s side</option><option value="groom">Groom’s side</option></select></label>
      <label class="setup-field">Relationship<select name="relationship" required><option value="">Choose relation</option><option value="mother">Mother</option><option value="father">Father</option><option value="brother">Brother</option><option value="sister">Sister</option><option value="brotherInLaw">Brother-in-law</option><option value="sisterInLaw">Sister-in-law</option><option value="uncle">Uncle</option><option value="aunt">Aunt</option><option value="grandparent">Grandparent</option><option value="cousin">Cousin</option><option value="other">Other</option></select></label>
      <label class="setup-field">Name<input name="name" required maxlength="80" placeholder="Family member’s name"></label>
      <label class="setup-field other-relation" hidden>Relationship detail<input name="relationDetail" maxlength="50" placeholder="e.g. Niece, cousin"></label>
      <button class="remove-family-button" type="button" aria-label="Remove family member">Remove</button>`;
    row.querySelector('[name="familySide"]').value = member.side || (planningSide() === 'groom' ? 'groom' : 'bride');
    row.querySelector('[name="relationship"]').value = member.relationship || '';
    row.querySelector('[name="name"]').value = member.name || '';
    row.querySelector('[name="relationDetail"]' ).value = member.relationDetail || '';
    row.querySelector('[name="relationship"]').addEventListener('change', () => {
      const other = row.querySelector('.other-relation');
      other.hidden = row.querySelector('[name="relationship"]').value !== 'other';
      row.querySelector('[name="relationDetail"]').required = !other.hidden;
      updateSummary();
    });
    row.querySelectorAll('input,select').forEach(field => field.addEventListener('input', updateSummary));
    row.querySelector('.remove-family-button').addEventListener('click', () => {
      const name = row.querySelector('[name="name"]').value.trim();
      if (name && !window.confirm(`Remove ${name} from your family list?`)) return;
      row.remove(); updateSummary();
    });
    familyList.append(row);
    const other = row.querySelector('.other-relation');
    other.hidden = row.querySelector('[name="relationship"]').value !== 'other';
    row.querySelector('[name="relationDetail"]').required = !other.hidden;
    updateSummary();
  }

  function readFamilyRows() {
    return [...familyList.querySelectorAll('.family-member-row')].map(row => ({
      side: row.querySelector('[name="familySide"]').value,
      relationship: row.querySelector('[name="relationship"]').value,
      relationDetail: row.querySelector('[name="relationDetail"]').value.trim(),
      name: row.querySelector('[name="name"]').value.trim()
    })).filter(member => member.name || member.relationship);
  }
  function updateSummary() {
    const members = readFamilyRows();
    const counts = { bride: {}, groom: {} };
    members.forEach(member => {
      const relation = member.relationship === 'other' ? (member.relationDetail || 'Other') : labels[member.relationship];
      if (!relation) return;
      counts[member.side][relation] = (counts[member.side][relation] || 0) + 1;
    });
    const sideText = side => {
      const entries = Object.entries(counts[side]);
      return `${side === 'bride' ? 'Bride’s side' : 'Groom’s side'}: ${entries.length ? entries.map(([name,count]) => `${count} × ${name.toLowerCase()}`).join(' · ') : 'no one added yet'}`;
    };
    familySummary.textContent = `${members.length} ${members.length===1?'family member':'family members'} · ${sideText('bride')} · ${sideText('groom')}`;
  }

  document.querySelector('#add-family-member').addEventListener('click', () => addFamilyRow());
  form.querySelectorAll('[name="planningSide"]').forEach(input => input.addEventListener('change', () => {
    document.querySelector('#side-guidance').textContent = sideGuidance(input.value);
    familyList.querySelectorAll('.family-member-row').forEach(row => {
      const name = row.querySelector('[name="name"]').value.trim();
      const relation = row.querySelector('[name="relationship"]').value;
      if (!name && !relation) row.querySelector('[name="familySide"]').value = input.value === 'groom' ? 'groom' : 'bride';
    });
    updateSummary();
  }));
  if (profile?.planningSide === 'bride' || profile?.planningSide === 'groom') document.querySelector('#side-guidance').textContent = sideGuidance(profile.planningSide);
  /* Family members are optional: only show an empty row once the section is opened. */
  const familyCard = document.querySelector('#family');
  if (family.length) family.forEach(addFamilyRow);
  familyCard?.addEventListener('toggle', () => {
    if (familyCard.open && !familyList.querySelector('.family-member-row')) addFamilyRow();
  });
  if (familyCard && (family.length || location.hash === '#family')) familyCard.open = true;
  updateSummary();

  /* Before the browser checks required fields, drop rows the person left completely empty. */
  form.querySelector('[type="submit"]')?.addEventListener('click', () => {
    familyList.querySelectorAll('.family-member-row').forEach(row => {
      const name = row.querySelector('[name="name"]').value.trim();
      const relation = row.querySelector('[name="relationship"]').value;
      if (!name && !relation) row.remove();
    });
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    error.hidden = true;
    const dateProblem = showDateError();
    if (dateProblem) {
      error.textContent = `Wedding date: ${dateProblem}`;
      error.hidden = false;
      dateInput.focus();
      return;
    }
    const members = readFamilyRows();
    if (members.some(member => !member.name || !member.relationship || (member.relationship === 'other' && !member.relationDetail))) {
      error.textContent = 'Complete each family member’s name and relationship, or remove that row.';
      error.hidden = false;
      return;
    }
    const data = {
      brideName: document.querySelector('#bride-name').value.trim(),
      groomName: document.querySelector('#groom-name').value.trim(),
      weddingDate: document.querySelector('#wedding-date').value,
      location: document.querySelector('#wedding-location').value.trim(),
      budget: groupDigits(budgetInput.value) ? Number(groupDigits(budgetInput.value).replace(/\D/g, '')) : null,
      currency: document.querySelector('#budget-currency').value,
      planningSide: planningSide(),
      familyMembers: members,
      updatedAt: new Date().toISOString()
    };
    if (!storage.set('profile', data)) {
      error.textContent = 'WedPlan could not save in this browser. Check your browser storage settings and try again.';
      error.hidden = false;
      return;
    }
    window.location.href = '../index.html';
  });
})();
