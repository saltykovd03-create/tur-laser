'use strict';

(function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  const API_URL = ($('#estimate')?.dataset.url || 'https://zayavka.tur-laser.ru/sayt/zayavka').trim();
  const MIN_FORM_MS = 3200;
  const FETCH_TIMEOUT_MS = 16000;
  const TG_URL = 'https://t.me/tur_laser';
  const MAX_URL = 'https://max.ru/u/f9LHodD0cOK77VLKhk5OiicmmTBC7vPkKhnWb3ec-mufSD2prbO5o3B2FFY';
  const PHONE_HREF = 'tel:+79933345877';
  const PHONE_DISPLAY = '+7 993 334-58-77';

  const CITY_META = {
    spb: { label: 'Санкт-Петербург', place: 'Санкт-Петербург и Ленобласть · выезд от 30 мин' },
    msk: { label: 'Москва', place: 'Москва и Подмосковье · выезд от 30 мин' },
  };

  function track(goal) {
    if (!goal) return;
    try {
      if (typeof window.ym === 'function' && window.YM_ID) {
        window.ym(window.YM_ID, 'reachGoal', goal);
      }
    } catch (_) {
      /* счётчик может быть не подключён */
    }
  }

  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-goal]');
    if (target) track(target.dataset.goal);
  });

  let selectedCity = 'spb';
  let openedAt = Date.now();
  let submitting = false;

  const menuBtn = $('.menu');
  const nav = $('#links');
  const cityBtn = $('#city-button');
  const citiesMenu = $('#cities');
  const form = $('#estimate');
  const fields = $('#fields');
  const sendBtn = $('#send');
  const phone = form.elements.phone;
  const statusEl = $('#status');
  const phoneErr = $('#phone-error');
  const receivedEl = $('#received');

  function openMenu(open) {
    nav.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  }
  function openCities(open) {
    citiesMenu.hidden = !open;
    cityBtn.setAttribute('aria-expanded', String(open));
  }

  function chooseCity(code, updatePlace = false) {
    if (!CITY_META[code]) return;
    selectedCity = code;
    $('[data-region]').textContent = CITY_META[code].label;
    for (const btn of citiesMenu.children) {
      btn.setAttribute('aria-pressed', String(btn.dataset.option === code));
    }
    for (const btn of $$('[data-city-choice]')) {
      btn.setAttribute('aria-checked', String(btn.dataset.cityChoice === code));
    }
    if (updatePlace) {
      $('#place').textContent = CITY_META[code].place;
    }
  }

  const initialCityParam = new URLSearchParams(location.search).get('city');
  if (initialCityParam === 'msk' || initialCityParam === 'spb') {
    chooseCity(initialCityParam, true);
  }

  cityBtn.onclick = () => {
    openMenu(false);
    openCities(citiesMenu.hidden);
  };
  menuBtn.onclick = () => {
    openCities(false);
    openMenu(!nav.classList.contains('open'));
  };
  citiesMenu.onclick = (e) => {
    const opt = e.target.closest('[data-option]');
    if (!opt) return;
    openCities(false);
    cityBtn.focus();
    chooseCity(opt.dataset.option, true);
  };
  $$('[data-city-choice]').forEach((btn) => {
    btn.onclick = () => chooseCity(btn.dataset.cityChoice, true);
  });
  nav.onclick = (e) => {
    if (e.target.tagName === 'A') openMenu(false);
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.region')) openCities(false);
    if (!e.target.closest('.menu') && !e.target.closest('nav')) openMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      openMenu(false);
      openCities(false);
    }
  });

  /* --- Маска российского телефона --- */
  const digits = (s) => String(s || '').replace(/\D/g, '');
  function cleanPhoneInput(s) {
    return String(s || '')
      .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      .replace(/[\u00A0\u202F]/g, ' ')
      .replace(/[\u2010-\u2015\u2212]/g, '-');
  }
  function maskPhone(n) {
    if (!n) return '';
    const g = [n.slice(0, 3), n.slice(3, 6), n.slice(6, 8), n.slice(8, 10)];
    return (
      '+7 (' +
      g[0] +
      (g[1] ? ') ' + g[1] : '') +
      (g[2] ? '-' + g[2] : '') +
      (g[3] ? '-' + g[3] : '')
    );
  }
  function parsePhoneValue(val, allowLeadingStrip = false) {
    const cleaned = cleanPhoneInput(val);
    const trimmed = cleaned.trim();
    const raw = digits(cleaned);
    const hasPlus = trimmed.startsWith('+');
    const hasPlus7 = /^\+\s*7/.test(trimmed);

    if ((hasPlus && raw && !hasPlus7) || /[^\d\s()+-]/.test(cleaned)) {
      return { cleaned, trimmed, raw, valid: false, national: '', hasPlus7, stripped: false };
    }

    let national = '';
    let stripped = false;
    if (hasPlus7) {
      const rest = raw.slice(1);
      if (allowLeadingStrip && rest.length === 11 && /^[78]/.test(rest)) {
        national = rest.slice(1);
        stripped = true;
      } else {
        national = rest;
      }
    } else if (raw.length === 11 && /^[78]/.test(raw)) {
      national = raw.slice(1);
      stripped = true;
    } else {
      national = raw;
    }

    return {
      cleaned,
      trimmed,
      raw,
      valid: national.length <= 10,
      national,
      hasPlus7,
      stripped,
    };
  }
  function extractNational(val) {
    const parsed = parsePhoneValue(val, false);
    return parsed.valid ? parsed.national : '';
  }
  function setPhoneError(msg) {
    phoneErr.textContent = msg;
    phone.setAttribute('aria-invalid', String(Boolean(msg)));
  }
  function setStatus(message, { busy = false, fallbackLinks = false } = {}) {
    statusEl.classList.toggle('status--busy', busy);
    statusEl.replaceChildren();
    if (!message) return;
    statusEl.appendChild(document.createTextNode(message));
    if (fallbackLinks) {
      const links = document.createElement('div');
      links.className = 'status-links';
      const items = [
        { text: PHONE_DISPLAY, href: PHONE_HREF, goal: 'call_click', external: false },
        { text: 'Telegram', href: TG_URL, goal: 'tg_click', external: true },
        { text: 'MAX', href: MAX_URL, goal: 'max_click', external: true },
      ];
      items.forEach((item) => {
        const a = document.createElement('a');
        a.href = item.href;
        a.textContent = item.text;
        a.dataset.goal = item.goal;
        if (item.external) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        links.appendChild(a);
      });
      statusEl.appendChild(links);
    }
  }

  let lastPhone = '';
  let autoLeading = false;
  function formatPhoneValue(rawValue, caretPos, inputType, insertedData) {
    const isSingleInsert = inputType === 'insertText' && insertedData?.length === 1;
    const prevNational = extractNational(lastPhone);
    const pastedPart =
      insertedData != null
        ? insertedData
        : rawValue.startsWith(lastPhone)
        ? rawValue.slice(lastPhone.length)
        : '';
    const allowLeadingStrip =
      (autoLeading && isSingleInsert && prevNational.length === 10) ||
      (lastPhone === '+7 ' &&
        inputType === 'insertFromPaste' &&
        !/^\s*\+/.test(cleanPhoneInput(pastedPart)));

    const parsed = parsePhoneValue(rawValue, allowLeadingStrip);
    if (!parsed.valid) {
      phone.value = lastPhone;
      if (!isSingleInsert) {
        setPhoneError('Проверьте номер: после +7 должно быть 10 цифр.');
      }
      return;
    }
    setPhoneError('');
    setStatus('');

    const isDelete = Boolean(inputType && inputType.startsWith('delete'));
    if (parsed.national) {
      lastPhone = maskPhone(parsed.national);
    } else if (!isDelete && parsed.hasPlus7) {
      lastPhone = '+7 ';
    } else if (!isDelete && parsed.trimmed === '+') {
      lastPhone = '+';
    } else {
      lastPhone = '';
    }
    phone.value = lastPhone;

    if (!parsed.national || isDelete || parsed.stripped || !isSingleInsert) {
      autoLeading = false;
    } else if (!parsed.hasPlus7 && isSingleInsert && !prevNational && /^[78]$/.test(parsed.national)) {
      autoLeading = true;
    }

    const caretSlice = cleanPhoneInput(rawValue.slice(0, caretPos ?? rawValue.length));
    const caretDigits = digits(caretSlice).length;
    let targetDigits;
    if (parsed.hasPlus7) {
      targetDigits = parsed.stripped ? Math.max(1, caretDigits - 1) : caretDigits;
    } else {
      targetDigits = parsed.stripped ? caretDigits : caretDigits + 1;
    }
    let pos = 0;
    while (pos < lastPhone.length && targetDigits > 0) {
      if (/\d/.test(lastPhone[pos])) targetDigits--;
      pos++;
    }
    if (lastPhone && !parsed.national) pos = lastPhone.length;
    try {
      phone.setSelectionRange(pos, pos);
    } catch (_) {
      /* setSelectionRange может быть недоступен в некоторых браузерах */
    }
  }

  phone.addEventListener('keydown', (e) => {
    if (e.key !== 'Backspace') return;
    const start = phone.selectionStart;
    const end = phone.selectionEnd;
    if (start == null || end == null || start !== end || start === 0) return;
    const val = phone.value;
    if (/\d/.test(val[start - 1]) && start > 2) return;
    // Backspace на разделителе (-, ), пробел, () — удаляем ближайшую цифру номера слева.
    let digitIdx = start - 1;
    while (digitIdx >= 2 && !/\d/.test(val[digitIdx])) digitIdx--;
    if (digitIdx >= 2) {
      e.preventDefault();
      autoLeading = false;
      const nextVal = val.slice(0, digitIdx) + val.slice(digitIdx + 1);
      formatPhoneValue(nextVal, digitIdx, 'deleteContentBackward', null);
    } else if (!extractNational(val)) {
      e.preventDefault();
      lastPhone = '';
      autoLeading = false;
      phone.value = '';
      setPhoneError('');
      setStatus('');
    } else {
      e.preventDefault();
    }
  });

  phone.addEventListener('input', (e) => {
    formatPhoneValue(phone.value, phone.selectionStart, e.inputType, e.data);
  });

  /* --- Отправка заявки в CRM (/sayt/zayavka) --- */
  function setFormBusy(busy) {
    submitting = busy;
    fields.disabled = busy;
    cityBtn.disabled = busy;
    sendBtn.disabled = busy;
    form.setAttribute('aria-busy', String(busy));
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (submitting || fields.disabled || fields.hidden) return;

    const national = extractNational(phone.value);
    if (!/^\d{10}$/.test(national)) {
      setPhoneError('Введите 10 цифр номера после +7.');
      phone.focus();
      return;
    }
    const normalized = '7' + national;

    const nameVal = String(form.elements.name?.value || '').trim().slice(0, 80);
    const commentVal = String(form.elements.comment?.value || '').trim().slice(0, 500);
    const honeypotVal = String(form.elements.site?.value || '');
    const payload = {
      city: selectedCity,
      phone: '+' + normalized,
      name: nameVal,
      comment: commentVal,
      site: honeypotVal,
      t: openedAt,
    };

    openCities(false);
    setPhoneError('');
    setFormBusy(true);
    setStatus('Отправляем заявку…', { busy: true });
    track('form_send');

    // Плавное ожидание минимального времени открытия формы (защита от автозаполнения < 3.2 с)
    const waitMs = openedAt + MIN_FORM_MS - Date.now();
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        signal: controller.signal,
        body: JSON.stringify(payload),
      });

      if (response.status === 429) {
        setStatus('Слишком много заявок за короткое время. Попробуйте позже или свяжитесь напрямую:', {
          fallbackLinks: true,
        });
        return;
      }
      if (response.status === 400) {
        let errMsg = '';
        try {
          const errJson = await response.json();
          if (errJson && typeof errJson.err === 'string') errMsg = errJson.err;
        } catch (_) {}
        setStatus(
          errMsg || 'Проверьте номер телефона. Если страница открыта давно, обновите её или свяжитесь с нами:',
          { fallbackLinks: true }
        );
        return;
      }
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (!data || data.ok !== true) throw new Error('Bad response');

      track('form_sent');
      const cityLabel = CITY_META[selectedCity].label;
      const phonePretty = maskPhone(normalized.slice(1));
      fields.hidden = true;
      form.reset();
      lastPhone = '';
      autoLeading = false;
      setStatus('');
      $('#received-text').textContent =
        `Заявка по городу ${cityLabel} принята. Перезвоним на ${phonePretty} в ближайшие минуты и назовём точную стоимость очистки.`;
      receivedEl.hidden = false;
      receivedEl.focus();
    } catch (_) {
      setStatus(
        'Не удалось отправить заявку. Ваши данные сохранены в форме — повторите попытку или свяжитесь с нами напрямую:',
        { fallbackLinks: true }
      );
    } finally {
      clearTimeout(timeoutId);
      setFormBusy(false);
    }
  };

  $('#again').onclick = () => {
    openedAt = Date.now();
    lastPhone = '';
    autoLeading = false;
    setPhoneError('');
    setStatus('');
    receivedEl.hidden = true;
    fields.hidden = false;
    phone.focus();
  };

  /* --- Слайдер «До и после» (1 пара за раз + свайп + лайтбокс) --- */
  const caseCards = $$('#cases .case-card');
  const casePairs = $$('#cases .case-pair');
  const caseStage = $('.case-stage');
  const caseCountEl = $('#case-count');
  const dialog = $('#case-dialog');
  let caseIdx = 0;
  let suppressCaseClick = false;

  function renderCase(n) {
    if (!caseCards.length) return;
    caseCards[caseIdx].hidden = true;
    caseIdx = (n + caseCards.length) % caseCards.length;
    caseCards[caseIdx].hidden = false;
    caseCountEl.textContent =
      String(caseIdx + 1).padStart(2, '0') + ' / ' + String(caseCards.length).padStart(2, '0');
  }
  function showCaseDialog(n) {
    renderCase(n);
    const pair = casePairs[caseIdx];
    $('#dialog-before').src = pair.dataset.before;
    $('#dialog-after').src = pair.dataset.after;
    $('#dialog-title').textContent = pair.dataset.title;
    if (!dialog.open) dialog.showModal();
  }

  $('#case-prev').onclick = () => renderCase(caseIdx - 1);
  $('#case-next').onclick = () => renderCase(caseIdx + 1);
  caseStage.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      renderCase(caseIdx + (e.key === 'ArrowLeft' ? -1 : 1));
    }
  };

  let casePtr = null;
  caseStage.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    casePtr = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  window.addEventListener('pointercancel', (e) => {
    if (casePtr && e.pointerId === casePtr.id) casePtr = null;
  });
  window.addEventListener('pointerup', (e) => {
    if (!casePtr || e.pointerId !== casePtr.id) return;
    const dx = e.clientX - casePtr.x;
    const dy = e.clientY - casePtr.y;
    casePtr = null;
    if (Math.abs(dx) > Math.max(40, 1.4 * Math.abs(dy))) {
      suppressCaseClick = true;
      renderCase(caseIdx + (dx < 0 ? 1 : -1));
      setTimeout(() => {
        suppressCaseClick = false;
      }, 80);
    }
  });

  casePairs.forEach((btn, i) => {
    btn.addEventListener('click', (e) => {
      if (suppressCaseClick) {
        e.preventDefault();
        return;
      }
      showCaseDialog(i);
    });
  });

  $('#dialog-prev').onclick = () => showCaseDialog(caseIdx - 1);
  $('#dialog-next').onclick = () => showCaseDialog(caseIdx + 1);
  $('#dialog-close').onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') showCaseDialog(caseIdx - 1);
    if (e.key === 'ArrowRight') showCaseDialog(caseIdx + 1);
  });
  let dlgTouch = null;
  dialog.addEventListener(
    'touchstart',
    (e) => {
      dlgTouch = e.touches.length === 1 ? e.touches[0] : null;
    },
    { passive: true }
  );
  dialog.addEventListener('touchend', (e) => {
    if (!dlgTouch) return;
    const dx = e.changedTouches[0].clientX - dlgTouch.clientX;
    const dy = e.changedTouches[0].clientY - dlgTouch.clientY;
    dlgTouch = null;
    if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) {
      showCaseDialog(caseIdx + (dx < 0 ? 1 : -1));
    }
  });

  /* --- Карусель отзывов с Авито --- */
  const stories = $$('.story');
  const storyList = $('.story-list');
  const storyCountEl = $('#story-count');
  let storyIdx = 0;

  function turnStory(delta) {
    if (!stories.length) return;
    stories[storyIdx].hidden = true;
    storyIdx = (storyIdx + delta + stories.length) % stories.length;
    stories[storyIdx].hidden = false;
    storyCountEl.textContent =
      String(storyIdx + 1).padStart(2, '0') + ' / ' + String(stories.length).padStart(2, '0');
  }
  $('#story-prev').onclick = () => turnStory(-1);
  $('#story-next').onclick = () => turnStory(1);
  storyList.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      turnStory(e.key === 'ArrowLeft' ? -1 : 1);
    }
  };
  let storyPtr = null;
  storyList.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || e.target.closest('a, button')) return;
    storyPtr = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  window.addEventListener('pointercancel', (e) => {
    if (storyPtr && e.pointerId === storyPtr.id) storyPtr = null;
  });
  window.addEventListener('pointerup', (e) => {
    if (!storyPtr || e.pointerId !== storyPtr.id) return;
    const dx = e.clientX - storyPtr.x;
    const dy = e.clientY - storyPtr.y;
    storyPtr = null;
    if (Math.abs(dx) > Math.max(40, 1.4 * Math.abs(dy))) {
      turnStory(dx < 0 ? 1 : -1);
    }
  });

  /* --- Липкая мобильная нижняя панель --- */
  const mbar = $('#mbar');
  const priceBox = $('#price');
  function syncMbar() {
    if (!mbar || !priceBox) return;
    const rect = priceBox.getBoundingClientRect();
    mbar.classList.toggle('mbar--show', rect.bottom < 80);
  }
  window.addEventListener('scroll', syncMbar, { passive: true });
  window.addEventListener('resize', syncMbar, { passive: true });
  syncMbar();
})();
