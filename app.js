/* Higher — gospel & Christian music platform. Phase 1 client. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);

  // Backend location: saved in localStorage so the deployed site points at the live server.
  const LIVE = localStorage.getItem("higher_live") || "https://savannah-bin-temporal-incentives.trycloudflare.com";
  const TOKEN_KEY = "higher_token";
  let token = localStorage.getItem(TOKEN_KEY) || "";
  let me = null;          // {user, artist}
  let current = null;     // {track, artistName, cover}
  const audio = new Audio();
  audio.preload = "metadata";

  // ---------- svg icons ----------
  const ICON_PATHS = {
    play: '<path d="M8 5v14l11-7z"/>',
    pause: '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>',
    cart: '<circle cx="9" cy="21" r="1.6"/><circle cx="19" cy="21" r="1.6"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L22 7H6"/>',
    note: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>',
  };
  const IC = (name, cls) => `<svg class="${cls || "ic"}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;

  // ---------- helpers ----------
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.add("hidden"), 3500);
  }
  const fmtN = (n) => "₦" + Number(n || 0).toLocaleString("en-NG");
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function avatarUrl(a) { return a && a.has_avatar ? `${LIVE}/artists/${a.id}/avatar` : null; }
  function coverUrl(t) { return t && t.has_cover ? `${LIVE}/tracks/${t.id}/cover` : null; }
  function streamUrl(t) { return `${LIVE}/tracks/${t.id}/stream`; }
  function thumb(t, cls) {
    const c = coverUrl(t);
    return `<div class="${cls}">${c ? `<img src="${c}" alt="" />` : IC("note")}</div>`;
  }
  async function api(path, opts = {}) {
    const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
    if (token) headers.Authorization = "Bearer " + token;
    const resp = await fetch(LIVE + path, { method: opts.method || "GET", headers, body: opts.body });
    let data = null;
    try { data = await resp.json(); } catch (e) { /* binary */ }
    if (!resp.ok) {
      const err = new Error((data && data.error) || `Request failed (${resp.status})`);
      err.status = resp.status;
      err.data = data;
      throw err;
    }
    return data;
  }
  function show(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.add("hidden"));
    $(id).classList.remove("hidden");
    window.scrollTo(0, 0);
  }

  // ---------- auth ----------
  async function refreshMe() {
    if (!token) { me = null; return; }
    try { me = await api("/me"); } catch (e) { token = ""; localStorage.removeItem(TOKEN_KEY); me = null; }
  }
  function authState() {
    $("mLogin").classList.toggle("hidden", !!me);
    $("mLogout").classList.toggle("hidden", !me);
    $("mStudio").classList.toggle("hidden", !me);
  }
  $("tabLogin").addEventListener("click", () => { $("tabLogin").classList.add("active"); $("tabRegister").classList.remove("active"); $("authLogin").classList.remove("hidden"); $("authRegister").classList.add("hidden"); $("authMsg").textContent = ""; });
  $("tabRegister").addEventListener("click", () => { $("tabRegister").classList.add("active"); $("tabLogin").classList.remove("active"); $("authRegister").classList.remove("hidden"); $("authLogin").classList.add("hidden"); $("authMsg").textContent = ""; });
  $("lBtn").addEventListener("click", async () => {
    $("authMsg").textContent = "";
    try {
      const d = await api("/auth/login", { method: "POST", body: JSON.stringify({ email: $("lEmail").value.trim(), password: $("lPassword").value }) });
      token = d.token; localStorage.setItem(TOKEN_KEY, token);
      await refreshMe();
      authState();
      toast("Welcome back" + (me.user.display_name ? ", " + me.user.display_name.split(" ")[0] : ""));
      show("home"); loadHome();
    } catch (e) { $("authMsg").textContent = e.message; $("authMsg").className = "feedback bad"; }
  });
  $("rBtn").addEventListener("click", async () => {
    $("authMsg").textContent = "";
    try {
      const d = await api("/auth/register", { method: "POST", body: JSON.stringify({ email: $("rEmail").value.trim(), password: $("rPassword").value, display_name: $("rName").value.trim(), role: $("rArtist").checked ? "artist" : "fan" }) });
      token = d.token; localStorage.setItem(TOKEN_KEY, token);
      await refreshMe();
      authState();
      toast("Account created. Welcome to Higher.");
      show("home"); loadHome();
    } catch (e) { $("authMsg").textContent = e.message; $("authMsg").className = "feedback bad"; }
  });
  $("mLogin").addEventListener("click", () => { $("authMsg").textContent = ""; show("auth"); });
  $("mLogout").addEventListener("click", () => { token = ""; localStorage.removeItem(TOKEN_KEY); me = null; authState(); toast("Signed out."); });

  // ---------- menu + nav ----------
  $("hMenu").addEventListener("click", () => $("menu").classList.toggle("hidden"));
  $("mProfile").addEventListener("click", () => { if (!me) return toast("Sign in first."); $("menu").classList.add("hidden"); openStudio(); });
  $("mStudio").addEventListener("click", () => { $("menu").classList.add("hidden"); openStudio(); });
  $("mAbout").addEventListener("click", () => { $("menu").classList.add("hidden"); show("about"); });
  document.querySelectorAll(".back").forEach((b) => b.addEventListener("click", () => show(b.dataset.back)));

  // ---------- home ----------
  let currentSort = "latest";
  async function loadHome() {
    try {
      const [tracksRes, artistsRes] = await Promise.all([api(`/tracks?sort=${currentSort}${$("hSearch").value.trim() ? "&q=" + encodeURIComponent($("hSearch").value.trim()) : ""}`), api("/artists")]);
      renderArtists(artistsRes.artists);
      renderTracks($("hTracks"), tracksRes.tracks, false);
      $("hEmpty").classList.toggle("hidden", tracksRes.tracks.length > 0);
      $("hArtistsWrap").classList.toggle("hidden", artistsRes.artists.length === 0);
    } catch (e) { toast(e.message); }
  }
  document.querySelectorAll("#hSort .chip").forEach((c) => c.addEventListener("click", () => {
    document.querySelectorAll("#hSort .chip").forEach((x) => x.classList.remove("active"));
    c.classList.add("active");
    currentSort = c.dataset.sort;
    loadHome();
  }));
  let searchT;
  $("hSearch").addEventListener("input", () => { clearTimeout(searchT); searchT = setTimeout(loadHome, 350); });

  function renderArtists(list) {
    $("hArtists").innerHTML = list.map((a) => `
      <div class="artist-card" data-id="${a.artist_id}">
        <div class="artist-avatar">${a.has_avatar ? `<img src="${LIVE}/artists/${a.artist_id}/avatar" alt="" />` : IC("user")}</div>
        <b>${esc(a.stage_name)}</b><span>${esc(a.genre || "")}${a.track_count ? " · " + a.track_count + " songs" : ""}</span>
      </div>`).join("");
    $("hArtists").querySelectorAll(".artist-card").forEach((el) => el.addEventListener("click", () => openArtist(el.dataset.id)));
  }

  function renderTracks(container, tracks, showArtistName) {
    container.innerHTML = tracks.map((t) => `
      <div class="track" data-id="${t.id}" data-title="${esc(t.title)}" data-artist="${esc(t.stage_name)}" data-cover="${t.has_cover ? t.id : ""}" data-artist-id="${t.artist_id}">
        ${thumb(t, "t-cover")}
        <div class="t-main">
          <b>${esc(t.title)}</b>
          <span>${showArtistName ? esc(t.stage_name) + " · " : ""}${t.plays} plays</span>
        </div>
        <span class="price-tag">${t.price_ngn > 0 ? fmtN(t.price_ngn) : "Free"}</span>
        <div class="t-actions">
          ${t.price_ngn > 0 ? `<button class="mini-btn buy" data-id="${t.id}" title="Buy">${IC("cart")}</button>` : ""}
          <button class="mini-btn tip-track" data-artist="${t.artist_id}" data-name="${esc(t.stage_name)}" title="Tip artist">${IC("heart")}</button>
        </div>
      </div>`).join("");
    container.querySelectorAll(".track").forEach((el) => el.addEventListener("click", (e) => {
      if (e.target.closest(".mini-btn")) return;
      playTrack({ id: Number(el.dataset.id), title: el.dataset.title, stage_name: el.dataset.artist, has_cover: !!el.dataset.cover, artist_id: Number(el.dataset.artistId) });
    }));
    container.querySelectorAll(".buy").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); openBuy(Number(b.dataset.id)); }));
    container.querySelectorAll(".tip-track").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); openTip(Number(b.dataset.artist), b.dataset.name); }));
  }

  // ---------- player ----------
  function playTrack(t) {
    current = t;
    audio.src = streamUrl(t);
    audio.play().catch(() => toast("Tap play again to start."));
    $("pTitle").textContent = t.title;
    $("pArtist").textContent = t.stage_name;
    $("pCover").innerHTML = t.has_cover ? `<img src="${LIVE}/tracks/${t.id}/cover" alt="" />` : IC("note");
    $("player").classList.remove("hidden");
    $("pToggle").innerHTML = IC("pause");
    document.querySelectorAll(".track").forEach((el) => el.classList.toggle("playing", Number(el.dataset.id) === t.id));
    api(`/tracks/${t.id}/play`, { method: "POST" }).catch(() => {});
  }
  $("pToggle").addEventListener("click", () => {
    if (!current) return;
    if (audio.paused) { audio.play().catch(() => {}); $("pToggle").innerHTML = IC("pause"); }
    else { audio.pause(); $("pToggle").innerHTML = IC("play"); }
  });
  audio.addEventListener("timeupdate", () => { if (audio.duration) $("pSeek").value = String(Math.round((audio.currentTime / audio.duration) * 1000)); });
  $("pSeek").addEventListener("input", () => { if (audio.duration) audio.currentTime = (Number($("pSeek").value) / 1000) * audio.duration; });
  audio.addEventListener("ended", () => { $("pToggle").innerHTML = IC("play"); });
  audio.addEventListener("error", () => toast("Couldn't play that track."));

  // ---------- artist page ----------
  let currentArtistId = null;
  async function openArtist(id) {
    currentArtistId = id;
    try {
      const d = await api(`/artists/${id}`);
      $("aHeader").innerHTML = `
        <div class="big-avatar">${d.artist.has_avatar ? `<img src="${LIVE}/artists/${id}/avatar" alt="" />` : IC("user")}</div>
        <div class="info">
          <h2>${esc(d.artist.stage_name)}</h2>
          ${d.artist.genre ? `<span class="genre-chip">${esc(d.artist.genre)}</span>` : ""}
          ${d.artist.bio ? `<p class="muted small">${esc(d.artist.bio)}</p>` : ""}
          <button class="gold-btn tip-inline" id="aTip">Tip this artist</button>
        </div>`;
      $("aTip").addEventListener("click", () => openTip(id, d.artist.stage_name));
      renderTracks($("aTracks"), d.tracks, false);
      show("artist");
    } catch (e) { toast(e.message); }
  }

  // ---------- tip / buy ----------
  let tipTarget = null, buyTarget = null;
  function openTip(artistId, name) {
    if (!me) { toast("Sign in to tip an artist."); show("auth"); return; }
    tipTarget = artistId;
    $("tipName").textContent = name || "this artist";
    $("tipAmount").value = "";
    $("tipMsg").textContent = "";
    $("tipModal").classList.remove("hidden");
  }
  function openBuy(trackId) {
    if (!me) { toast("Sign in to buy tracks."); show("auth"); return; }
    buyTarget = trackId;
    const el = document.querySelector(`.track[data-id="${trackId}"]`);
    $("buyTitle").textContent = el ? el.dataset.title : "track";
    $("buyMeta").textContent = "You'll be able to download this song forever after purchase.";
    $("buyMsg").textContent = "";
    $("buyModal").classList.remove("hidden");
  }
  document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => $(b.dataset.close).classList.add("hidden")));
  async function doCheckout(kind, msgEl) {
    msgEl.textContent = "";
    try {
      const cfg = await api("/payconfig");
      if (!cfg.enabled) { msgEl.textContent = "Payments are in demo mode. Live payments start once Paystack keys are connected."; msgEl.className = "feedback bad"; return; }
      const body = kind === "tip" ? { kind: "tip", artist_id: tipTarget, amount: parseInt($("tipAmount").value, 10) } : { kind: "buy", track_id: buyTarget };
      const d = await api("/checkout", { method: "POST", body: JSON.stringify(body) });
      msgEl.textContent = "Opening secure payment in a new tab…";
      const w = window.open(d.authorization_url, "_blank");
      if (!w) location.href = d.authorization_url;
    } catch (e) { msgEl.textContent = e.message; msgEl.className = "feedback bad"; }
  }
  $("tipPay").addEventListener("click", () => { const v = parseInt($("tipAmount").value, 10); if (isNaN(v) || v < 100) { $("tipMsg").textContent = "Enter at least 100 naira."; $("tipMsg").className = "feedback bad"; return; } doCheckout("tip", $("tipMsg")); });
  $("buyPay").addEventListener("click", () => doCheckout("buy", $("buyMsg")));

  // ---------- studio ----------
  async function openStudio() {
    if (!me) { toast("Sign in to open your studio."); show("auth"); return; }
    show("studio");
    try {
      const d = await api("/artist/dashboard");
      $("stName").textContent = (me.artist && me.artist.stage_name) ? me.artist.stage_name : me.user.display_name;
      $("stStage").value = (me.artist && me.artist.stage_name) || "";
      $("stGenre").value = (me.artist && me.artist.genre) || "";
      $("stBio").value = (me.artist && me.artist.bio) || "";
      $("stTips").textContent = fmtN(d.tips.gross);
      $("stSales").textContent = fmtN(d.sales.gross);
      $("stNet").textContent = fmtN(d.tips.net + d.sales.net);
      $("stPlays").textContent = String(d.total_plays);
      $("stTracks").innerHTML = d.tracks.map((t) => `
        <div class="track" data-id="${t.id}" data-title="${esc(t.title)}" data-artist="${esc(me.artist ? me.artist.stage_name : me.user.display_name)}" data-cover="${t.has_cover ? t.id : ""}" data-artist-id="${me.user.id}">
          ${thumb(t, "t-cover")}
          <div class="t-main"><b>${esc(t.title)}</b><span>${t.plays} plays · ${t.price_ngn > 0 ? fmtN(t.price_ngn) : "Free"}</span></div>
          <button class="mini-btn del" data-id="${t.id}" title="Delete">${IC("trash")}</button>
        </div>`).join("");
      $("stEmpty").classList.toggle("hidden", d.tracks.length > 0);
      $("stTracks").querySelectorAll(".track").forEach((el) => el.addEventListener("click", (e) => {
        if (e.target.closest(".del")) return;
        playTrack({ id: Number(el.dataset.id), title: el.dataset.title, stage_name: el.dataset.artist, has_cover: !!el.dataset.cover, artist_id: Number(el.dataset.artistId) });
      }));
      $("stTracks").querySelectorAll(".del").forEach((b) => b.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!confirm("Delete this song forever?")) return;
        try { await api(`/tracks/${b.dataset.id}/delete`, { method: "POST" }); toast("Song deleted."); openStudio(); } catch (err) { toast(err.message); }
      }));
    } catch (e) { toast(e.message); }
  }
  $("stSaveProfile").addEventListener("click", async () => {
    try {
      await api("/artist/profile", { method: "POST", body: JSON.stringify({ stage_name: $("stStage").value, genre: $("stGenre").value, bio: $("stBio").value }) });
      await refreshMe();
      toast("Profile saved. You're live as an artist.");
      loadHome();
    } catch (e) { toast(e.message); }
  });
  $("stAvatar").addEventListener("change", async () => {
    const f = $("stAvatar").files[0];
    if (!f) return;
    const ext = "." + (f.name.split(".").pop() || "jpg").toLowerCase();
    try {
      const buf = await f.arrayBuffer();
      const resp = await fetch(`${LIVE}/artist/avatar?ext=${encodeURIComponent(ext)}`, { method: "POST", headers: { Authorization: "Bearer " + token }, body: buf });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "Upload failed");
      toast("Photo uploaded.");
    } catch (e) { toast(e.message); }
  });
  $("upAudio").addEventListener("change", () => { $("upAudioName").textContent = $("upAudio").files[0] ? $("upAudio").files[0].name : ""; });
  $("upCover").addEventListener("change", () => { $("upCoverName").textContent = $("upCover").files[0] ? $("upCover").files[0].name : ""; });
  $("upBtn").addEventListener("click", async () => {
    $("upMsg").textContent = "";
    const af = $("upAudio").files[0];
    if (!af) { $("upMsg").textContent = "Choose an audio file first."; $("upMsg").className = "feedback bad"; return; }
    const title = $("upTitle").value.trim();
    if (!title) { $("upMsg").textContent = "Give the song a title."; $("upMsg").className = "feedback bad"; return; }
    const ext = "." + (af.name.split(".").pop() || "mp3").toLowerCase();
    try {
      $("upBtn").disabled = true;
      $("upMsg").textContent = "Uploading…";
      const buf = await af.arrayBuffer();
      const params = new URLSearchParams({ title, genre: $("upGenre").value.trim(), price: $("upPrice").value || "0", ext });
      const resp = await fetch(`${LIVE}/tracks/upload?${params}`, { method: "POST", headers: { Authorization: "Bearer " + token }, body: buf });
      const d = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(d.error || "Upload failed");
      const trackId = d.track_id;
      const cf = $("upCover").files[0];
      if (cf && trackId) {
        const cext = "." + (cf.name.split(".").pop() || "jpg").toLowerCase();
        const cbuf = await cf.arrayBuffer();
        await fetch(`${LIVE}/tracks/${trackId}/cover?ext=${encodeURIComponent(cext)}`, { method: "POST", headers: { Authorization: "Bearer " + token }, body: cbuf });
      }
      $("upMsg").textContent = "Song is live!";
      $("upMsg").className = "feedback good";
      $("upTitle").value = ""; $("upPrice").value = ""; $("upGenre").value = ""; $("upAudio").value = ""; $("upCover").value = ""; $("upAudioName").textContent = ""; $("upCoverName").textContent = "";
      openStudio();
      loadHome();
    } catch (e) { $("upMsg").textContent = e.message; $("upMsg").className = "feedback bad"; } finally { $("upBtn").disabled = false; }
  });

  // ---------- payment return ----------
  async function checkPaidReturn() {
    const ref = new URLSearchParams(location.search).get("paid");
    if (!ref) return;
    try {
      const d = await api(`/pay/verify?ref=${encodeURIComponent(ref)}`);
      if (d.ok) {
        toast(d.kind === "buy" ? "Payment confirmed. The song is yours — thank you for supporting the artist." : "Tip sent. Thank you for supporting the artist.");
        $("buyModal").classList.add("hidden");
        $("tipModal").classList.add("hidden");
        history.replaceState(null, "", location.pathname);
        if (d.kind === "buy" && d.track_id) {
          // mark track purchasable: re-render home with a download button via a quick reload of state
        }
        loadHome();
      } else toast("Payment not confirmed yet. If you paid, give it a minute and refresh.");
    } catch (e) { toast(e.message); }
  }

  // ---------- boot ----------
  (async () => {
    await refreshMe();
    authState();
    await loadHome();
    show("home");
    await checkPaidReturn();
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
    }
  })();
})();
