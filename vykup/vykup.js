'use strict';
const $ = s => document.querySelector(s);
const form = $('#estimate');
let openedAt = Date.now();
let selectedCity = 'spb';
const sendButton = $('#send');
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
  selectedCity = city;
  $('[data-region]').textContent = cities.querySelector('[data-option="' + city + '"]').textContent;
  for (const btn of cities.children) btn.setAttribute('aria-pressed', String(btn.dataset.option === city));
  const url = new URL(location.href);
  url.searchParams.set('city', city);
  history.replaceState(null, '', url);
}
const requestedCity = params.get('city');
if (requestedCity) chooseCity(requestedCity === 'spb' ? 'spb' : 'other');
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
  submission.city = selectedCity;
  // Короткая форма принимает до 80 символов в поле авто (45 на модель и 35 на отметки).
  const conditions = selectedConditions();
  submission.car = [submission.car.trim(), conditions.join(', ')].filter(Boolean).join(' — ');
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
    $('#chosen').textContent = conditions.join(' · ');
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
function newApplication() {
  openedAt = Date.now();
  for (const button of conditionButtons) button.setAttribute('aria-pressed','false');
  $('#condition-tip').textContent = '';
  $('#chosen').textContent = '';
  $('#received').hidden = true;
  fields.hidden = false;
}
$('#again').onclick = () => {
  newApplication();
  phone.focus();
};
const options = [...document.querySelectorAll('.options button')];
for (const tab of options) {
  tab.onclick = () => {
    for (const btn of options) {
      btn.setAttribute('aria-pressed',String(tab===btn));
      document.getElementById(btn.getAttribute('aria-controls')).hidden = tab!==btn;
    }
  };
}
const conditionButtons = [...document.querySelectorAll('.condition button')];
const selectedConditions = () => conditionButtons.filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.textContent);
const tips = [
  'При звонке оценщик уточнит год выпуска, пробег и комплектацию.',
  'Расскажите, куда пришёлся удар. Фото повреждений можно прислать после звонка.',
  'Скажите, где стоит машина и можно ли к ней подъехать. Обсудим вывоз.',
  'Уточните остаток по кредиту. Вместе обсудим условия банка.'
];
function selectCondition(index, force = false) {
  const button = conditionButtons[index];
  const enable = force || button.getAttribute('aria-pressed') !== 'true';
  if (enable && (index === 0 || index === 2)) conditionButtons[2-index].setAttribute('aria-pressed','false');
  button.setAttribute('aria-pressed',String(enable));
  const active = enable ? index : conditionButtons.findIndex(b => b.getAttribute('aria-pressed') === 'true');
  $('#condition-tip').textContent = tips[active] || '';
  if (active >= 0) options[active].click();
}
conditionButtons.forEach((button,index) => button.onclick = () => selectCondition(index));
document.querySelectorAll('.example a').forEach((link,index) => {
  link.onclick = () => {
    if (fields.disabled) return;
    if (fields.hidden) newApplication();
    selectCondition(index,true);
  };
});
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

const stories = [...document.querySelectorAll('.story')];
const storyList = $('.story-list');
let storyIndex = 0;
function turnStory(delta) {
  stories[storyIndex].hidden = true;
  storyIndex = (storyIndex + delta + stories.length) % stories.length;
  stories[storyIndex].hidden = false;
  $('.story-count').textContent = String(storyIndex+1).padStart(2,'0') + ' / ' + String(stories.length).padStart(2,'0');
}
$('.story-controls button:first-child').onclick = () => turnStory(-1);
$('.story-controls button:last-child').onclick = () => turnStory(1);
storyList.onkeydown = e => {
  if (['ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    turnStory(e.key === 'ArrowLeft' ? -1 : 1);
  }
};
let pointer = null;
storyList.onpointerdown = e => {
  if (!e.isPrimary || e.button !== 0) return;
  pointer = {x:e.clientX, y:e.clientY, id:e.pointerId};
  storyList.setPointerCapture(e.pointerId);
};
storyList.onpointercancel = () => pointer = null;
storyList.onpointerup = e => {
  if (!pointer || e.pointerId!==pointer.id) return;
  const dx=e.clientX-pointer.x, dy=e.clientY-pointer.y;
  pointer=null;
  if (Math.abs(dx) > Math.max(42,1.4*Math.abs(dy))) turnStory(dx<0 ? 1 : -1);
};
