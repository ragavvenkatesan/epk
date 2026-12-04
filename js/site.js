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
    if (el && el.tagName === 'IFRAME' && el.parentNode.classList.contains('yt')) {
      el.parentNode.classList.add('is-playing');
      // Only one thing plays at a time: a newly clicked video pauses the others and any song.
      if (el !== current) {
        current = el;
        pauseVideos(el);
        if (window.pauseSongs) window.pauseSongs();
      }
    }
  }
  // Players are embedded with enablejsapi=1, so they accept commands by message.
  function pauseVideos(except) {
    document.querySelectorAll('.yt iframe[src]').forEach(function (f) {
      if (f !== except && f.contentWindow) {
        f.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', '*');
      }
    });
    if (!except) current = null;
  }
  window.pauseVideos = pauseVideos;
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
window.onSpotifyIframeApiReady = function (IFrameAPI) {
  var players = [];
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

      controller.addListener('playback_update', function (e) {
        var playing = !e.data.isPaused;
        if (playing && !entry.playing) {
          players.forEach(function (other) {
            if (other !== entry && other.playing) other.controller.pause();
          });
          if (window.pauseVideos) window.pauseVideos(null);
        }
        entry.playing = playing;
        row.classList.toggle('is-playing', playing);
      });
    });
  });
};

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
