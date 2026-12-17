'use strict';

// A specimen moves the real component node so native controls and identifiers stay intact.
const previewQuery = new URLSearchParams(location.search);
const chosenVariant = ['a', 'b', 'c'].includes(previewQuery.get('variant')) ? previewQuery.get('variant') : null;
for (const component of document.querySelectorAll('[data-lml-component]')) {
  component.dataset.variant = chosenVariant || component.dataset.defaultVariant || component.dataset.variant || 'a';
}
const chosenComponent = previewQuery.get('component');
if (chosenComponent) {
  const site = document.querySelector('.site');
  const selected = [...document.querySelectorAll('[data-lml-component]')].find(node => node.dataset.lmlComponent === chosenComponent);
  document.body.dataset.componentPreview = chosenComponent;
  document.querySelector('.skip-link')?.remove();
  if (selected) {
    site.replaceChildren(selected);
    if (selected.tagName === 'DIALOG') selected.open = true;
    if (chosenComponent === 'header') document.body.dataset.headerPreview = 'true';
  } else {
    const message = document.createElement('p');
    message.className = 'lml-preview-missing';
    message.textContent = `The component “${chosenComponent}” is not present on this page.`;
    site.replaceChildren(message);
  }
  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor || document.getElementById(anchor.hash.slice(1))) return;
    const fullPage = new URL(location.href);
    fullPage.searchParams.delete('component');
    fullPage.hash = anchor.hash;
    anchor.href = fullPage.href;
  });
}

function reportComponentHeight() {
  if (window.parent === window || !chosenComponent) return;
  const site = document.querySelector('.site');
  const height = Math.max(120, Math.ceil(site.getBoundingClientRect().height), site.scrollHeight);
  window.parent.postMessage({type: 'edu-specimen-size', height}, location.origin);
}
if (chosenComponent) {
  new ResizeObserver(reportComponentHeight).observe(document.querySelector('.site'));
  window.addEventListener('load', reportComponentHeight);
  document.addEventListener('toggle', reportComponentHeight, true);
  document.fonts.ready.then(reportComponentHeight);
}

const menuButton = document.querySelector('[data-menu-toggle]');
const navigation = document.getElementById('lml-navigation') || document.querySelector('.lml-template-navigation');
const searchDialog = document.getElementById('lml-search');
const searchForm = document.querySelector('[data-search-form]');
let searchIndex;
let searchTrigger;
let searchRun = 0;

// Mobile menu (1201-T3-27): at ≤900px the navigation is a full-page panel that slides in from the right. While it is open
// it is a modal dialog: the page behind is inert and does not scroll, Tab stays in the panel, Esc / close / a link
// closes it, and focus returns to the menu button. Desktop (≥901) keeps the inline menu bar.
const mobileMenu = window.matchMedia('(max-width: 900px)');
const menuBackground = () => [...document.querySelectorAll('.site > :not(.header-v2), body > footer, .header-v2 > :not(#lml-navigation), .skip-link')];
function setMenu(open, {returnFocus = true} = {}) {
  const wasOpen = document.body.hasAttribute('data-menu-open');
  document.body.toggleAttribute('data-menu-open', open);
  menuButton?.setAttribute('aria-expanded', String(open));
  document.documentElement.classList.toggle('lml-scroll-lock', open);
  if (navigation) {
    if (open) {
      navigation.setAttribute('role', 'dialog');
      navigation.setAttribute('aria-modal', 'true');
    } else {
      navigation.removeAttribute('role');
      navigation.removeAttribute('aria-modal');
    }
  }
  menuBackground().forEach(node => { node.inert = open; });
  if (open) navigation?.querySelector('ul a, ul summary')?.focus({preventScroll: true});
  else if (wasOpen && returnFocus) menuButton?.focus({preventScroll: true});
}

menuButton?.addEventListener('click', () => {
  setMenu(menuButton.getAttribute('aria-expanded') !== 'true');
});
navigation?.querySelector('[data-menu-close]')?.addEventListener('click', () => setMenu(false));
navigation?.addEventListener('click', event => {
  if (event.target.closest('a')) setMenu(false, {returnFocus: false});
});
// Focus stays inside the open panel.
navigation?.addEventListener('keydown', event => {
  if (event.key !== 'Tab' || !document.body.hasAttribute('data-menu-open')) return;
  const items = [...navigation.querySelectorAll('button, a[href], summary')].filter(item => item.getClientRects().length);
  if (!items.length) return;
  // Every step is set here: Safari's Tab key skips links, which would otherwise carry focus out of the panel.
  const step = event.shiftKey ? -1 : 1;
  const at = items.indexOf(document.activeElement);
  event.preventDefault();
  items[at < 0 ? 0 : (at + step + items.length) % items.length].focus();
});
// One shared native menu controller: fine-pointer hover, keyboard focus and touch click.
const navigationGroups = [...(navigation?.querySelectorAll('details') || [])];
const hoverNavigation = window.matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
const escapeSuppressed = new WeakSet();
const hoverOpened = new WeakSet();
let keyboardNavigation = false;
document.addEventListener('keydown', event => { if (event.key === 'Tab') keyboardNavigation = true; }, true);
document.addEventListener('pointerdown', () => { keyboardNavigation = false; }, true);
const closeOtherGroups = active => {
  for (const group of navigationGroups) if (group !== active) group.open = false;
};
// Hover intent: changing or closing an open menu waits a moment, and waits on while the pointer is still moving down
// through the menu bar towards the open menu.
let hoverTimer = 0;
let hoverPlan = null;
let pointerY = 0;
// The keyboard never races a waiting hover change: it is carried out first.
document.addEventListener('keydown', () => {
  if (!hoverPlan) return;
  const action = hoverPlan;
  planHover(null);
  action();
}, true);
function planHover(action) {
  clearTimeout(hoverTimer);
  hoverPlan = action;
  hoverTimer = action ? setTimeout(() => { hoverPlan = null; action(); }, 220) : 0;
}
function openByHover(group) {
  planHover(null);
  closeOtherGroups(group);
  group.open = true;
  hoverOpened.add(group);
}
document.addEventListener('pointermove', event => {
  const submenu = hoverPlan && navigation?.querySelector('details[open] > .lml-submenu');
  if (submenu && event.clientY > pointerY && event.clientY < submenu.getBoundingClientRect().top + 4) planHover(hoverPlan);
  pointerY = event.clientY;
}, {passive: true});
for (const group of navigationGroups) {
  group.addEventListener('toggle', () => {
    if (group.open) closeOtherGroups(group);
    else hoverOpened.delete(group);
  });
  group.addEventListener('pointerenter', event => {
    if (!hoverNavigation.matches || event.pointerType === 'touch' || escapeSuppressed.has(group)) return;
    // With another menu open, wait: the pointer may only be crossing this label on its way to that menu's links.
    if (group.open || !navigationGroups.some(item => item.open)) openByHover(group);
    else planHover(() => openByHover(group));
  });
  // A mouse click on the label of a menu that hover has opened leaves it open. Enter / Space (detail 0) and tap still toggle.
  group.querySelector('summary').addEventListener('click', event => {
    if (event.detail && hoverNavigation.matches && hoverOpened.has(group) && group.open) event.preventDefault();
  });
  group.addEventListener('pointerleave', () => {
    escapeSuppressed.delete(group);
    if (hoverNavigation.matches && !keyboardNavigation) planHover(() => closeOtherGroups(null));
  });
  group.addEventListener('focusin', () => {
    if (hoverNavigation.matches && keyboardNavigation && !escapeSuppressed.has(group)) {
      closeOtherGroups(group);
      group.open = true;
    }
  });
  group.addEventListener('focusout', event => {
    // Safari does not focus a link that is clicked: no relatedTarget then, and closing here would lose the click.
    if (event.relatedTarget && !group.contains(event.relatedTarget)) {
      group.open = false;
      escapeSuppressed.delete(group);
    }
  });
}
navigation?.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const group = event.target.closest('details[open]');
  if (!group) return;
  event.preventDefault();
  event.stopPropagation();
  escapeSuppressed.add(group);
  planHover(null);
  group.open = false;
  group.querySelector('summary').focus();
});
document.addEventListener('click', event => {
  if (!navigation?.contains(event.target)) for (const group of navigationGroups) group.open = false;
});
// Hover can open a group while focus remains outside navigation.
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  const group = navigationGroups.find(item => item.open);
  if (!group) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  escapeSuppressed.add(group);
  planHover(null);
  group.open = false;
  group.querySelector('summary').focus();
});
// Leaving the mobile width closes the panel (desktop shows the inline menu).
mobileMenu.addEventListener('change', event => { if (!event.matches) setMenu(false, {returnFocus: false}); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && document.body.hasAttribute('data-menu-open')) {
    setMenu(false);
  }
});

for (const button of document.querySelectorAll('[data-search-open]')) {
  button.addEventListener('click', () => {
    searchTrigger = button;
    searchDialog.showModal();
    searchDialog.querySelector('input').focus();
  });
}
// Header search bar (desktop): the typed query opens the search window with its results.
document.querySelector('[data-header-search]')?.addEventListener('submit', event => {
  event.preventDefault();
  const field = event.currentTarget.elements.q;
  const query = field.value.trim();
  searchTrigger = field;
  searchForm.elements.q.value = query;
  searchDialog.showModal();
  if (query) searchForm.requestSubmit();
  else searchForm.elements.q.focus();
});
document.querySelector('[data-search-close]')?.addEventListener('click', () => searchDialog.close());
searchDialog?.addEventListener('keydown', event => {
  // Chromium's search input otherwise consumes the first Escape to clear its text.
  // Escape dismisses this existing dialog and its close handler restores trigger focus.
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    searchDialog.close();
  }
});
searchDialog?.addEventListener('close', () => searchTrigger?.focus());

searchForm?.addEventListener('submit', async event => {
  event.preventDefault();
  const run = ++searchRun;
  const query = searchForm.elements.q.value.trim();
  const status = searchDialog.querySelector('[data-search-status]');
  const results = searchDialog.querySelector('.lml-search-results');
  results.replaceChildren();
  if (!query) return;
  status.textContent = 'Searching…';
  try {
    if (!searchIndex) {
      const response = await fetch(searchForm.dataset.index);
      if (!response.ok) throw new Error('Search index could not be loaded.');
      searchIndex = await response.json();
    }
    if (run !== searchRun) return;
    const words = query.toLocaleLowerCase().split(/\s+/);
    const matches = searchIndex.filter(page => {
      const text = (page.title + ' ' + page.text).toLocaleLowerCase();
      return words.every(word => text.includes(word));
    });
    status.textContent = `${matches.length} ${matches.length === 1 ? 'page' : 'pages'} found.`;
    for (const page of matches) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = page.path;
      link.textContent = page.title;
      const excerpt = document.createElement('p');
      const position = Math.max(0, page.text.toLocaleLowerCase().indexOf(words[0]) - 55);
      excerpt.textContent = (position ? '…' : '') + page.text.slice(position, position + 190) + '…';
      item.append(link, excerpt);
      results.append(item);
    }
  } catch (error) {
    if (run === searchRun) status.textContent = 'Search is temporarily unavailable. Please use the sitemap.';
  }
});

// "On this page" rail (1201-T3-12): marks the section in view with aria-current="location".
// Active = the last section whose top has passed 30% of the window; at the very bottom, the last section.
// A clicked link (or the #hash on load) stays active until the reader scrolls on their own.
function setUpContentsRail(rail) {
  const links = [...rail.querySelectorAll('a[href^="#"]')];
  const sections = links.map(link => document.getElementById(decodeURIComponent(link.hash.slice(1))));
  if (!links.length || sections.some(section => !section)) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let pinned = null;
  let frame = 0;

  function show(index) {
    links.forEach((link, i) => {
      if (i === index) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    // A rail taller than the window scrolls inside itself; keep the active item in its view.
    const link = links[index];
    if (link && rail.scrollHeight > rail.clientHeight) {
      const top = link.offsetTop - rail.offsetTop;
      if (top < rail.scrollTop || top + link.offsetHeight > rail.scrollTop + rail.clientHeight) {
        rail.scrollTop = top - (rail.clientHeight - link.offsetHeight) / 2;
      }
    }
  }
  function update() {
    frame = 0;
    if (pinned !== null) return show(pinned);
    const root = document.scrollingElement || document.documentElement;
    if (window.innerHeight + window.scrollY >= root.scrollHeight - 2) return show(sections.length - 1);
    const line = window.innerHeight * 0.3;
    let index = 0;
    sections.forEach((section, i) => { if (section.getBoundingClientRect().top <= line) index = i; });
    show(index);
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  function release() { if (pinned !== null) { pinned = null; schedule(); } }

  const observer = new IntersectionObserver(schedule, {threshold: [0, 1], rootMargin: '0px 0px -70% 0px'});
  sections.forEach(section => observer.observe(section));
  window.addEventListener('scroll', schedule, {passive: true});
  window.addEventListener('resize', schedule);
  // Only the reader's own scrolling releases a clicked item (not the smooth scroll the click starts).
  for (const type of ['wheel', 'touchmove']) window.addEventListener(type, release, {passive: true});
  document.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key) && !event.target.closest('input, textarea, select')) release();
  });

  links.forEach((link, i) => link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    pinned = i;
    show(i);
    const section = sections[i];
    section.scrollIntoView({behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start'});
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    // Move the reading position to the section, as a normal in-page link does, without a focus ring on it.
    if (!section.hasAttribute('tabindex')) section.setAttribute('tabindex', '-1');
    section.focus({preventScroll: true});
  }));
  window.addEventListener('hashchange', () => {
    const i = sections.findIndex(section => '#' + section.id === location.hash);
    pinned = i >= 0 ? i : null;
    schedule();
  });

  const start = sections.findIndex(section => '#' + section.id === location.hash);
  if (start >= 0) pinned = start;
  update();
}
if (!chosenComponent) document.querySelectorAll('.lml-rail').forEach(setUpContentsRail);

// Photo galleries (1201-T3-21): the library's lightbox (faculty-home.js .fh-lightbox <dialog>) extended with
// previous / next (buttons, arrow keys, swipe), a "3 / 5" counter, wrap-around and focus return.
function openGallery(gallery, start, trigger) {
  const photos = [...gallery.querySelectorAll('.lml-gallery-open')];
  let index = start;
  const dialog = document.createElement('dialog');
  dialog.className = 'fh-lightbox lml-lightbox';
  dialog.setAttribute('aria-label', 'Photo viewer');
  const close = Object.assign(document.createElement('button'), {type: 'button', className: 'lml-lightbox-close', textContent: 'Close'});
  const prev = Object.assign(document.createElement('button'), {type: 'button', className: 'lml-lightbox-prev', textContent: '‹'});
  const next = Object.assign(document.createElement('button'), {type: 'button', className: 'lml-lightbox-next', textContent: '›'});
  prev.setAttribute('aria-label', 'Previous photo');
  next.setAttribute('aria-label', 'Next photo');
  const figure = document.createElement('figure');
  const img = document.createElement('img');
  const caption = document.createElement('figcaption');
  const counter = Object.assign(document.createElement('p'), {className: 'lml-lightbox-count'});
  counter.setAttribute('aria-live', 'polite');
  figure.append(img, caption);
  dialog.append(close, prev, figure, next, counter);
  function show(i) {
    index = (i + photos.length) % photos.length;
    const thumb = photos[index].querySelector('img');
    img.src = photos[index].dataset.full || thumb.currentSrc || thumb.src;
    img.alt = thumb.alt;
    const sourceCaption = photos[index].closest('figure')?.querySelector('figcaption')?.textContent.trim() || '';
    caption.textContent = sourceCaption;
    caption.hidden = !sourceCaption;
    counter.textContent = `${index + 1} / ${photos.length}`;
  }
  close.addEventListener('click', () => dialog.close());
  prev.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(index - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); show(index + 1); }
  });
  // A click on the dark area (not on the photo or a control) closes the viewer.
  dialog.addEventListener('click', event => { if (event.target === dialog || event.target === figure) dialog.close(); });
  let swipeX = null;
  dialog.addEventListener('pointerdown', event => { if (event.pointerType !== 'mouse') swipeX = event.clientX; });
  dialog.addEventListener('pointerup', event => {
    if (swipeX === null) return;
    const dx = event.clientX - swipeX;
    swipeX = null;
    if (Math.abs(dx) > 40) show(index + (dx < 0 ? 1 : -1));
  });
  dialog.addEventListener('close', () => { dialog.remove(); trigger.focus(); }, {once: true});
  show(index);
  document.body.append(dialog);
  dialog.showModal();
  next.focus();
}
if (!chosenComponent) {
  for (const gallery of document.querySelectorAll('[data-lml-gallery]')) {
    gallery.querySelectorAll('.lml-gallery-open').forEach((button, i) => {
      button.addEventListener('click', () => openGallery(gallery, i, button));
    });
  }
}

for (const directory of document.querySelectorAll('[data-people-filter]')) {
  const queryInput = directory.querySelector('input[name="q"]');
  const roleSelect = directory.querySelector('select[data-role]');
  const people = [...directory.querySelectorAll('[data-person]')];
  const status = directory.querySelector('[data-people-status]');
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  function filterPeople() {
    const query = normalize(queryInput?.value.trim() || '');
    const role = roleSelect?.value || '';
    let visible = 0;
    for (const person of people) {
      const matchesName = normalize(person.dataset.name || person.textContent).includes(query);
      const personRole = person.dataset.role || '';
      const matchesRole = !role || role === 'all' || personRole === role;
      person.hidden = !(matchesName && matchesRole);
      if (!person.hidden) visible++;
    }
    if (status) status.textContent = `${visible} ${visible === 1 ? 'person' : 'people'} found.`;
    reportComponentHeight();
  }
  directory.addEventListener('input', filterPeople);
  directory.addEventListener('change', filterPeople);
  directory.addEventListener('submit', event => { event.preventDefault(); filterPeople(); });
  directory.addEventListener('reset', () => setTimeout(filterPeople, 0));
  filterPeople();
}

// Fade-in as content appears (1201-T3-28; feel of hka.com: 700ms, cubic-bezier(0.4, 0, 0.2, 1), 24px rise, 70ms stagger).
// Only blocks below the fold at load are hidden; each animates once; reduced motion, a #hash or an in-page jump shows
// everything at once. The hidden state needs html.lml-reveal-on, which only this script adds.
(function setUpReveal() {
  if (chosenComponent || !('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || location.hash) return;
  const selectors = [
    '.t3-hero-copy', '.lml-page-banner-copy', 'main > section:not(.t3-hero)', '.lml-section-intro', '.lml-section-body > *',
    '.lml-people-grid > *', '.lml-project-grid > *', '.lml-media-grid > *', '.lml-clab-gallery > *', '.t3-study-grid > li',
    '.t3-news-list > li', '.lml-facts', '.lml-related', '.lml-prefooter-contact', '.lml-contact-panel-intro', '.lml-contact-col',
    '.lml-contact-photo'
  ];
  let candidates = [...document.querySelectorAll(selectors.join(','))]
    .filter(el => !el.closest('header, nav, .lml-rail, footer, dialog'));
  // A block whose own cards animate does not animate itself (no double movement).
  candidates = candidates.filter(el => !candidates.some(other => other !== el && el.contains(other)));
  const fold = window.innerHeight;
  const hidden = candidates.filter(el => el.getBoundingClientRect().top > fold);
  if (!hidden.length) return;
  document.documentElement.classList.add('lml-reveal-on');
  hidden.forEach(el => el.classList.add('lml-reveal'));
  function finish(el) {
    el.classList.remove('lml-reveal', 'is-in');
    el.style.removeProperty('--reveal-delay');
  }
  function revealAll() {
    observer.disconnect();
    failsafe.disconnect();
    document.querySelectorAll('.lml-reveal').forEach(finish);
  }
  // Start the fade for a batch, in document order; the stagger is capped (never drops an item).
  function reveal(elements) {
    elements.filter(el => el.classList.contains('lml-reveal') && !el.classList.contains('is-in'))
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      .forEach((el, i) => {
        observer.unobserve(el);
        el.style.setProperty('--reveal-delay', `${Math.min(i, 5) * 70}ms`);
        el.classList.add('is-in');
        el.addEventListener('transitionend', event => { if (event.propertyName === 'opacity') finish(el); });
        setTimeout(() => finish(el), 1400);
      });
  }
  // 1201-T3-28b: the fade starts as a block crosses 90% of the viewport height…
  const observer = new IntersectionObserver(entries => {
    reveal(entries.filter(entry => entry.isIntersecting).map(entry => entry.target));
  }, {rootMargin: '0px 0px -10% 0px', threshold: 0});
  // …and nothing can be skipped: when scrolling stops (or the window resizes), every hidden block whose top is above the
  // viewport bottom is revealed (jump scrolls, End key, scrollbar drags, tall blocks, blocks resting in the bottom band).
  let sweepTimer = 0;
  function sweep() {
    reveal([...document.querySelectorAll('.lml-reveal:not(.is-in)')].filter(el => el.getBoundingClientRect().top < window.innerHeight));
  }
  function scheduleSweep() {
    clearTimeout(sweepTimer);
    sweepTimer = setTimeout(() => requestAnimationFrame(sweep), 120);
  }
  window.addEventListener('scroll', scheduleSweep, {passive: true});
  window.addEventListener('resize', scheduleSweep);
  // Failsafe: anything still hidden 2.5s after it entered the viewport is shown.
  const failsafe = new IntersectionObserver(entries => {
    entries.filter(entry => entry.isIntersecting).forEach(entry => {
      failsafe.unobserve(entry.target);
      setTimeout(() => { if (entry.target.classList.contains('lml-reveal')) finish(entry.target); }, 2500);
    });
  }, {threshold: 0});
  hidden.forEach(el => { observer.observe(el); failsafe.observe(el); });
  // People filter: cards it shows are visible at once.
  for (const directory of document.querySelectorAll('[data-people-filter]')) {
    const showAll = () => directory.querySelectorAll('.lml-reveal').forEach(finish);
    for (const type of ['input', 'change', 'submit', 'reset']) directory.addEventListener(type, showAll);
  }
  // In-page jumps (rail links, #ids, back / forward) must land on visible content.
  window.addEventListener('hashchange', revealAll);
  document.addEventListener('click', event => { if (event.target.closest('a[href^="#"]')) revealAll(); }, true);
})();

// Existing staff-card fallback: keep the portrait slot when a remote photograph is unavailable.
for (const image of document.querySelectorAll('.lml-person-portrait img')) {
  const fallback = () => {
    image.hidden = true;
    const slot = image.closest('.lml-person-portrait');
    if (!slot.querySelector('.lml-person-photo-pending')) {
      const label = document.createElement('span');
      label.className = 'lml-person-photo-pending';
      label.textContent = 'No photo';
      slot.append(label);
    }
  };
  image.addEventListener('error', fallback, {once: true});
  if (image.complete && !image.naturalWidth) fallback();
}
