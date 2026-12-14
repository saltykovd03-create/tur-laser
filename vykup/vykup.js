'use strict';
const $ = s => document.querySelector(s);
const form = $('#estimate');
const openedAt = Date.now();
const sendButton = $('#send');
let submission;
const draft = $('#draft');
const fields = $('#fields');
const menu = $('.menu');
const cities = $('#cities');
const picker = $('#city-button');
const params = new URLSearchParams(location.search);
const locality = form.elements.locality;
function openMenu(open) {
  $('#links').classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
function openCities(open) {
  cities.hidden = !open;
  picker.setAttribute('aria-expanded', String(open));
}
function chooseCity(city) {
  const spb = city === 'spb';
  const other = city === 'other';
  $('[data-region]').textContent = cities.querySelector('[data-option="' + city + '"]').textContent;
  $('#location-field').hidden = !other;
  locality.disabled = !other;
  locality.required = other;
  const car = $('#car-photo');
  car.src = spb ? 'spb.webp' : 'car.webp';
  car.alt = spb ? 'Серебристый седан у набережной Невы' : 'Серебристый седан у Москва-Сити';
  for (const btn of cities.children) btn.setAttribute('aria-pressed', String(btn.dataset.option === city));
  form.elements.city.value = city;
  const url = new URL(location.href);
  url.searchParams.set('city', city);
  history.replaceState(null, '', url);
  if (!draft.hidden) {
    if (other) {
      fields.hidden = false;
      draft.hidden = true;
      locality.focus();
    } else prepare();
  }
}
if ([...cities.children].some(btn => btn.dataset.option === params.get('city'))) chooseCity(params.get('city'));
picker.onclick = () => {openMenu(false); openCities(cities.hidden);};
menu.onclick = () => {openCities(false); openMenu(!$('#links').classList.contains('open'));};
cities.onclick = e => {
  if (e.target.dataset.option) {
    openCities(false);
    picker.focus();
    chooseCity(e.target.dataset.option);
  }
};
document.addEventListener('click', e => {
  if (!e.target.closest('.region')) openCities(false);
  if (!e.target.closest('.menu')) openMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {openMenu(false); openCities(false);}
});
form.onchange = e => { if (e.target.name === 'city') chooseCity(e.target.value); };
form.elements.year.max = new Date().getFullYear() + 1;
const phone = form.elements.phone;
phone.oninput = () => phone.setCustomValidity('');
function prepare() {
  const f = new FormData(form);
  submission = Object.fromEntries(f);
  submission.t = String(openedAt);
  submission.year = String(Number(submission.year));
  submission.km = String(Number(submission.km));
  const text = [
    'TUR ВЫКУП · ' + (f.get('city') === 'other' ? f.get('locality').trim() : $('[data-region]').textContent),
    f.get('car').trim() + ', ' + f.get('year') + ' г.',
    'Пробег — ' + Number(f.get('km')).toLocaleString('ru-RU') + ' км',
    'Состояние — ' + f.get('condition'),
    f.get('details').trim(), 'Телефон — ' + f.get('phone').trim()
  ];
  $('#summary').textContent = text.filter(Boolean).join('\n');
  $('#status').textContent = '';
}
form.onsubmit = e => {
  e.preventDefault();
  if (fields.hidden) return;
  if (!/^(?:[78])?\d{10}$/.test(phone.value.replace(/[+ ()-]/g, ''))) {
    phone.setCustomValidity('Введите номер из 10 цифр или 11 цифр с 7 или 8 в начале.');
    phone.reportValidity();
    return;
  }
  chooseCity(form.elements.city.value);
  prepare();
  fields.hidden = true;
  draft.hidden = false;
  draft.focus();
};
form.querySelector('[type=submit]').disabled = false;
$('#edit').onclick = () => {
  fields.hidden = false;
  draft.hidden = true;
  form.elements.car.focus();
};
sendButton.onclick = async () => {
  if (sendButton.disabled || draft.hidden || !submission) return;
  const status = $('#status');
  const lock = busy => {
    sendButton.disabled = $('#edit').disabled = picker.disabled = busy;
    draft.setAttribute('aria-busy', String(busy));
  };
  if (Date.now() - openedAt < 3000) {
    status.textContent = 'Проверьте данные и повторите отправку через несколько секунд.';
    return;
  }
  openCities(false);
  lock(true);
  status.textContent = 'Отправляем…';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
  try {
    const response = await fetch('https://zayavka.tur-laser.ru/sayt/vykup', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      credentials: 'omit', signal: controller.signal, body: JSON.stringify(submission)
    });
    if (response.status === 429) {
      status.textContent = 'Слишком много заявок. Попробуйте позже или позвоните нам.';
      return;
    }
    if (response.status === 400) {
      status.textContent = 'Проверьте данные. Если страница открыта давно, обновите её.';
      return;
    }
    if (!response.ok || (await response.json()).ok !== true) throw new Error();
    submission = null;
    draft.hidden = true;
    $('#received').hidden = false;
    $('#received').focus();
  } catch {
    status.textContent = 'Не удалось подтвердить доставку. Данные сохранены в форме. Позвоните нам или повторите попытку.';
  } finally {
    clearTimeout(timer);
    lock(false);
  }
};
const gallery = [...document.querySelectorAll('.gallery button')];
const dialog = $('dialog');
let selected = 0;
function showPhoto(n) {
  selected = (n + gallery.length) % gallery.length;
  const item = gallery[selected];
  $('.shot').style.backgroundPosition = getComputedStyle(item.querySelector('i')).backgroundPosition;
  $('#shot-title').textContent = item.textContent;
  if (!dialog.open) dialog.showModal();
}
gallery.forEach((item, i) => { item.onclick = () => showPhoto(i); });
$('.strip button:first-child').onclick = () => showPhoto(selected - 1);
$('.strip button:last-child').onclick = () => showPhoto(selected + 1);
$('.close').onclick = () => dialog.close();
dialog.onclick = e => {if (e.target === dialog) dialog.close();};
dialog.onkeydown = e => {
  if (e.key === 'ArrowLeft') showPhoto(selected - 1);
  if (e.key === 'ArrowRight') showPhoto(selected + 1);
};
