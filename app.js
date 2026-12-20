/* =========================================================
   KATALOG FILM GRATIS - Internet Archive (legal, tanpa API key)
   ID elemen HTML tetap sama seperti versi TMDB sebelumnya.
   ========================================================= */

/* ---------- 1. CONFIG ---------- */
const CONFIG = {
  IA: "https://archive.org",
  BASE_Q: "collection:feature_films AND mediatype:movies",
  PLACEHOLDER: "https://via.placeholder.com/300x450?text=No+Poster",
  HERO_COUNT: 5,
  ROW_COUNT: 20,
  SLIDE_MS: 5000,
  TIMEOUT_MS: 12000,
};

// ID genre lama TMDB -> kata kunci subject di Internet Archive
const GENRE_SUBJECT = {
  28: "action", 12: "adventure", 16: "animation", 35: "comedy", 80: "crime",
  99: "documentary", 18: "drama", 10751: "family", 14: "fantasy", 36: "history",
  27: "horror", 10402: "musical", 9648: "mystery", 10749: "romance",
  878: "science fiction", 53: "thriller", 10752: "war", 37: "western",
};

/* ---------- 2. STATE ---------- */
const state = { currentSlide: 0, totalSlides: 0, slideTimer: null };

/* ---------- 3. HELPERS ---------- */
const $ = (id) => document.getElementById(id);

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const first = (v) => (Array.isArray(v) ? v[0] : v);

const stripHtml = (html = "") =>
  (new DOMParser().parseFromString(html, "text/html").body.textContent || "").trim();

const thumbUrl = (id) => `${CONFIG.IA}/services/img/${encodeURIComponent(id)}`;
const embedUrl = (id) => `${CONFIG.IA}/embed/${encodeURIComponent(id)}`;

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- 4. API LAYER (Internet Archive) ---------- */
async function iaSearch({ q = CONFIG.BASE_Q, sort = "downloads desc", rows = CONFIG.ROW_COUNT } = {}) {
  const p = new URLSearchParams();
  p.set("q", q);
  ["identifier", "title", "year", "downloads"].forEach((f) => p.append("fl[]", f));
  p.append("sort[]", sort);
  p.set("rows", rows);
  p.set("output", "json");
  const json = await fetchJson(`${CONFIG.IA}/advancedsearch.php?${p}`);
  return (json.response?.docs || []).map(normalize);
}

async function iaMetadata(id) {
  const json = await fetchJson(`${CONFIG.IA}/metadata/${encodeURIComponent(id)}`);
  return json.metadata || {};
}

function normalize(d) {
  return {
    id: d.identifier,
    title: first(d.title) || d.identifier,
    poster: thumbUrl(d.identifier),
    year: d.year || "",
  };
}

const queries = {
  popular: () => ({ sort: "downloads desc" }),
  trending: (win) => ({ sort: win === "day" ? "week desc" : "month desc" }),
  search: (text) => {
    const safe = text.replace(/["\\]/g, "");
    return { q: `${CONFIG.BASE_Q} AND title:("${safe}")` };
  },
  genre: (tmdbId) => {
    const subject = GENRE_SUBJECT[Number(tmdbId)];
    return subject ? { q: `${CONFIG.BASE_Q} AND subject:("${subject}")` } : null;
  },
};

/* ---------- 5. UI: HERO SLIDER ---------- */
async function loadHeroSlider() {
  const movies = await iaSearch({ ...queries.popular(), rows: CONFIG.HERO_COUNT });
  state.totalSlides = movies.length;
  state.currentSlide = 0;

  const wrapper = $("slidesWrapper");
  const dots = $("sliderDots");
  wrapper.innerHTML = "";
  dots.innerHTML = "";

  movies.forEach((m, i) => {
    const slide = document.createElement("div");
    slide.className = "slide";
    slide.style.backgroundImage =
      `linear-gradient(90deg, rgba(0,0,0,.85) 30%, rgba(0,0,0,.35)), url('${m.poster}')`;
    slide.style.backgroundSize = "cover";
    slide.style.backgroundPosition = "center";
    slide.innerHTML = `
      <div class="slide-content">
        <span class="badge-new">Film Gratis</span>
        <h1>${esc(m.title)}</h1>
        <div class="slide-meta">Tahun: ${esc(m.year || "-")}</div>
        <button class="btn-primary" data-id="${esc(m.id)}">Tonton &amp; Detail</button>
      </div>`;
    wrapper.appendChild(slide);

    const dot = document.createElement("button");
    dot.className = `dot ${i === 0 ? "active" : ""}`;
    dot.onclick = () => { goToSlide(i); startAutoSlide(); };
    dots.appendChild(dot);
  });

  startAutoSlide();
}

function goToSlide(index) {
  if (!state.totalSlides) return;
  state.currentSlide = (index + state.totalSlides) % state.totalSlides;
  $("slidesWrapper").style.transform = `translateX(-${state.currentSlide * 100}%)`;
  document.querySelectorAll(".dot").forEach((d, i) => d.classList.toggle("active", i === state.currentSlide));
}

function startAutoSlide() {
  clearInterval(state.slideTimer);
  state.slideTimer = setInterval(() => goToSlide(state.currentSlide + 1), CONFIG.SLIDE_MS);
}

/* ---------- 6. UI: CARDS ---------- */
function renderCards(movies, containerId) {
  const container = $(containerId);
  if (!movies.length) {
    container.innerHTML = `<p style="color:var(--text-muted);padding:16px;">Film tidak ditemukan.</p>`;
    return;
  }
  container.innerHTML = movies.map((m) => `
    <article class="movie-card" data-id="${esc(m.id)}">
      <div class="poster-wrap">
        <img src="${esc(m.poster || CONFIG.PLACEHOLDER)}" alt="Poster Film ${esc(m.title)}" loading="lazy"
             onerror="this.onerror=null;this.src='${CONFIG.PLACEHOLDER}'" />
        <div class="rating-badge">${esc(m.year || "-")}</div>
      </div>
      <div class="card-info">
        <div class="card-title" title="${esc(m.title)}">${esc(m.title)}</div>
        <div class="card-date">${esc(m.year || "-")}</div>
      </div>
    </article>`).join("");
}

async function loadTrending(win = "day") {
  try {
    renderCards(await iaSearch(queries.trending(win)), "trendingRow");
  } catch (e) {
    console.error(e);
    $("trendingRow").innerHTML = `<p style="color:var(--text-muted);padding:16px;">Gagal memuat trending.</p>`;
  }
}

async function loadMovies(opts, titleText) {
  $("katalogTitle").textContent = titleText;
  try {
    renderCards(await iaSearch(opts), "movieGrid");
  } catch (e) {
    console.error(e);
    $("katalogTitle").textContent = "Gagal memuat data";
  }
}

/* ---------- 7. UI: MODAL (detail + player embed + schema SEO) ---------- */
async function openMovieDetail(id) {
  let meta;
  try {
    meta = await iaMetadata(id);
  } catch (e) {
    console.error(e);
    return;
  }

  const title = first(meta.title) || id;
  const desc = stripHtml(Array.isArray(meta.description) ? meta.description.join(" ") : meta.description || "");
  const year = String(meta.year || meta.date || "").slice(0, 4);
  const creator = first(meta.director) || first(meta.creator) || "-";
  const license = meta.licenseurl
    ? `<a href="${esc(meta.licenseurl)}" target="_blank" rel="noopener">lisensi</a>`
    : "public domain / sesuai halaman sumber";

  const schemaEl = $("dynamic-schema");
  if (schemaEl) {
    schemaEl.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Movie",
      name: title,
      datePublished: year,
      description: desc.slice(0, 300),
      image: thumbUrl(id),
    });
  }

  $("modalBody").innerHTML = `
    <div class="modal-grid">
      <img src="${esc(thumbUrl(id))}" alt="Poster ${esc(title)}" class="modal-poster" />
      <div>
        <h2>${esc(title)} ${year ? `(${esc(year)})` : ""}</h2>
        <p style="margin:10px 0;color:#e2e8f0;">${esc(desc.slice(0, 600) || "Sinopsis belum tersedia.")}</p>
        <p style="font-size:.85rem;color:var(--text-muted);"><strong>Sutradara/Kreator:</strong> ${esc(creator)}</p>
        <p style="font-size:.8rem;color:var(--text-muted);">Sumber: Internet Archive &bull; ${license}</p>
      </div>
    </div>
    <iframe class="trailer-frame" src="${embedUrl(id)}" allowfullscreen></iframe>`;
  $("movieModal").classList.add("open");
}

function closeModal() {
  $("movieModal").classList.remove("open");
  $("modalBody").innerHTML = ""; // hentikan video
}

/* ---------- 8. EVENT LISTENERS ---------- */
function bindEvents() {
  // slider
  $("prevSlide").onclick = () => { goToSlide(state.currentSlide - 1); startAutoSlide(); };
  $("nextSlide").onclick = () => { goToSlide(state.currentSlide + 1); startAutoSlide(); };
  const hero = $("heroSlider");
  hero.addEventListener("mouseenter", () => clearInterval(state.slideTimer));
  hero.addEventListener("mouseleave", startAutoSlide);

  // klik kartu / tombol detail (event delegation)
  document.addEventListener("click", (e) => {
    const el = e.target.closest(".movie-card[data-id], .btn-primary[data-id]");
    if (el) openMovieDetail(el.dataset.id);
  });

  // modal
  $("modalClose").onclick = closeModal;
  $("movieModal").onclick = (e) => { if (e.target.id === "movieModal") closeModal(); };

  // toggle trending
  document.querySelectorAll(".toggle-btn").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll(".toggle-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      loadTrending(btn.dataset.time);
    };
  });

  // search
  const doSearch = () => {
    const q = $("searchInput").value.trim();
    if (!q) return;
    loadMovies(queries.search(q), `Hasil Pencarian: "${q}"`);
    $("katalog").scrollIntoView({ behavior: "smooth" });
  };
  $("searchBtn").onclick = doSearch;
  $("searchInput").addEventListener("keydown", (e) => { if (e.key === "Enter") doSearch(); });

  // genre
  document.querySelectorAll("[data-genre]").forEach((link) => {
    link.onclick = () => {
      const opts = queries.genre(link.dataset.genre);
      if (!opts) { $("katalogTitle").textContent = `Kategori ${link.textContent} tidak tersedia`; return; }
      loadMovies(opts, `Kategori: ${link.textContent}`);
    };
  });
}

/* ---------- 9. INIT ---------- */
(function init() {
  bindEvents();
  loadHeroSlider().catch((e) => console.error("Hero gagal:", e));
  loadTrending("day");
  loadMovies(queries.popular(), "Film Populer");
})();
