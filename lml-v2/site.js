const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const desktop = matchMedia('(min-width: 1100px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Menu. Desktop: one drop-down at a time (hover, click or keyboard).
// Below 1100px: a full-page panel where each section opens on its own.
const nav = $('#navigation');
const items = $$('.nav__item', nav);
const titles = $$('.nav__title', nav);
const menuButton = $('[data-menu-open]');
const pageParts = $$('.header__top, main, .footer');
let menuTimer;

const openItem = item => titles.forEach(title => title.setAttribute('aria-expanded', title.parentElement === item));
items.forEach(item => {
  const title = $('.nav__title', item);
  item.addEventListener('pointerenter', event => {
    if (!desktop.matches || event.pointerType !== 'mouse') return;
    clearTimeout(menuTimer);
    menuTimer = setTimeout(() => openItem(item), 80);
  });
  item.addEventListener('pointerleave', event => {
    if (!desktop.matches || event.pointerType !== 'mouse') return;
    clearTimeout(menuTimer);
    menuTimer = setTimeout(() => openItem(null), 180);
  });
  title.addEventListener('click', event => {
    const open = title.getAttribute('aria-expanded') === 'true';
    // A mouse click keeps the menu that hovering already opened.
    if (desktop.matches) openItem(open && event.pointerType !== 'mouse' ? null : item);
    else title.setAttribute('aria-expanded', !open);
  });
  item.addEventListener('focusout', event => {
    if (desktop.matches && event.relatedTarget && !item.contains(event.relatedTarget)) openItem(null);
  });
});
function setPanel(open) {
  nav.classList.toggle('is-open', open);
  document.body.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', open);
  pageParts.forEach(part => { part.inert = open; });
}
function closePanel() {
  setPanel(false);
  menuButton.focus();
}
menuButton.addEventListener('click', () => {
  setPanel(true);
  $('[data-menu-close]').focus();
});
$('[data-menu-close]').addEventListener('click', closePanel);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (nav.classList.contains('is-open')) return closePanel();
  const open = desktop.matches && $('.nav__title[aria-expanded="true"]', nav);
  if (!open) return;
  if (open.parentElement.contains(document.activeElement)) open.focus();
  openItem(null);
});
document.addEventListener('pointerdown', event => {
  if (desktop.matches && !nav.contains(event.target)) openItem(null);
});
desktop.addEventListener('change', () => {
  openItem(null);
  setPanel(false);
});

// Hero. The progress bar is the timer: when it is full, the next slide comes in.
const hero = $('.hero');
if (hero) {
  const photos = $$('.hero__photo', hero);
  const slides = $$('.hero__slide', hero);
  const pause = $('[data-pause]', hero);
  const bars = $$('.hero__bars button', hero).filter(button => button !== pause);
  let current = 0;

  function showSlide(next) {
    if (next === current) return;
    photos.forEach((photo, i) => {
      photo.classList.toggle('was-active', i === current);
      photo.classList.toggle('is-active', i === next);
      photo.classList.remove('is-entering');
      photo.replaceChildren();
    });
    if (!calm.matches) {
      const photo = photos[next];
      photo.classList.add('is-entering');
      for (let i = 0; i < 7; i++) {
        const strip = document.createElement('i');
        strip.style.setProperty('--i', i);
        photo.append(strip);
      }
      photo.lastChild.addEventListener('animationend', () => {
        photo.classList.remove('is-entering');
        photo.replaceChildren();
      });
    }
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === next);
      slide.inert = i !== next;
    });
    bars.forEach((bar, i) => {
      if (i === next) bar.setAttribute('aria-current', 'true');
      else bar.removeAttribute('aria-current');
    });
    current = next;
  }
  bars.forEach((bar, i) => {
    bar.addEventListener('click', () => showSlide(i));
    bar.addEventListener('animationend', () => showSlide((current + 1) % slides.length));
  });
  // It waits while someone reads, uses the keyboard, pauses it, or has scrolled past.
  const reasons = new Set();
  function wait(reason, on) {
    if (on) reasons.add(reason);
    else reasons.delete(reason);
    hero.classList.toggle('is-paused', reasons.size > 0);
  }
  const reading = $('.hero__slides', hero);
  reading.addEventListener('pointerenter', event => wait('hover', event.pointerType === 'mouse'));
  reading.addEventListener('pointerleave', () => wait('hover', false));
  hero.addEventListener('focusin', event => wait('focus', event.target.matches(':focus-visible')));
  hero.addEventListener('focusout', () => wait('focus', false));
  pause.addEventListener('click', () => {
    const on = pause.getAttribute('aria-pressed') !== 'true';
    pause.setAttribute('aria-pressed', on);
    wait('button', on);
  });
  new IntersectionObserver(entries => wait('away', !entries.at(-1).isIntersecting)).observe(hero);
}

// Event cards: the one pointed at or focused opens.
const events = $$('.event');
events.forEach(event => ['pointerenter', 'focusin'].forEach(type => event.addEventListener(type, () => {
  events.forEach(other => other.classList.toggle('is-open', other === event));
})));

// Message from the Head: a stack of three cards.
const quotes = $('[data-quotes]');
if (quotes) {
  const cards = $$('.quote', quotes);
  let front = 0;
  function turn(step) {
    front = (front + step + cards.length) % cards.length;
    cards.forEach((card, i) => {
      const place = (i - front + cards.length) % cards.length;
      card.dataset.place = place;
      card.setAttribute('aria-hidden', place !== 0);
    });
  }
  const [previous, next] = $$('button', quotes);
  previous.addEventListener('click', () => turn(-1));
  next.addEventListener('click', () => turn(1));
  turn(0);
}

// Parts fade in once, as they come into view.
const seen = new IntersectionObserver(entries => entries.forEach(entry => {
  if (!entry.isIntersecting) return;
  entry.target.classList.add('is-seen');
  seen.unobserve(entry.target);
}), {threshold: .12, rootMargin: '0px 0px -6% 0px'});
$$('[data-reveal], [data-open]').forEach(part => seen.observe(part));

// About heading: words light up while scrolling. The round photo drifts slightly.
const heading = $('[data-words]');
if (heading) {
  const round = $('.about__round');
  [...heading.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).forEach(node => {
    node.replaceWith(...node.textContent.split(/(\s+)/).filter(Boolean).map(part => {
      if (!part.trim()) return part;
      const word = document.createElement('span');
      word.textContent = part;
      return word;
    }));
  });
  const words = [...heading.children];
  let queued = false;
  function onScroll() {
    queued = false;
    const lit = (innerHeight * .95 - heading.getBoundingClientRect().top) / (innerHeight * .4) * words.length;
    words.forEach((word, i) => word.classList.toggle('is-dim', !calm.matches && i >= lit));
    const box = round.parentElement.getBoundingClientRect();
    if (calm.matches || box.top > innerHeight || box.bottom < 0) return;
    round.style.setProperty('--drift', `${((box.top + box.height / 2) / innerHeight - .5) * 60}px`);
  }
  addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(onScroll);
  }, {passive: true});
  addEventListener('resize', onScroll);
  onScroll();
}

// Search, using the existing LML search index.
const dialog = $('#search');
const form = $('[data-search-form]', dialog);
const statusLine = $('.search__status', dialog);
const results = $('.search__results', dialog);
// Pages already in the new style; every other result opens the original page.
const rebuilt = ['index.html', 'the-department.html', 'programmes.html', 'people.html', 'research.html', 'news.html', 'resources.html', 'contact-us.html'];
let index;

$('[data-search-open]').addEventListener('click', () => {
  dialog.showModal();
  form.elements.q.focus();
});
$('[data-search-close]').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener('keydown', event => {
  // Otherwise the first Escape only clears the search box.
  if (event.key !== 'Escape') return;
  event.preventDefault();
  dialog.close();
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const query = form.elements.q.value.trim().toLowerCase();
  results.replaceChildren();
  if (!query) return;
  statusLine.textContent = 'Searching…';
  try {
    if (!index) {
      const response = await fetch('../lml/search-index.json');
      if (!response.ok) throw new Error('Search index could not be loaded.');
      index = await response.json();
    }
  } catch {
    statusLine.textContent = 'Search is temporarily unavailable. Please use the sitemap.';
    return;
  }
  const terms = query.split(/\s+/);
  const matches = index.filter(page => {
    const text = `${page.title} ${page.text}`.toLowerCase();
    return terms.every(term => text.includes(term));
  });
  statusLine.textContent = `${matches.length} ${matches.length === 1 ? 'page' : 'pages'} found.`;
  results.replaceChildren(...matches.map(page => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    const file = page.path.replace('/lml-redesign/lml/', '');
    link.href = rebuilt.includes(file) ? file : `../lml/${file}`;
    link.textContent = page.title;
    const excerpt = document.createElement('p');
    const start = Math.max(0, page.text.toLowerCase().indexOf(terms[0]) - 55);
    excerpt.textContent = `${start ? '…' : ''}${page.text.slice(start, start + 190)}…`;
    item.append(link, excerpt);
    return item;
  }));
});

// "On this page" box: always open on desktop, closed at first on smaller screens.
const widgets = document.querySelectorAll('[data-widget]');
const setWidgets = () => widgets.forEach(widget => { widget.open = desktop.matches; });
setWidgets();
desktop.addEventListener('change', setWidgets);

// "On this page": marks the section in view.
const rail = document.querySelector('[data-rail]');
if (rail) {
  const links = [...rail.querySelectorAll('a')];
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  let clicked = null;
  const mark = () => {
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    let current = sections.findLastIndex(section => section.getBoundingClientRect().top <= innerHeight * .3);
    if (atEnd) current = sections.length - 1;
    if (clicked !== null) current = clicked;
    links.forEach((link, i) => {
      if (i === Math.max(0, current)) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };
  // A clicked link stays marked until the reader scrolls on their own.
  links.forEach((link, i) => link.addEventListener('click', () => { clicked = i; mark(); }));
  for (const type of ['wheel', 'touchmove', 'keydown']) addEventListener(type, () => { clicked = null; }, {passive: true});
  addEventListener('scroll', mark, {passive: true});
  mark();
}

// People: name search and position filter.
const directory = document.querySelector('[data-people]');
if (directory) {
  const people = [...directory.querySelectorAll('.person')];
  const [all, ...positions] = directory.querySelectorAll('[name="position"]');
  const filter = () => {
    const query = directory.elements.q.value.trim().toLowerCase();
    const chosen = positions.filter(box => box.checked).map(box => box.value);
    people.forEach(person => {
      person.hidden = !person.dataset.name.toLowerCase().includes(query) || (chosen.length > 0 && !chosen.includes(person.dataset.position));
    });
    const count = people.filter(person => !person.hidden).length;
    directory.querySelector('[data-people-status]').textContent = `${count} ${count === 1 ? 'person' : 'people'} found.`;
  };
  directory.addEventListener('change', event => {
    if (event.target === all) positions.forEach(box => { box.checked = false; });
    all.checked = positions.every(box => !box.checked);
    filter();
  });
  directory.addEventListener('input', filter);
  directory.addEventListener('submit', event => { event.preventDefault(); filter(); });
  filter();
}
