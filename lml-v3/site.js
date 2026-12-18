const home = new URL('.', document.currentScript.src); // the folder of this file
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
// A link to a part of the same page does not load a new page, so the menu closes itself.
nav.addEventListener('click', event => {
  const link = event.target.closest('.nav__menu a');
  if (!link || link.pathname !== location.pathname) return;
  setPanel(false);
  openItem(null);
});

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
$$('[data-reveal], [data-open]').forEach(part => {
  // A very tall part would stay empty for a long scroll, so it shows at once.
  if (part.offsetHeight > innerHeight * 1.5) part.classList.add('is-seen');
  else seen.observe(part);
});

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
// Pages that moved when short pages were joined.
const moved = {
  'about/head-message.html': 'head-message.html',
  'about/milestones.html': 'milestones.html',
  'about/partnerships.html': 'partnerships.html',
  'programmes/undergraduate.html': 'programmes.html#undergraduate',
  'programmes/taught-postgraduate.html': 'programmes.html#taught-postgraduate',
  'programmes/research-postgraduate.html': 'programmes.html#research-postgraduate',
  'programmes/pdp-minors.html': 'programmes.html#professional-development-programmes-pdp',
  'people/honorary-adjunct.html': 'people.html#honorary-adjunct',
  'people/administrative-support.html': 'people.html#administrative-support',
  'people/research-project.html': 'people.html#research-project',
  'research/knowledge-transfer.html': 'knowledge-transfer.html',
  'research/funding.html': 'funding.html',
  'research/facilities.html': 'facilities.html',
  'news/media-coverage.html': 'media-coverage.html',
  'resources/downloads.html': 'downloads.html',
  'resources/guidelines.html': 'guidelines.html',
  'resources/galleries.html': 'galleries.html',
};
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
      const response = await fetch(new URL('../lml/search-index.json', home));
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
    link.href = new URL(moved[file] || file, home);
    link.addEventListener('click', () => dialog.close());
    link.textContent = page.title;
    const excerpt = document.createElement('p');
    const start = Math.max(0, page.text.toLowerCase().indexOf(terms[0]) - 55);
    excerpt.textContent = `${start ? '…' : ''}${page.text.slice(start, start + 190)}…`;
    item.append(link, excerpt);
    return item;
  }));
});

// Home: the large search box shows its results in the same search window.
$('[data-finder]')?.addEventListener('submit', event => {
  event.preventDefault();
  dialog.showModal();
  form.elements.q.value = event.target.elements.q.value;
  form.requestSubmit();
});

// Funding: on desktop one scheme always stays chosen, because its card fills the right side.
$$('[data-schemes] summary').forEach(summary => summary.addEventListener('click', event => {
  if (desktop.matches && summary.parentElement.open) event.preventDefault();
}));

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

// People: visitors choose photos or text only. The choice is kept for the next visit.
const list = document.querySelector('[data-people-list]');
const views = [...document.querySelectorAll('[data-view]')];
if (list && views.length) {
  const show = view => {
    list.dataset.view = view;
    views.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
    try { localStorage.setItem('lml-people-view', view); } catch {}
  };
  views.forEach(button => button.addEventListener('click', () => show(button.dataset.view)));
  let saved = null;
  try { saved = localStorage.getItem('lml-people-view'); } catch {}
  show(saved === 'text' ? 'text' : 'photos');
}


// People: the staff groups share one page. The address says which one is shown.
const panels = $$('[data-panel]');
if (panels.length) {
  const tabs = $$('.subnav a, .nav__menu a').filter(link => link.pathname === location.pathname);
  const first = panels[0].id;
  const showPanel = () => {
    const chosen = panels.find(panel => panel.id === location.hash.slice(1)) || panels[0];
    panels.forEach(panel => panel.classList.toggle('is-on', panel === chosen));
    tabs.forEach(link => {
      if ((link.hash.slice(1) || first) === chosen.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  };
  tabs.forEach(link => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    history.pushState(null, '', link.hash || location.pathname);
    showPanel();
    if (!link.closest('.subnav')) scrollTo({top: 0});
  }));
  addEventListener('popstate', showPanel);
  showPanel();
}

// Photo viewer: one gallery at a time, with previous and next.
const galleries = $$('[data-gallery]');
if (galleries.length) {
  const symbol = (name, size) => `<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const viewer = document.createElement('dialog');
  viewer.className = 'viewer';
  viewer.setAttribute('aria-label', 'Photo viewer');
  viewer.innerHTML = `<div class="viewer__top"><p role="status"></p><button class="icon-button" type="button" data-close aria-label="Close photo">${symbol('close', 26)}</button></div>
    <img alt="">
    <div class="viewer__nav"><button class="icon-button icon-button--back" type="button" data-step="-1" aria-label="Previous photo">${symbol('arrow', 20)}</button><button class="icon-button" type="button" data-step="1" aria-label="Next photo">${symbol('arrow', 20)}</button></div>`;
  document.body.append(viewer);
  let set = [];
  let at = 0;
  const showPhoto = next => {
    at = (next + set.length) % set.length;
    const name = set[at].getAttribute('aria-label').replace('View photo: ', '');
    $('img', viewer).src = set[at].dataset.full;
    $('img', viewer).alt = name;
    $('p', viewer).textContent = `${at + 1} / ${set.length} · ${name}`;
  };
  galleries.forEach(gallery => {
    const photos = $$('[data-full]', gallery);
    photos.forEach((photo, i) => photo.addEventListener('click', () => {
      set = photos;
      showPhoto(i);
      viewer.showModal();
    }));
  });
  viewer.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.dataset.step) showPhoto(at + Number(button.dataset.step));
    else if (button || event.target === viewer) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') showPhoto(at - 1);
    if (event.key === 'ArrowRight') showPhoto(at + 1);
  });
}
