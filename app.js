const API_KEY = "57E90EA0-987F-450D-93B8-03387171DA15";
const BASE_URL = "https://api.themoviedb.org/3";
const IMG_W500 = "https://image.tmdb.org/t/p/w500";
const IMG_BACKDROP = "https://image.tmdb.org/t/p/w1280";

let currentSlide = 0;
let totalSlides = 0;
let slideInterval;

// 1. Load Hero Slider (Film Terbaru / Now Playing)
async function loadHeroSlider() {
  const res = await fetch(`${BASE_URL}/movie/now_playing?api_key=${API_KEY}&language=id-ID&page=1`);
  const data = await res.json();
  const movies = (data.results || []).slice(0, 5);
  totalSlides = movies.length;

  const wrapper = document.getElementById("slidesWrapper");
  const dots = document.getElementById("sliderDots");
  wrapper.innerHTML = "";
  dots.innerHTML = "";

  movies.forEach((m, i) => {
    const bg = m.backdrop_path ? `${IMG_BACKDROP}${m.backdrop_path}` : "";
    const slide = document.createElement("div");
    slide.className = "slide";
    slide.style.backgroundImage = `url('${bg}')`;
    slide.innerHTML = `
      <div class="slide-content">
        <span class="badge-new">Film Terbaru</span>
        <h1>${m.title}</h1>
        <div class="slide-meta">⭐ ${m.vote_average.toFixed(1)} / 10 &bull; Rilis: ${m.release_date || "-"}</div>
        <p class="slide-overview">${m.overview || "Sinopsis belum tersedia dalam bahasa Indonesia."}</p>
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

// 2. Load Trending Row
async function loadTrending(timeWindow = "day") {
  const res = await fetch(`${BASE_URL}/trending/movie/${timeWindow}?api_key=${API_KEY}&language=id-ID`);
  const data = await res.json();
  renderCards(data.results || [], "trendingRow");
}

// 3. Load Popular / Search / Genre
async function loadMovies(url, titleText) {
  document.getElementById("katalogTitle").textContent = titleText;
  const res = await fetch(url);
  const data = await res.json();
  renderCards(data.results || [], "movieGrid");
}

function renderCards(movies, containerId) {
  const container = document.getElementById(containerId);
  container.innerHTML = movies.map(m => {
    const poster = m.poster_path ? `${IMG_W500}${m.poster_path}` : "https://via.placeholder.com/300x450?text=No+Poster";
    const score = Math.round((m.vote_average || 0) * 10);
    return `
      <article class="movie-card" onclick="openMovieDetail(${m.id})">
        <div class="poster-wrap">
          <img src="${poster}" alt="Poster Film ${m.title}" loading="lazy" />
          <div class="rating-badge">${score}%</div>
        </div>
        <div class="card-info">
          <div class="card-title" title="${m.title}">${m.title}</div>
          <div class="card-date">${m.release_date || "-"}</div>
        </div>
      </article>
    `;
  }).join("");
}

// 4. Modal Detail + Trailer YouTube + Dynamic SEO Schema
async function openMovieDetail(id) {
  const res = await fetch(`${BASE_URL}/movie/${id}?api_key=${API_KEY}&language=id-ID&append_to_response=videos,credits`);
  const m = await res.json();

  // Inject Schema JSON-LD untuk SEO
  document.getElementById("dynamic-schema").textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Movie",
    "name": m.title,
    "datePublished": m.release_date,
    "description": m.overview,
    "image": m.poster_path ? `${IMG_W500}${m.poster_path}` : "",
    "aggregateRating": { "@type": "AggregateRating", "ratingValue": m.vote_average, "bestRating": "10", "ratingCount": m.vote_count }
  });

  const trailer = (m.videos?.results || []).find(v => v.site === "YouTube" && v.type === "Trailer");
  const cast = (m.credits?.cast || []).slice(0, 5).map(c => c.name).join(", ");
  const poster = m.poster_path ? `${IMG_W500}${m.poster_path}` : "";

  document.getElementById("modalBody").innerHTML = `
    <div class="modal-grid">
      <img src="${poster}" alt="Poster ${m.title}" class="modal-poster" />
      <div>
        <h2>${m.title} (${(m.release_date || "").slice(0,4)})</h2>
        <p style="color:var(--tmdb-mint); margin:6px 0; font-weight:600;">⭐ ${m.vote_average.toFixed(1)}/10 &bull; ${m.runtime || "-"} menit</p>
        <p style="margin:10px 0; color:#e2e8f0;">${m.overview || "Sinopsis belum tersedia."}</p>
        <p style="font-size:0.85rem; color:var(--text-muted);"><strong>Pemeran:</strong> ${cast || "-"}</p>
      </div>
    </div>
    ${trailer ? `<iframe class="trailer-frame" src="https://www.youtube.com/embed/${trailer.key}" allowfullscreen></iframe>` : `<p style="margin-top:16px; color:var(--text-muted);">Trailer belum tersedia.</p>`}
  `;
  document.getElementById("movieModal").classList.add("open");
}

document.getElementById("modalClose").onclick = () => document.getElementById("movieModal").classList.remove("open");
document.getElementById("movieModal").onclick = (e) => { if (e.target.id === "movieModal") e.target.classList.remove("open"); };

// Event Listeners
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
  loadMovies(`${BASE_URL}/search/movie?api_key=${API_KEY}&query=${encodeURIComponent(q)}&language=id-ID`, `Hasil Pencarian: "${q}"`);
  document.getElementById("katalog").scrollIntoView({ behavior: "smooth" });
};

document.querySelectorAll("[data-genre]").forEach(link => {
  link.onclick = () => {
    loadMovies(`${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=${link.dataset.genre}&language=id-ID`, `Kategori: ${link.textContent}`);
  };
});

// Init
loadHeroSlider();
loadTrending("day");
loadMovies(`${BASE_URL}/movie/popular?api_key=${API_KEY}&language=id-ID&page=1`, "Film Populer");