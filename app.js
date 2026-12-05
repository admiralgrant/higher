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
  let audioCtx = null; // Web Audio context (recording, polish, preview)

  // ---------- svg icons ----------
  const ICON_PATHS = {
    play: '<path d="M8 5v14l11-7z"/>',
    pause: '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7M12 8s-1.5-6-4.5-5.5C5 3.2 5.5 7.5 12 8Zm0 0s1.5-6 4.5-5.5C19 3.2 18.5 7.5 12 8Z"/>',
    note1: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    chord: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><path d="M14 9h6M14 13h4" stroke-width="1.2"/>',
    verse: '<path d="M4 6h16M4 10h16M4 14h12M4 18h8"/>',
    chorus: '<path d="M3 12h3l2-6 4 12 3-9 2 3h4"/>',
    bridge: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><path d="M7 3c2 0 2 4 0 4M7 8v2" stroke-width="1.4"/>',
    anthem: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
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
          <button class="mini-btn gift-track" data-artist="${t.artist_id}" data-name="${esc(t.stage_name)}" title="Send a gift">${IC("gift")}</button>
        </div>
      </div>`).join("");
    container.querySelectorAll(".track").forEach((el) => el.addEventListener("click", (e) => {
      if (e.target.closest(".mini-btn")) return;
      playTrack({ id: Number(el.dataset.id), title: el.dataset.title, stage_name: el.dataset.artist, has_cover: !!el.dataset.cover, artist_id: Number(el.dataset.artistId) });
    }));
    container.querySelectorAll(".buy").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); openBuy(Number(b.dataset.id)); }));
    container.querySelectorAll(".gift-track").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); openGift(Number(b.dataset.artist), b.dataset.name); }));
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
          <button class="gold-btn tip-inline" id="aGift">Send a gift</button>
        </div>`;
      $("aGift").addEventListener("click", () => openGift(id, d.artist.stage_name));
      renderTracks($("aTracks"), d.tracks, false);
      show("artist");
    } catch (e) { toast(e.message); }
  }

  // ---------- gifts ----------
  const GIFTS = [
    { name: "Note", naira: 500, icon: "note1" },
    { name: "Chord", naira: 1000, icon: "chord" },
    { name: "Verse", naira: 3000, icon: "verse" },
    { name: "Chorus", naira: 5000, icon: "chorus" },
    { name: "Bridge", naira: 7000, icon: "bridge" },
    { name: "Anthem", naira: 10000, icon: "anthem" },
  ];
  let giftTarget = null, giftChoice = null; // {name, naira} | null
  function openGift(artistId, name) {
    if (!me) { toast("Sign in to send a gift."); show("auth"); return; }
    giftTarget = artistId;
    giftChoice = null;
    $("giftName").textContent = name || "this artist";
    $("giftGrid").innerHTML = GIFTS.map((g) => `
      <button class="gift-tier" data-name="${g.name}" data-naira="${g.naira}">
        ${IC(g.icon)}<b>${g.name}</b><span>${fmtN(g.naira)}</span>
      </button>`).join("");
    $("giftGrid").querySelectorAll(".gift-tier").forEach((b) => b.addEventListener("click", () => {
      $("giftGrid").querySelectorAll(".gift-tier").forEach((x) => x.classList.remove("picked"));
      b.classList.add("picked");
      giftChoice = { name: b.dataset.name, naira: Number(b.dataset.naira) };
      $("giftCustom").value = "";
      $("giftPay").disabled = false;
      $("giftPay").textContent = `Send ${b.dataset.name} · ${fmtN(b.dataset.naira)}`;
    }));
    $("giftCustom").value = "";
    $("giftPay").disabled = true;
    $("giftPay").textContent = "Choose a gift to continue";
    $("giftMsg").textContent = "";
    $("giftModal").classList.remove("hidden");
  }
  function giftAmount() {
    const custom = Number($("giftCustom").value);
    if ($("giftCustom").value && !isNaN(custom)) return { name: "Offering", naira: custom };
    return giftChoice;
  }
  $("giftCustom").addEventListener("input", () => {
    const v = Number($("giftCustom").value);
    if ($("giftCustom").value && !isNaN(v) && v >= 10000) {
      giftChoice = null;
      $("giftGrid").querySelectorAll(".gift-tier").forEach((x) => x.classList.remove("picked"));
      $("giftPay").disabled = false;
      $("giftPay").textContent = `Send Offering · ${fmtN(v)}`;
    } else if (!($("giftCustom").value)) {
      $("giftPay").disabled = !giftChoice;
      $("giftPay").textContent = giftChoice ? `Send ${giftChoice.name} · ${fmtN(giftChoice.naira)}` : "Choose a gift to continue";
    } else {
      $("giftPay").disabled = true;
      $("giftPay").textContent = "Offering must be at least ₦10,000";
    }
  });
  $("giftPay").addEventListener("click", async () => {
    const g = giftAmount();
    if (!g) return;
    if (g.naira < 10000) { /* tier gift always ok */ }
    if (g.naira > 100000) {
      if (!confirm(`Send an Offering of ${fmtN(g.naira)}? Please confirm this amount is correct.`)) return;
    }
    $("giftMsg").textContent = "";
    try {
      const cfg = await api("/payconfig");
      if (!cfg.enabled) { $("giftMsg").textContent = "Gifts are in demo mode. Live gifts start once Paystack keys are connected."; $("giftMsg").className = "feedback bad"; return; }
      const d = await api("/checkout", { method: "POST", body: JSON.stringify({ kind: "tip", artist_id: giftTarget, amount: g.naira, gift: g.name }) });
      $("giftMsg").textContent = "Opening secure payment in a new tab…";
      const w = window.open(d.authorization_url, "_blank");
      if (!w) location.href = d.authorization_url;
    } catch (e) { $("giftMsg").textContent = e.message; $("giftMsg").className = "feedback bad"; }
  });
  // ---------- tip / buy (legacy ids kept for buy) ----------
  let buyTarget = null;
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
  async function doCheckout(msgEl) {
    msgEl.textContent = "";
    try {
      const cfg = await api("/payconfig");
      if (!cfg.enabled) { msgEl.textContent = "Payments are in demo mode. Live payments start once Paystack keys are connected."; msgEl.className = "feedback bad"; return; }
      const d = await api("/checkout", { method: "POST", body: JSON.stringify({ kind: "buy", track_id: buyTarget }) });
      msgEl.textContent = "Opening secure payment in a new tab…";
      const w = window.open(d.authorization_url, "_blank");
      if (!w) location.href = d.authorization_url;
    } catch (e) { msgEl.textContent = e.message; msgEl.className = "feedback bad"; }
  }
  $("buyPay").addEventListener("click", () => doCheckout($("buyMsg")));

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
      $("stGifts").textContent = fmtN(d.tips.gross);
      $("stSales").textContent = fmtN(d.sales.gross);
      $("stNet").textContent = fmtN(d.tips.net + d.sales.net);
      $("stPlays").textContent = String(d.total_plays);
      if (d.gifts && d.gifts.length) {
        $("stGiftList").innerHTML = d.gifts.map((g) => `<span>${IC("gift")} ${esc(g.gift_name || "Offering")} · ${fmtN(g.amount_ngn)}</span>`).join(" · ");
      } else {
        $("stGiftList").textContent = "No gifts yet. Share your artist page with your listeners.";
      }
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
        toast(d.kind === "buy" ? "Payment confirmed. The song is yours — thank you for supporting the artist." : "Gift sent. Thank you for supporting the artist.");
        $("buyModal").classList.add("hidden");
        $("giftModal").classList.add("hidden");
        history.replaceState(null, "", location.pathname);
        if (d.kind === "buy" && d.track_id) {
          // mark track purchasable: re-render home with a download button via a quick reload of state
        }
        loadHome();
      } else toast("Payment not confirmed yet. If you paid, give it a minute and refresh.");
    } catch (e) { toast(e.message); }
  }

  // ---------- record & polish ----------
  let recStream = null, recMedia = null, recChunks = [], recTimer = null;
  let workBuffer = null, workName = "";
  let autoFlag = false;
  let previewNodes = null;

  function decodeBlob(buf) {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    return new Promise((res, rej) => {
      audioCtx.decodeAudioData(buf, res, () => rej(new Error("Couldn't read that audio. Try MP3, M4A or WAV.")));
    });
  }
  function polishSettings() {
    return {
      vol: Number($("ctlVol").value) / 100,
      bass: Number($("ctlBass").value),
      mid: Number($("ctlMid").value),
      treb: Number($("ctlTreb").value),
      reverb: Number($("ctlRev").value) / 100,
      fadeIn: Number($("ctlFi").value),
      fadeOut: Number($("ctlFo").value),
    };
  }
  function setWorkBuffer(buf, name) {
    workBuffer = buf;
    workName = name;
    autoFlag = false;
    $("polishControls").classList.remove("hidden");
    $("recWave").classList.remove("hidden");
    drawRecWave();
    $("ctlVol").value = 100; $("ctlBass").value = 0; $("ctlMid").value = 0; $("ctlTreb").value = 0; $("ctlRev").value = 0;
    $("ctlFi").value = "2"; $("ctlFo").value = "6";
    $("polTitle").value = name;
    $("polGenre").value = "Spoken Word";
    $("polPrice").value = "";
  }
  const rcv = $("recWave"), rcctx = rcv.getContext("2d");
  function drawRecWave() {
    if (!workBuffer) return;
    const w = rcv.clientWidth || 600, h = rcv.height;
    rcctx.clearRect(0, 0, w, h);
    const ch = workBuffer.getChannelData(0);
    const step = Math.max(1, Math.floor(ch.length / w));
    const mid = h / 2;
    rcctx.fillStyle = "rgba(124,58,237,0.55)";
    for (let x = 0; x < w; x++) {
      let max = 0;
      for (let i = x * step; i < (x + 1) * step; i += 8) { const v = Math.abs(ch[i] || 0); if (v > max) max = v; }
      const a = Math.min(1, max) * (h / 2 - 4);
      rcctx.fillRect(x, mid - a, 1, a * 2 || 1);
    }
  }
  window.addEventListener("resize", () => { if (workBuffer) drawRecWave(); });
  document.querySelectorAll("#polishControls input[type=range]").forEach((r) => r.addEventListener("input", () => {
    $("volVal").textContent = Math.round(Number($("ctlVol").value)) + "%";
    $("bassVal").textContent = (Number($("ctlBass").value) > 0 ? "+" : "") + $("ctlBass").value;
    $("midVal").textContent = (Number($("ctlMid").value) > 0 ? "+" : "") + $("ctlMid").value;
    $("trebVal").textContent = (Number($("ctlTreb").value) > 0 ? "+" : "") + $("ctlTreb").value;
    $("revVal").textContent = $("ctlRev").value + "%";
    $("fiVal").textContent = Number($("ctlFi").value).toFixed(1) + "s";
    $("foVal").textContent = Number($("ctlFo").value).toFixed(1) + "s";
  }));

  // recorder
  $("recBtn").addEventListener("click", async () => {
    $("recMsg").textContent = "";
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      $("recMsg").textContent = "Microphone access was blocked. Allow the mic for this site in your browser, then try again.";
      $("recMsg").className = "feedback bad";
      return;
    }
    const mime = MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : (MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "");
    recMedia = new MediaRecorder(recStream, mime ? { mimeType: mime } : undefined);
    recChunks = [];
    recMedia.ondataavailable = (e) => { if (e.data.size) recChunks.push(e.data); };
    recMedia.onstop = async () => {
      recStream.getTracks().forEach((t) => t.stop());
      clearInterval(recTimer);
      try {
        const blob = new Blob(recChunks, { type: recMedia.mimeType || "audio/webm" });
        const decoded = await decodeBlob(await blob.arrayBuffer());
        if (decoded.duration < 1) throw new Error("That recording was too short.");
        setWorkBuffer(decoded, "voice-recording-" + new Date().toISOString().slice(5, 16).replace(/[-T:]/g, ""));
        $("recMsg").textContent = "Recorded " + Math.round(decoded.duration) + " seconds. Polish it below, or upload as is.";
        $("recMsg").className = "feedback good";
      } catch (e) {
        $("recMsg").textContent = "Couldn't load the recording: " + e.message;
        $("recMsg").className = "feedback bad";
      }
    };
    recMedia.start();
    $("recBtn").classList.add("hidden");
    $("recStop").classList.remove("hidden");
    let sec = 0;
    $("recTime").textContent = "Recording… 0:00";
    recTimer = setInterval(() => {
      sec++;
      $("recTime").textContent = "Recording… " + String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0");
    }, 1000);
  });
  $("recStop").addEventListener("click", () => {
    if (recMedia && recMedia.state !== "inactive") recMedia.stop();
    $("recStop").classList.add("hidden");
    $("recBtn").classList.remove("hidden");
    $("recTime").textContent = "";
  });
  $("polishFile").addEventListener("change", async () => {
    const f = $("polishFile").files[0];
    if (!f) return;
    try {
      const decoded = await decodeBlob(await f.arrayBuffer());
      setWorkBuffer(decoded, f.name.replace(/\.[^.]+$/, ""));
      $("recMsg").textContent = "Loaded " + f.name + ". Polish it below, or upload as is.";
      $("recMsg").className = "feedback good";
    } catch (e) { $("recMsg").textContent = e.message; $("recMsg").className = "feedback bad"; }
  });

  // ---- polish engine ----
  function impulseResponse(ctx, seconds, decay) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    return buf;
  }
  function chain(ctx, src, s, auto) {
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = auto ? 90 : 60;
    const bass = ctx.createBiquadFilter(); bass.type = "lowshelf"; bass.frequency.value = 250; bass.gain.value = s.bass;
    const mid = ctx.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 1400; mid.Q.value = 0.8; mid.gain.value = s.mid;
    const treb = ctx.createBiquadFilter(); treb.type = "highshelf"; treb.frequency.value = 6500; treb.gain.value = s.treb + (auto ? 2 : 0);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = auto ? -22 : -18;
    comp.ratio.value = auto ? 3.5 : 2.5;
    comp.attack.value = 0.005; comp.release.value = 0.2; comp.knee.value = 12;
    const g = ctx.createGain();
    const L = workBuffer.duration;
    const vol = s.vol * (auto ? 1.6 : 1);
    const fi = Math.min(s.fadeIn, L / 2), fo = Math.min(s.fadeOut, L / 2);
    g.gain.setValueAtTime(0.0001, 0);
    g.gain.linearRampToValueAtTime(vol, fi);
    g.gain.setValueAtTime(vol, Math.max(fi, L - fo));
    g.gain.linearRampToValueAtTime(0.0001, L);
    let out = g;
    if (s.reverb > 0) {
      const conv = ctx.createConvolver();
      conv.buffer = impulseResponse(ctx, 1.8, 2.8);
      const wet = ctx.createGain(); wet.gain.value = s.reverb;
      const dry = ctx.createGain(); dry.gain.value = 1;
      comp.connect(dry).connect(g);
      comp.connect(conv).connect(wet).connect(g);
    } else {
      comp.connect(g);
    }
    src.connect(hp); hp.connect(bass); bass.connect(mid); mid.connect(treb); treb.connect(comp);
    return out;
  }
  function renderProcessed(s, auto) {
    const sr = 44100;
    const tail = s.reverb > 0 ? 1.5 : 0.1;
    const frames = Math.round((workBuffer.duration + tail) * sr);
    const off = new OfflineAudioContext(1, frames, sr);
    const src = off.createBufferSource();
    src.buffer = workBuffer;
    chain(off, src, s, auto).connect(off.destination);
    src.start(0);
    return off.startRendering().then((buf) => {
      const ch = buf.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
      const target = Math.pow(10, -1 / 20);
      if (peak > 0 && peak < target) {
        const k = target / peak;
        for (let i = 0; i < ch.length; i++) ch[i] *= k;
      }
      return buf;
    });
  }
  function encodeWav(buf) {
    const sr = buf.sampleRate, frames = buf.length, bytes = 44 + frames * 2;
    const out = new DataView(new ArrayBuffer(bytes));
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, "RIFF"); out.setUint32(4, bytes - 8, true); ws(8, "WAVE"); ws(12, "fmt ");
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
    out.setUint32(24, sr, true); out.setUint32(28, sr * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
    ws(36, "data"); out.setUint32(40, frames * 2, true);
    const ch = buf.getChannelData(0);
    let o = 44;
    for (let i = 0; i < frames; i++) {
      const v = Math.max(-1, Math.min(1, ch[i]));
      out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
    return new Uint8Array(out.buffer);
  }
  // auto-polish: apply a tasteful preset, then the artist can preview or upload
  $("autoPolish").addEventListener("click", () => {
    if (!workBuffer) { $("recMsg").textContent = "Record something or choose a file first."; $("recMsg").className = "feedback bad"; return; }
    $("ctlVol").value = 130; $("ctlBass").value = 1; $("ctlMid").value = 2; $("ctlTreb").value = 2; $("ctlRev").value = 14;
    $("ctlFi").value = "2"; $("ctlFo").value = "6";
    document.querySelectorAll("#polishControls input[type=range]").forEach((r) => r.dispatchEvent(new Event("input")));
    autoFlag = true;
    $("polMsg").textContent = "Auto-polish applied: noise cleaned, sound balanced, loudness lifted. Preview it, or upload.";
    $("polMsg").className = "feedback good";
  });
  function stopPreview() {
    if (previewNodes) {
      try { previewNodes.src.stop(); } catch (e) {}
      previewNodes = null;
    }
    $("polishPreview").textContent = "Preview";
    $("polishStop").classList.add("hidden");
  }
  $("polishPreview").addEventListener("click", () => {
    if (!workBuffer) { $("recMsg").textContent = "Record something or choose a file first."; $("recMsg").className = "feedback bad"; return; }
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    stopPreview();
    const src = audioCtx.createBufferSource();
    src.buffer = workBuffer;
    chain(audioCtx, src, polishSettings(), autoFlag).connect(audioCtx.destination);
    src.start(0);
    previewNodes = { src };
    $("polishPreview").textContent = "Playing…";
    $("polishStop").classList.remove("hidden");
    src.onended = () => { previewNodes = null; $("polishPreview").textContent = "Preview"; $("polishStop").classList.add("hidden"); };
  });
  $("polishStop").addEventListener("click", stopPreview);
  $("polUpload").addEventListener("click", async () => {
    $("polMsg").textContent = "";
    if (!workBuffer) { $("polMsg").textContent = "Nothing to upload yet."; $("polMsg").className = "feedback bad"; return; }
    const title = $("polTitle").value.trim();
    if (!title) { $("polMsg").textContent = "Give the track a title."; $("polMsg").className = "feedback bad"; return; }
    try {
      $("polUpload").disabled = true;
      $("polMsg").textContent = "Polishing and uploading…";
      const rendered = await renderProcessed(polishSettings(), autoFlag);
      const wav = encodeWav(rendered);
      const params = new URLSearchParams({ title, genre: $("polGenre").value.trim(), price: $("polPrice").value || "0", ext: ".wav" });
      const resp = await fetch(`${LIVE}/tracks/upload?${params}`, { method: "POST", headers: { Authorization: "Bearer " + token }, body: wav.buffer });
      const d = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(d.error || "Upload failed");
      $("polMsg").textContent = "Track is live on Higher!";
      $("polMsg").className = "feedback good";
      $("polTitle").value = "";
      openStudio();
      loadHome();
    } catch (e) { $("polMsg").textContent = e.message; $("polMsg").className = "feedback bad"; } finally { $("polUpload").disabled = false; }
  });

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
