'use strict';
const $ = s => document.querySelector(s);
const form = $('#estimate');
const openedAt = Date.now();
const sendButton = $('#send');
let selectedCity = '';
const fields = $('#fields');
const menu = $('.menu');
const cities = $('#cities');
const picker = $('#city-button');
const params = new URLSearchParams(location.search);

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
  selectedCity = city;
  $('[data-region]').textContent = cities.querySelector('[data-option="' + city + '"]').textContent;
  const car = $('#car-photo');
  car.src = new URL(spb ? 'spb.webp' : 'car.webp', car.src).href;
  car.alt = spb ? 'Серебристый седан у набережной Невы' : 'Серебристый седан у Москва-Сити';
  for (const btn of cities.children) btn.setAttribute('aria-pressed', String(btn.dataset.option === city));
  const url = new URL(location.href);
  url.searchParams.set('city', city);
  history.replaceState(null, '', url);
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
const phone = form.elements.phone;
const statusText = $('#status');
const digits = s => s.replace(/\D/g, '');
function phoneError(message) {
  $('#phone-error').textContent = message;
  phone.setAttribute('aria-invalid', String(Boolean(message)));
}
function masked(n) {
  if (!n) return '';
  const groups = [n.slice(0,3), n.slice(3,6), n.slice(6,8), n.slice(8)];
  return '+7 (' + groups[0] + (groups[1] ? ') ' + groups[1] : '') +
    (groups[2] ? '-' + groups[2] : '') + (groups[3] ? '-' + groups[3] : '');
}
let lastPhone = '';
phone.addEventListener('input', e => {
  const value = phone.value;
  const raw = digits(value);
  let before = digits(value.slice(0, phone.selectionStart)).length;
  const prefix = /^\s*\+/.test(value) || /^[78]/.test(raw);
  const national = prefix ? raw.slice(1) : raw;
  if (national.length > 10 || /[^\d\s()+–—-]/.test(value) || (value.trim().startsWith('+') && raw && !raw.startsWith('7'))) {
    phone.value = lastPhone;
    if (e.inputType !== 'insertText' || e.data?.length !== 1) {
      phone.value = lastPhone = '';
      phoneError('Проверьте номер. После +7 должно быть ровно 10 цифр.');
    }
    return;
  }
  phoneError('');
  statusText.textContent = '';
  lastPhone = national ? masked(national) : (raw && !e.inputType?.startsWith('delete') ? '+7 ' : '');
  phone.value = lastPhone;
  // При исправлении цифры в середине сохраняем позицию курсора.
  before += prefix ? 0 : 1;
  let pos = 0;
  while (pos < lastPhone.length && before > 0) {
    if (/\d/.test(lastPhone[pos])) before--;
    pos++;
  }
  if (lastPhone && !national) pos = lastPhone.length;
  phone.setSelectionRange(pos, pos);
});
form.onsubmit = async e => {
  e.preventDefault();
  if (fields.disabled || fields.hidden) return;
  const number = digits(phone.value);
  if (!/^7\d{10}$/.test(number)) {
    phoneError('Введите 10 цифр после +7.');
    phone.focus();
    return;
  }
  const submission = Object.fromEntries(new FormData(form));
  submission.phone = '+' + number;
  submission.t = String(openedAt);
  if (selectedCity) submission.city = selectedCity;
  const lock = busy => {
    fields.disabled = picker.disabled = busy;
    form.setAttribute('aria-busy', String(busy));
  };
  openCities(false);
  lock(true);
  statusText.textContent = 'Отправляем…';
  // При автозаполнении дожидаемся минимального времени формы на сервере.
  const wait = openedAt + 3200 - Date.now();
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
  try {
    const response = await fetch('https://zayavka.tur-laser.ru/sayt/vykup', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      credentials: 'omit', signal: controller.signal, body: JSON.stringify(submission)
    });
    if (response.status === 429) {
      statusText.textContent = 'Слишком много заявок. Попробуйте позже или позвоните нам.';
      return;
    }
    if (response.status === 400) {
      statusText.textContent = 'Проверьте данные. Если страница открыта давно, обновите её.';
      return;
    }
    if (!response.ok || (await response.json()).ok !== true) throw new Error();
    fields.hidden = true;
    form.reset();
    lastPhone = '';
    statusText.textContent = '';
    $('#received').hidden = false;
    $('#received').focus();
  } catch {
    statusText.textContent = 'Не удалось подтвердить доставку. Данные сохранены в форме. Позвоните нам или повторите попытку.';
  } finally {
    clearTimeout(timer);
    lock(false);
  }
};
sendButton.disabled = false;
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

let touchStart;
dialog.addEventListener('touchstart', e => {
  touchStart = e.touches.length === 1 ? e.touches[0] : null;
}, {passive:true});
dialog.addEventListener('touchend', e => {
  if (!touchStart) return;
  const dx = e.changedTouches[0].clientX - touchStart.clientX;
  const dy = e.changedTouches[0].clientY - touchStart.clientY;
  if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) showPhoto(selected + (dx < 0 ? 1 : -1));
  touchStart = null;
});
