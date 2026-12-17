// Videos: the real YouTube player sits under a dark overlay that lets clicks through.
// When the visitor clicks into a player, the overlay comes off.
// Highlight windows load their videos when opened and reset them when closed.
(function () {
  // A click into a player moves focus into its iframe. The page only hears a 'blur' when
  // focus first leaves it; moving from one player to another fires nothing. So while
  // focus is away, keep checking which player has it.
  var watch = null;
  var current = null;
  function markActive() {
    var el = document.activeElement;
    var inSong = el && el.tagName === 'IFRAME' && el.classList.contains('track__alt');
    if (el && el.tagName === 'IFRAME' && (inSong || el.parentNode.classList.contains('yt'))) {
      if (!inSong) el.parentNode.classList.add('is-playing');
      // Only one thing plays at a time: a newly clicked video pauses the others and any song.
      if (el !== current) {
        current = el;
        pauseVideos(el);
        stopApple(el);
        if (window.pauseSongs) window.pauseSongs();
      }
    }
  }
  // Players are embedded with enablejsapi=1, so they accept commands by message.
  function pauseVideos(except) {
    document.querySelectorAll('.yt iframe[src], iframe.track__alt[data-kind="yt"]').forEach(function (f) {
      if (f !== except && f.contentWindow) {
        f.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', '*');
      }
    });
    if (!except) current = null;
  }
  window.pauseVideos = pauseVideos;
  // Apple's player takes no commands, so reloading it is the way to stop it.
  function stopApple(except) {
    document.querySelectorAll('iframe.track__alt[data-kind="apple"]').forEach(function (f) {
      if (f !== except) f.src = f.src;
    });
  }
  window.stopApple = stopApple;
  window.addEventListener('blur', function () {
    setTimeout(markActive, 0);
    if (!watch) watch = setInterval(markActive, 250);
  });
  window.addEventListener('focus', function () {
    clearInterval(watch);
    watch = null;
  });

  document.querySelectorAll('[data-open]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var dialog = document.getElementById(btn.dataset.open);
      if (!dialog) return;
      dialog.querySelectorAll('iframe[data-src]').forEach(function (f) {
        if (!f.getAttribute('src')) f.src = f.dataset.src;
      });
      dialog.showModal();
    });
  });

  document.querySelectorAll('dialog.highlights').forEach(function (dialog) {
    dialog.querySelector('[data-close]').addEventListener('click', function () {
      dialog.close();
    });
    // Click on the dark backdrop closes the dialog.
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', function () {
      dialog.querySelectorAll('iframe[data-src]').forEach(function (f) { f.removeAttribute('src'); });
      dialog.querySelectorAll('.yt').forEach(function (y) { y.classList.remove('is-playing'); });
    });
  });
})();

// Songs: each row holds Spotify's own compact player (dark theme). Visitors press Spotify's
// play button directly, so a song starts on the first click. Starting one song pauses any other
// song and any video; starting a video pauses any song.
// Without JavaScript (or if Spotify's player fails to load) each row is a link to the song on Spotify.
// On phones there are no players at all: each song is its title, date and service links.
window.songLinksOnly = window.matchMedia('(max-width: 700px)').matches;
window.onSpotifyIframeApiReady = function (IFrameAPI) {
  var players = [];
  if (window.songLinksOnly) return;
  window.pauseSongs = function () {
    players.forEach(function (p) { if (p.playing) p.controller.pause(); });
  };

  document.querySelectorAll('.track__player[data-uri]').forEach(function (slot) {
    var row = slot.closest('.track');
    var target = document.createElement('div');
    slot.innerHTML = '';
    slot.appendChild(target);

    IFrameAPI.createController(target, { uri: slot.dataset.uri, width: '100%', height: 80, theme: 'dark' }, function (controller) {
      var entry = { controller: controller, playing: false };
      players.push(entry);
      slot.spotify = entry;

      controller.addListener('playback_update', function (e) {
        var playing = !e.data.isPaused;
        if (playing && !entry.playing) {
          players.forEach(function (other) {
            if (other !== entry && other.playing) other.controller.pause();
          });
          if (window.pauseVideos) window.pauseVideos(null);
          if (window.stopApple) window.stopApple(null);
        }
        entry.playing = playing;
        row.classList.toggle('is-playing', playing);
      });
    });
  });
};

// Songs: the Spotify, YouTube Music and Apple Music logos beside each song switch that row's
// player to that service (on phones they are plain links). Leaving YouTube or Apple removes
// that player, which stops it.
(function () {
  if (window.songLinksOnly) return;
  document.querySelectorAll('.track__links a[data-service]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var row = a.closest('.track');
      var slot = row.querySelector('.track__player');
      var service = a.dataset.service;
      row.querySelectorAll('.track__links a').forEach(function (b) { b.classList.toggle('is-active', b === a); });
      var old = slot.querySelector('.track__alt');
      if (old) old.remove();
      if (service === 'spotify') { slot.classList.remove('is-alt'); return; }
      if (slot.spotify && slot.spotify.playing) slot.spotify.controller.pause();
      var f = document.createElement('iframe');
      f.className = 'track__alt';
      f.dataset.kind = service;
      f.title = row.querySelector('.track__links').getAttribute('aria-label').replace(/^Play (.*) on$/, '$1') + ' on ' + a.getAttribute('aria-label');
      if (service === 'yt') {
        f.src = 'https://www.youtube-nocookie.com/embed/' + slot.dataset.yt + '?enablejsapi=1&autoplay=1';
        f.allow = 'autoplay; encrypted-media; picture-in-picture';
        f.allowFullscreen = true;
      } else {
        f.src = 'https://embed.music.apple.com/us/album/' + slot.dataset.apple;
        f.allow = 'autoplay *; encrypted-media *; clipboard-write';
        f.setAttribute('sandbox', 'allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation');
      }
      slot.classList.add('is-alt');
      slot.appendChild(f);
      // Only one thing plays at a time.
      if (window.pauseSongs) window.pauseSongs();
      if (window.pauseVideos) window.pauseVideos(f);
      if (window.stopApple) window.stopApple(f);
    });
  });
})();

// Hero: layered scroll. As the visitor scrolls down, the photo drifts out more slowly than
// the page (and eases in a little), the stage lights drift at a different speed, and the
// logo sinks slightly while fading out. The corner mandalas slide in as the hero leaves. Skipped for visitors who ask for reduced motion.
(function () {
  var hero = document.querySelector('.hero');
  if (!hero || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var bg = hero.querySelector('.hero__bg');
  var lights = hero.querySelector('.hero__lights');
  var inner = hero.querySelector('.hero__inner');
  var corners = document.querySelector('.page-corners');
  var ticking = false;

  function update() {
    ticking = false;
    var h = hero.offsetHeight;
    var y = Math.min(Math.max(window.scrollY - hero.offsetTop, 0), h);
    var p = y / h;
    if (bg) bg.style.transform = 'translate3d(0,' + (y * 0.45) + 'px,0) scale(' + (1 + p * 0.08) + ')';
    if (lights) lights.style.transform = 'translate3d(0,' + (y * 0.2) + 'px,0)';
    if (inner) {
      inner.style.transform = 'translate3d(0,' + (y * 0.3) + 'px,0) scale(' + (1 - p * 0.06) + ')';
      inner.style.opacity = Math.max(0, 1 - p * 1.7).toFixed(3);
    }
    // Corner mandalas stay hidden over the hero and slide in from the corners as it leaves.
    if (corners) corners.style.setProperty('--reveal', Math.min(1, Math.max(0, (p - 0.35) / 0.6)).toFixed(3));
  }

  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
  }, { passive: true });
  window.addEventListener('resize', update);
  update();
})();

// Draw-in on scroll: ornaments trace themselves and hairlines grow as they come into view.
// Pieces arriving together follow one another in a short cascade.
(function () {
  if (!document.documentElement.classList.contains('motion')) return;
  var sel = 'svg.corner, svg.divider, .band, .shows, .show, .facts, .tracks, .track__links';
  var els = document.querySelectorAll(sel);
  if (!('IntersectionObserver' in window)) {
    els.forEach(function (el) { el.classList.add('drawn'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    var k = 0;
    entries.forEach(function (e) {
      // Draw on arrival; anything already scrolled past (after a jump) is simply shown drawn.
      if (!e.isIntersecting && e.boundingClientRect.bottom > 0) return;
      e.target.style.setProperty('--dd', Math.min(k++ * 0.08, 0.8).toFixed(2) + 's');
      e.target.classList.add('drawn');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -6% 0px' });
  els.forEach(function (el) { io.observe(el); });
})();

// Gallery: a new order on every visit, each photo chosen to look unlike the two before it
// (data-s is a tiny 4x4 colour sample of the photo). The strip drifts sideways while it is on
// screen. Hover, touch, wheel, keyboard focus or the arrows pause it, and it goes back to the start at the end.
// Visitors who ask for reduced motion get the same strip without the drift.
(function () {
  var track = document.querySelector('.gallery__track');
  if (!track) return;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var pool = Array.prototype.slice.call(track.children);
  for (var i = pool.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var swap = pool[i]; pool[i] = pool[j]; pool[j] = swap;
  }
  function difference(a, b) {
    if (!a || !b) return 999;
    var sum = 0;
    for (var k = 0; k < a.dataset.s.length; k++) {
      sum += Math.abs(parseInt(a.dataset.s[k], 16) - parseInt(b.dataset.s[k], 16));
    }
    return sum;
  }
  var last = null, beforeLast = null;
  while (pool.length) {
    var best = 0, bestScore = -1;
    for (var c = 0; c < Math.min(pool.length, 14); c++) {
      var score = Math.min(difference(pool[c], last), difference(pool[c], beforeLast) * 1.25);
      if (score > bestScore) { bestScore = score; best = c; }
    }
    beforeLast = last;
    last = pool.splice(best, 1)[0];
    track.appendChild(last);
  }

  // Load photos a little before they slide into view.
  if ('IntersectionObserver' in window) {
    var ahead = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.loading = 'eager';
        ahead.unobserve(e.target);
      });
    }, { root: track, rootMargin: '0px 1600px' });
    var near = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      near.disconnect();
      track.querySelectorAll('img').forEach(function (img) { ahead.observe(img); });
    }, { rootMargin: '800px 0px' });
    near.observe(track);
  }

  var holdUntil = 0, hover = false;
  function hold(ms) { holdUntil = performance.now() + ms; }
  document.querySelectorAll('.gallery__btns button').forEach(function (b) {
    b.addEventListener('click', function () {
      hold(5000);
      track.scrollBy({ left: b.dataset.dir * track.clientWidth * 0.8, behavior: still ? 'auto' : 'smooth' });
    });
  });
  if (still || !('IntersectionObserver' in window)) return;

  var raf = 0, lastTime = 0, pos = 0;
  var speed = window.innerWidth < 700 ? 34 : 48; // pixels per second
  track.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hover = true; });
  track.addEventListener('pointerleave', function () { hover = false; hold(1200); });
  ['pointerdown', 'touchstart', 'touchmove', 'wheel', 'keydown'].forEach(function (type) {
    track.addEventListener(type, function () { hold(3500); }, { passive: true });
  });
  function step(now) {
    var dt = Math.min(now - lastTime, 100) / 1000;
    lastTime = now;
    if (hover || now < holdUntil || track.matches(':focus-visible')) {
      pos = track.scrollLeft;
    } else {
      pos += speed * dt;
      track.scrollLeft = pos;
      if (pos >= track.scrollWidth - track.clientWidth - 1) {
        hold(2500);
        track.scrollTo({ left: 0, behavior: 'smooth' });
      }
    }
    raf = window.requestAnimationFrame(step);
  }
  new IntersectionObserver(function (entries) {
    var seen = entries[entries.length - 1].isIntersecting;
    window.cancelAnimationFrame(raf);
    if (seen) {
      pos = track.scrollLeft;
      lastTime = performance.now();
      raf = window.requestAnimationFrame(step);
    }
  }, { threshold: 0.25 }).observe(track);
})();
