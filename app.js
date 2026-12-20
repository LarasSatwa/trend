const API_KEY = "57E90EA0-987F-450D-93B8-03387171DA15";
const BASE_URL = "https://api4.thetvdb.com/v4";
const PLACEHOLDER = "https://via.placeholder.com/300x450?text=No+Poster";

let currentSlide = 0;
let totalSlides = 0;
let slideInterval;

// ---------- Auth & helper ----------
let tvdbToken = null;
async function getToken() {
  if (tvdbToken) return tvdbToken;
  const saved = sessionStorage.getItem("tvdb_token");
  if (saved) return (tvdbToken = saved);
  const res = await fetch(`${BASE_URL}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apikey: API_KEY }) // kalau key kamu butuh PIN: tambah pin: "xxxx"
  });
  const json = await res.json();
  tvdbToken = json?.data?.token;
  if (!tvdbToken) throw new Error("Login TVDB gagal");
  sessionStorage.setItem("tvdb_token", tvdbToken);
  return tvdbToken;
}

async function tvdb(path) {
  const token = await getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }
  });
  if (res.status === 401) { // token kadaluarsa, login ulang sekali
    tvdbToken = null;
    sessionStorage.removeItem("tvdb_token");
    return tvdb(path);
  }
  const json = await res.json();
  return json.data;
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

// ---------- Genre (map ID TMDB lama -> nama -> ID TVDB) ----------
const TMDB_GENRE_NAMES = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
  99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
  27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance",
  878: "Science Fiction", 53: "Thriller", 10752: "War", 37: "Western"
};
let genreList = null;
async function getGenreId(tmdbId) {
  if (!genreList) genreList = (await tvdb("/genres")) || [];
  const name = (TMDB_GENRE_NAMES[tmdbId] || "").toLowerCase();
  const g = genreList.find(x => x.name.toLowerCase() === name);
  return g ? g.id : null;
}

// ---------- Normalisasi data ----------
const fromFilter = (m) => ({ id: m.id, title: m.name, poster: m.image, year: m.year });
const fromSearch = (m) => ({
  id: m.tvdb_id || String(m.id || "").replace("movie-", ""),
  title: m.name,
  poster: m.image_url || m.thumbnail,
  year: m.year
});

function filterUrl({ year, genre } = {}) {
  let q = `/movies/filter?country=usa&lang=eng&sort=score&sortType=desc`;
  if (year) q += `&year=${year}`;
  if (genre) q += `&genre=${genre}`;
  return q;
}

function getOverview(m) {
  const t = m.translations?.overviewTranslations || [];
  return (t.find(x => x.language === "ind") || t.find(x => x.language === "eng") || {}).overview || "";
}

function getBackdrop(m) {
  // type 15 = Background untuk movie
  const bg = (m.artworks || []).find(a => a.type === 15);
  return bg?.image || m.image || "";
}

// ---------- 1. Hero Slider ----------
async function loadHeroSlider() {
  const year = new Date().getFullYear();
  const list = ((await tvdb(filterUrl({ year }))) || []).slice(0, 5);
  const movies = await Promise.all(
    list.map(m => tvdb(`/movies/${m.id}/extended?meta=translations`).catch(() => null))
  );
  const valid = movies.filter(Boolean);
  totalSlides = valid.length;

  const wrapper = document.getElementById("slidesWrapper");
  const dots = document.getElementById("sliderDots");
  wrapper.innerHTML = "";
  dots.innerHTML = "";

  valid.forEach((m, i) => {
    const slide = document.createElement("div");
    slide.className = "slide";
    slide.style.backgroundImage = `url('${getBackdrop(m)}')`;
    slide.innerHTML = `
      <div class="slide-content">
        <span class="badge-new">Film Terbaru</span>
        <h1>${esc(m.name)}</h1>
        <div class="slide-meta">Rilis: ${esc(m.first_release?.date || m.year || "-")} &bull; ${m.runtime || "-"} menit</div>
        <p class="slide-overview">${esc(getOverview(m) || "Sinopsis belum tersedia.")}</p>
        <button class="btn-primary" onclick="openMovieDetail(${m.id})">Lihat Detail & Trailer</button>
      </div>
    `;
    wrapper.appendChild(slide);

    const dot = document.createElement("button");
    dot.className = `dot ${i === 0 ? "active" : ""}`;
    dot.onclick = () => goToSlide(i);
    dots.appendChild(dot);
  });

  startAutoSlide();
}

function goToSlide(index) {
  if (!totalSlides) return;
  currentSlide = (index + totalSlides) % totalSlides;
  document.getElementById("slidesWrapper").style.transform = `translateX(-${currentSlide * 100}%)`;
  document.querySelectorAll(".dot").forEach((d, i) => d.classList.toggle("active", i === currentSlide));
}

function startAutoSlide() {
  clearInterval(slideInterval);
  slideInterval = setInterval(() => goToSlide(currentSlide + 1), 5000);
}

document.getElementById("prevSlide").onclick = () => { goToSlide(currentSlide - 1); startAutoSlide(); };
document.getElementById("nextSlide").onclick = () => { goToSlide(currentSlide + 1); startAutoSlide(); };

const heroEl = document.getElementById("heroSlider");
heroEl.addEventListener("mouseenter", () => clearInterval(slideInterval));
heroEl.addEventListener("mouseleave", startAutoSlide);

// ---------- 2. Trending (pendekatan: tahun ini vs tahun lalu) ----------
async function loadTrending(timeWindow = "day") {
  const y = new Date().getFullYear();
  const year = timeWindow === "day" ? y : y - 1;
  const data = (await tvdb(filterUrl({ year }))) || [];
  renderCards(data.map(fromFilter), "trendingRow");
}

// ---------- 3. Popular / Search / Genre ----------
async function loadMovies(path, titleText, isSearch = false) {
  document.getElementById("katalogTitle").textContent = titleText;
  const data = (await tvdb(path)) || [];
  renderCards(data.map(isSearch ? fromSearch : fromFilter), "movieGrid");
}

function renderCards(movies, containerId) {
  const container = document.getElementById(containerId);
  container.innerHTML = movies.map(m => {
    const poster = m.poster || PLACEHOLDER;
    return `
      <article class="movie-card" onclick="openMovieDetail(${m.id})">
        <div class="poster-wrap">
          <img src="${esc(poster)}" alt="Poster Film ${esc(m.title)}" loading="lazy" />
          <div class="rating-badge">${esc(m.year || "-")}</div>
        </div>
        <div class="card-info">
          <div class="card-title" title="${esc(m.title)}">${esc(m.title)}</div>
          <div class="card-date">${esc(m.year || "-")}</div>
        </div>
      </article>
    `;
  }).join("");
}

// ---------- 4. Modal Detail + Trailer + SEO Schema ----------
function youtubeId(url = "") {
  const m = url.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/);
  return m ? m[1] : null;
}

async function openMovieDetail(id) {
  const m = await tvdb(`/movies/${id}/extended?meta=translations`);
  if (!m) return;

  const overview = getOverview(m);
  const poster = m.image || "";
  const releaseDate = m.first_release?.date || "";
  const year = (releaseDate || String(m.year || "")).slice(0, 4);

  document.getElementById("dynamic-schema").textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Movie",
    "name": m.name,
    "datePublished": releaseDate || year,
    "description": overview,
    "image": poster
  });

  const trailerObj = (m.trailers || []).find(t => youtubeId(t.url));
  const trailerKey = trailerObj ? youtubeId(trailerObj.url) : null;
  const cast = (m.characters || [])
    .filter(c => c.peopleType === "Actor" && c.personName)
    .slice(0, 5).map(c => c.personName).join(", ");

  document.getElementById("modalBody").innerHTML = `
    <div class="modal-grid">
      <img src="${esc(poster)}" alt="Poster ${esc(m.name)}" class="modal-poster" />
      <div>
        <h2>${esc(m.name)} (${esc(year)})</h2>
        <p style="color:var(--tmdb-mint); margin:6px 0; font-weight:600;">${m.runtime || "-"} menit</p>
        <p style="margin:10px 0; color:#e2e8f0;">${esc(overview || "Sinopsis belum tersedia.")}</p>
        <p style="font-size:0.85rem; color:var(--text-muted);"><strong>Pemeran:</strong> ${esc(cast || "-")}</p>
      </div>
    </div>
    ${trailerKey
      ? `<iframe class="trailer-frame" src="https://www.youtube.com/embed/${trailerKey}" allowfullscreen></iframe>`
      : `<p style="margin-top:16px; color:var(--text-muted);">Trailer belum tersedia.</p>`}
  `;
  document.getElementById("movieModal").classList.add("open");
}

document.getElementById("modalClose").onclick = () => document.getElementById("movieModal").classList.remove("open");
document.getElementById("movieModal").onclick = (e) => { if (e.target.id === "movieModal") e.target.classList.remove("open"); };

// ---------- Event Listeners ----------
document.querySelectorAll(".toggle-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".toggle-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    loadTrending(btn.dataset.time);
  };
});

document.getElementById("searchBtn").onclick = () => {
  const q = document.getElementById("searchInput").value.trim();
  if (!q) return;
  loadMovies(`/search?query=${encodeURIComponent(q)}&type=movie`, `Hasil Pencarian: "${q}"`, true);
  document.getElementById("katalog").scrollIntoView({ behavior: "smooth" });
};

document.querySelectorAll("[data-genre]").forEach(link => {
  link.onclick = async () => {
    const gid = await getGenreId(Number(link.dataset.genre));
    if (!gid) { document.getElementById("katalogTitle").textContent = `Kategori ${link.textContent} tidak tersedia`; return; }
    loadMovies(filterUrl({ genre: gid }), `Kategori: ${link.textContent}`);
  };
});

// ---------- Init ----------
(async () => {
  try {
    await getToken();
    loadHeroSlider();
    loadTrending("day");
    loadMovies(filterUrl(), "Film Populer");
  } catch (e) {
    console.error(e);
    document.getElementById("katalogTitle").textContent = "Gagal terhubung ke TVDB";
  }
})();
