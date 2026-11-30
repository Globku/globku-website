let reviews = [];

const SITE_NAME = 'Globku';
const DEFAULT_TITLE = 'Globku — Anime Game Reviews';
const DEFAULT_DESC = document.querySelector('meta[name="description"]')
  ? document.querySelector('meta[name="description"]').getAttribute('content') : '';

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Words that can never be a review address (real pages and folders on the site)
const RESERVED_SLUGS = ['reviews', 'about', 'admin', 'css', 'js', 'images', 'index', '404'];

function imageBase(review) {
  return String(review.image || '').replace(/^images\//, '').replace(/\.[a-z0-9]+$/i, '');
}

// Default address: taken from the image name. For a DLC the game part is dropped:
// dbfz_goku -> goku (and mhojendeavor -> endeavor when the game is mhoj)
function defaultSlug(review, parentSlug) {
  const file = imageBase(review);
  if (!file) return slugify(review.title);
  if (review.type !== 'dlc') return slugify(file) || slugify(review.title);
  let name = file;
  if (name.includes('_')) {
    name = name.slice(name.indexOf('_') + 1);
  } else if (parentSlug && slugify(name).startsWith(parentSlug) && slugify(name).length > parentSlug.length) {
    name = slugify(name).slice(parentSlug.length);
  }
  return slugify(name) || slugify(review.title);
}

// A saved slug is kept, unless it is just the old title-based default
function wantedSlug(review, parentSlug) {
  const saved = slugify(review.slug);
  const oldDefault = slugify(review.title);
  if (saved && saved !== oldDefault && saved !== oldDefault + '-' + review.id) return saved;
  return defaultSlug(review, parentSlug) || 'review-' + review.id;
}

// Games live at /game, DLC at /game/dlc. Every address is unique and stable.
function assignSlugs() {
  const usedGames = new Set(RESERVED_SLUGS);
  reviews.filter(r => r.type !== 'dlc').forEach(r => {
    let slug = wantedSlug(r, '');
    if (usedGames.has(slug)) slug = slug + '-' + r.id;
    usedGames.add(slug);
    r.slug = slug;
  });
  const usedDlc = {};
  reviews.filter(r => r.type === 'dlc').forEach(r => {
    const parent = reviews.find(p => p.type !== 'dlc' && p.title.toLowerCase() === String(r.parentGame || '').toLowerCase());
    const parentSlug = parent ? parent.slug : (slugify(r.parentGame) || 'dlc');
    let slug = wantedSlug(r, parentSlug);
    usedDlc[parentSlug] = usedDlc[parentSlug] || new Set();
    if (usedDlc[parentSlug].has(slug)) slug = slug + '-' + r.id;
    usedDlc[parentSlug].add(slug);
    r.slug = slug;
    r.parentSlug = parentSlug;
  });
}

function reviewPath(review) {
  return review.type === 'dlc' ? '/' + review.parentSlug + '/' + review.slug : '/' + review.slug;
}

function loadReviews() {
  fetch('reviews.json')
    .then(r => r.json())
    .then(data => {
      reviews = data;
      assignSlugs();
      // Update dynamic review count stat (main games only, DLC reviews excluded)
      const countEl = document.getElementById('review-count-stat');
      if (countEl) {
        const mainGames = reviews.filter(r => r.type !== 'dlc').length;
        const rounded = Math.floor(mainGames / 10) * 10;
        countEl.textContent = rounded + '+';
      }
      initHome();
      buildFilterBar();
      initReviews();
      route(false);
    })
    .catch(() => {
      console.warn('Could not load reviews.json');
      route(false);
    });
}

function bushiImg(score, size = '') {
  return `<img src="images/bushi/bushi-${score}.png" alt="Score: ${score}/10" class="bushi-score${size ? '-' + size : ''}" onerror="this.style.display='none'">`;
}

function getDlcCount(review) {
  return reviews.filter(r => r.type === 'dlc' && r.parentGame && r.parentGame.toLowerCase() === review.title.toLowerCase()).length;
}

function renderCard(review, clickable = true) {
  const img = review.image
    ? `<img src="${review.image}" alt="${review.title}" class="card-img">`
    : `<div class="card-img-placeholder">${review.title.charAt(0)}</div>`;

  const isDlc = review.type === 'dlc';
  const dlcLabel = isDlc && review.parentGame
    ? `<div class="card-dlc-label"><span class="card-dlc-badge">DLC</span> ${review.parentGame}</div>`
    : '';

  const dlcCount = !isDlc ? getDlcCount(review) : 0;
  const dlcCountBadge = dlcCount > 0
    ? `<div class="card-dlc-count"><span class="dlc-accordion-icon">▸</span> ${dlcCount} DLC ${dlcCount === 1 ? 'Review' : 'Reviews'}</div>`
    : '';

  const tag = clickable ? 'a' : 'div';
  const href = clickable ? ` href="${reviewPath(review)}"` : '';
  return `
    <${tag} class="review-card${isDlc ? ' review-card--dlc' : ''}"${href}>
      ${img}
      <div class="card-body">
        ${dlcLabel}
        <h3 class="card-title">${review.title}</h3>
        <div class="card-info-row">
          <div class="card-info-left">
            <span class="card-platform">${review.platform}</span>
            ${dlcCountBadge}
          </div>
          <div class="card-bushi">${bushiImg(review.score)}</div>
          <div class="card-date-right">
            <span class="card-date">${review.date}</span>
          </div>
        </div>
      </div>
    </${tag}>
  `;
}

// ── ROUTER ──
function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('review-detail').classList.remove('active');
  const isReviewDetail = pageId === 'review-detail';
  const target = document.getElementById(pageId);
  if (target) target.classList.add('active');
  document.querySelectorAll('.nav-links a').forEach(a => {
    a.classList.toggle('active', a.dataset.page === (isReviewDetail ? 'page-reviews' : pageId));
  });
}

function setMeta(title, desc, path) {
  document.title = title;
  const d = document.querySelector('meta[name="description"]');
  if (d) d.setAttribute('content', desc);
  const c = document.querySelector('link[rel="canonical"]');
  if (c) c.setAttribute('href', location.origin + path);
}

function plainText(markdown, max) {
  const t = String(markdown || '').replace(/[*_`#>\[\]]/g, '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trim() + '…' : t;
}

function navigate(path) {
  const current = location.pathname.replace(/\/+$/, '') || '/';
  const next = path.replace(/\/+$/, '') || '/';
  if (current === next) { window.scrollTo(0, 0); return; }
  history.pushState(null, '', path);
  route(true);
}

function route(scrollTop) {
  let path = location.pathname.replace(/\/index\.html$/, '/').replace(/\/+$/, '') || '/';

  // Old links like /#review-12 are sent to the new review URL
  const legacy = location.hash.match(/^#review-(\d+)$/);
  if (legacy) {
    const old = reviews.find(r => r.id === parseInt(legacy[1]));
    if (old) {
      history.replaceState(null, '', reviewPath(old));
      path = reviewPath(old);
    }
  }

  if (path === '/') {
    showPage('page-home');
    setMeta(DEFAULT_TITLE, DEFAULT_DESC, '/');
  } else if (path === '/reviews') {
    showPage('page-reviews');
    setMeta('All Reviews | ' + SITE_NAME, DEFAULT_DESC, '/reviews');
  } else if (path === '/about') {
    showPage('page-about');
    setMeta('About | ' + SITE_NAME, DEFAULT_DESC, '/about');
  } else {
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
    let review = null;
    if (parts.length === 1) {
      review = reviews.find(r => r.type !== 'dlc' && r.slug === parts[0]);
    } else if (parts.length === 2) {
      review = reviews.find(r => r.type === 'dlc' && r.parentSlug === parts[0] && r.slug === parts[1]);
      // first-version links: /reviews/<title-slug>
      if (!review && parts[0] === 'reviews') {
        review = reviews.find(r => slugify(r.title) === parts[1]);
        if (review) history.replaceState(null, '', reviewPath(review));
      }
    }
    if (review) {
      renderReview(review);
    } else {
      showNotFound();
    }
  }

  if (scrollTop) window.scrollTo(0, 0);
}

function showNotFound() {
  showPage('page-404');
  setMeta('Page not found | ' + SITE_NAME, DEFAULT_DESC, location.pathname);
}

function renderReview(review) {

  const detail = document.getElementById('review-detail');
  const heroImg = review.image
    ? `<div class="review-detail-img" style="background-image: url('${review.image}')"></div>`
    : '';

  const ytLink = review.youtubeUrl
    ? `<a href="${review.youtubeUrl}" target="_blank" rel="noopener" class="yt-review-link">
        <svg viewBox="0 0 90 63" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M88.1 9.9C87.1 6.3 84.3 3.5 80.7 2.5C73.6 0.6 45.4 0.6 45.4 0.6C45.4 0.6 17.2 0.6 10.1 2.5C6.5 3.5 3.7 6.3 2.7 9.9C0.8 17 0.8 31.5 0.8 31.5C0.8 31.5 0.8 46 2.7 53.1C3.7 56.7 6.5 59.5 10.1 60.5C17.2 62.4 45.4 62.4 45.4 62.4C45.4 62.4 73.6 62.4 80.7 60.5C84.3 59.5 87.1 56.7 88.1 53.1C90 46 90 31.5 90 31.5C90 31.5 90 17 88.1 9.9Z" fill="#FF0000"/>
          <path d="M36.4 44.9L59.4 31.5L36.4 18.1V44.9Z" fill="white"/>
        </svg>
        Watch the video review
      </a>`
    : '';

  const isDlc = review.type === 'dlc';
  const dlcParentLine = isDlc && review.parentGame
    ? `<div class="review-detail-dlc-label"><span class="card-dlc-badge">DLC</span> ${review.parentGame}</div>`
    : '';

  // Find DLC children for this game
  const dlcChildren = reviews.filter(r => r.type === 'dlc' && r.parentGame && r.parentGame.toLowerCase() === review.title.toLowerCase()).reverse();
  const dlcAccordion = (!isDlc && dlcChildren.length > 0)
    ? `<div class="dlc-accordion">
        <button class="dlc-accordion-toggle" onclick="this.closest('.dlc-accordion').classList.toggle('open')">
          <span class="dlc-accordion-icon">▸</span>
          DLC ${dlcChildren.length === 1 ? 'Review' : 'Reviews'} <span class="dlc-accordion-count">${dlcChildren.length}</span>
        </button>
        <div class="dlc-accordion-body" style="max-height:${5 * 48}px; overflow-y:auto;">
          ${dlcChildren.map(d => `
            <a class="dlc-accordion-item" href="${reviewPath(d)}">
              <span class="dlc-accordion-title">${d.title}</span>
              <div class="dlc-accordion-right">
                <span class="dlc-accordion-date">${d.date}</span>
                ${bushiImg(d.score, 'small')}
              </div>
            </a>
          `).join('')}
        </div>
      </div>`
    : '';

  detail.innerHTML = `
    ${heroImg}
    <div class="review-detail-hero">
      <div class="review-detail-inner">
        <a class="back-btn" href="/reviews">← Back to reviews</a>
        ${dlcParentLine}
        <h1 class="review-detail-title">${review.title}</h1>
        <div class="review-detail-meta-row">
          <div class="review-detail-meta-left">
            <div class="review-detail-platform">${review.platform}</div>
            <div class="review-detail-date">${review.date}</div>
          </div>
          ${ytLink}
        </div>
        ${dlcAccordion}
      </div>
    </div>
    <div class="review-body">
      ${review.content.map(block =>
        block.type === 'heading'
          ? `<h2>${block.text}</h2>`
          : marked.parse(block.text)
      ).join('')}
      <div class="verdict-box">
        <div class="verdict-left">
          <div class="verdict-label">Verdict</div>
          <p>${review.verdict}</p>
        </div>
        <div class="verdict-score">
          ${bushiImg(review.score, 'large')}
        </div>
      </div>
    </div>
  `;

  showPage('review-detail');
  const firstParagraph = (review.content || []).find(b => b.type !== 'heading' && b.text);
  setMeta(
    (review.type === 'dlc' && review.parentGame ? review.title + ' (' + review.parentGame + ' DLC)' : review.title) + ' Review | ' + SITE_NAME,
    plainText(firstParagraph ? firstParagraph.text : review.verdict, 155) || DEFAULT_DESC,
    reviewPath(review)
  );
}

function initHome() {
  const featured = reviews
    .filter(r => r.featured)
    .sort((a, b) => (a.featuredSlot || 99) - (b.featuredSlot || 99))
    .slice(0, 3);
  document.getElementById('home-reviews').innerHTML = featured.map(r => renderCard(r)).join('');
}

function buildFilterBar() {
  const bar = document.getElementById('filter-bar');
  if (!bar) return;

  // Count reviews per IP tag
  const counts = {};
  reviews.forEach(r => {
    if (r.ip) counts[r.ip] = (counts[r.ip] || 0) + 1;
  });

  // Sort by count descending
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const top3 = sorted.slice(0, 3);
  const rest = sorted.slice(3);

  // Label formatter: capitalise each word
  const label = ip => ip.replace(/\b\w/g, c => c.toUpperCase());

  const makeBtn = ([ip]) => {
    const btn = document.createElement('button');
    btn.className = 'filter-btn';
    btn.dataset.filter = ip;
    btn.textContent = label(ip);
    btn.addEventListener('click', () => initReviews(ip));
    return btn;
  };

  // Clear everything except the All button
  bar.innerHTML = '';
  const allBtn = document.createElement('button');
  allBtn.className = 'filter-btn active';
  allBtn.dataset.filter = 'all';
  allBtn.textContent = 'All';
  allBtn.addEventListener('click', () => initReviews('all'));
  bar.appendChild(allBtn);

  top3.forEach(entry => bar.appendChild(makeBtn(entry)));

  if (rest.length > 0) {
    // Hidden extra buttons
    const extras = document.createElement('span');
    extras.className = 'filter-extras';
    extras.style.display = 'none';
    rest.forEach(entry => extras.appendChild(makeBtn(entry)));
    bar.appendChild(extras);

    // More / Less toggle
    const toggle = document.createElement('button');
    toggle.className = 'filter-btn filter-more';
    toggle.textContent = 'More ▾';
    toggle.addEventListener('click', () => {
      const open = extras.style.display !== 'none';
      extras.style.display = open ? 'none' : 'inline-flex';
      toggle.textContent = open ? 'More ▾' : 'Less ▴';
    });
    bar.appendChild(toggle);
  }
}

function initReviews(filter = 'all') {
  let baseGames;
  if (filter === 'all') {
    baseGames = reviews.filter(r => r.type !== 'dlc');
  } else {
    baseGames = reviews.filter(r => r.type !== 'dlc' && r.ip && r.ip.includes(filter));
  }

  document.getElementById('all-reviews').innerHTML = baseGames.map(r => renderCard(r)).join('');

  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === filter);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loadReviews();

  // Internal links navigate without a full reload, but still behave like real
  // links (open in new tab, copy address, etc.)
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const href = a.getAttribute('href');
    if (!href || !href.startsWith('/') || href.startsWith('//')) return;
    e.preventDefault();
    navigate(href);
  });

  window.addEventListener('popstate', () => route(false));
});
