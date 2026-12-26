/**
 * The e-album: one self-contained HTML file that opens in any browser,
 * turns its pages like a book (click, swipe or the arrow keys), and plays
 * the song if one was added. Everything is inside the file (pages as JPEG,
 * the song, the code), so it works offline and needs no server. Pure.
 */

export interface EAlbumInput {
  title: string;
  /** Page images as data URLs, in order (cover first). */
  pages: string[];
  /** Page width / height. */
  aspect: number;
  /** The song, as a data URL, and where in it to start (seconds). */
  music?: { url: string; start: number };
  /** Background colour around the book. */
  backdrop?: string;
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export function eAlbumHtml(input: EAlbumInput): string {
  const pages = JSON.stringify(input.pages);
  const music = input.music ? JSON.stringify(input.music) : 'null';
  const title = esc(input.title || 'Our album');
  const bg = input.backdrop ?? '#2b2730';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: radial-gradient(circle at 50% 40%, #4a4452, ${bg}); color: #fff; font-family: system-ui, sans-serif; overflow: hidden; user-select: none; }
  .stage { position: absolute; inset: 0 0 64px 0; display: flex; align-items: center; justify-content: center; perspective: 2600px; }
  .book { position: relative; transition: transform 0.6s ease; }
  .leaf { position: absolute; top: 0; left: 50%; width: 50%; height: 100%; transform-origin: left center; transform-style: preserve-3d; transition: transform 0.9s cubic-bezier(.4,.1,.2,1); }
  .leaf.turned { transform: rotateY(-180deg); }
  .face { position: absolute; inset: 0; backface-visibility: hidden; background: #fff center / cover no-repeat; box-shadow: 0 10px 30px rgba(0,0,0,.35); }
  .face.back { transform: rotateY(180deg); }
  .face.front::after, .face.back::after { content: ''; position: absolute; inset: 0; pointer-events: none; }
  .face.front::after { background: linear-gradient(90deg, rgba(0,0,0,.18), rgba(0,0,0,0) 8%); }
  .face.back::after { background: linear-gradient(270deg, rgba(0,0,0,.18), rgba(0,0,0,0) 8%); }
  .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 64px; display: flex; gap: 12px; align-items: center; justify-content: center; }
  button { font: inherit; color: #fff; background: rgba(255,255,255,.14); border: 0; border-radius: 999px; padding: 10px 16px; cursor: pointer; }
  button:hover { background: rgba(255,255,255,.24); }
  .count { min-width: 90px; text-align: center; opacity: .85; font-size: 14px; }
  .hint { position: absolute; top: 14px; width: 100%; text-align: center; font-size: 13px; opacity: .6; }
  .single .leaf { left: 0; width: 100%; }
</style>
</head>
<body>
<div class="hint">${title} · click, swipe or use the arrow keys</div>
<div class="stage"><div class="book" id="book"></div></div>
<div class="bar">
  <button id="prev" aria-label="Previous page">‹</button>
  <span class="count" id="count"></span>
  <button id="next" aria-label="Next page">›</button>
  <button id="sound" hidden>♪ Play the song</button>
</div>
<script>
(function () {
  var PAGES = ${pages};
  var MUSIC = ${music};
  var ASPECT = ${input.aspect.toFixed(4)};
  var book = document.getElementById('book');
  var leaves = [];
  var at = 0;
  var single = false;
  function build() {
    book.innerHTML = '';
    leaves = [];
    single = window.innerWidth < window.innerHeight * ASPECT * 1.6;
    document.body.classList.toggle('single', single);
    // Two pages per leaf (front and back) in book view; one per leaf on narrow screens.
    var step = single ? 1 : 2;
    var list = single ? PAGES : [null].concat(PAGES);
    for (var i = single ? 0 : 1; i < list.length; i += step) {
      var leaf = document.createElement('div');
      leaf.className = 'leaf';
      var f = document.createElement('div');
      f.className = 'face front';
      f.style.backgroundImage = 'url(' + list[i] + ')';
      leaf.appendChild(f);
      if (!single && list[i + 1]) {
        var b = document.createElement('div');
        b.className = 'face back';
        b.style.backgroundImage = 'url(' + list[i + 1] + ')';
        leaf.appendChild(b);
      }
      book.appendChild(leaf);
      leaves.push(leaf);
    }
    size();
    show();
  }
  function size() {
    var W = window.innerWidth * 0.94;
    var H = (window.innerHeight - 110) * 0.96;
    var pageW = Math.min(single ? W : W / 2, H * ASPECT);
    book.style.width = (single ? pageW : pageW * 2) + 'px';
    book.style.height = pageW / ASPECT + 'px';
  }
  function show() {
    leaves.forEach(function (l, i) {
      l.classList.toggle('turned', i < at);
      l.style.zIndex = i < at ? i : leaves.length - i;
      if (single) l.style.visibility = i < at - 1 ? 'hidden' : 'visible';
    });
    // Centre the closed book: only the right page shows at the start, only the left at the end.
    if (!single) {
      var shift = at === 0 ? '-25%' : at === leaves.length ? '25%' : '0';
      book.style.transform = 'translateX(' + shift + ')';
    }
    var total = PAGES.length;
    var shown = single ? Math.min(at + 1, total) : Math.min(at * 2 + 1, total);
    document.getElementById('count').textContent = shown + ' / ' + total;
  }
  function go(d) {
    var next = Math.max(0, Math.min(single ? leaves.length - 1 : leaves.length, at + d));
    if (next !== at) { at = next; show(); }
    startMusic();
  }
  var audio = null;
  var sound = document.getElementById('sound');
  if (MUSIC) {
    audio = new Audio(MUSIC.url);
    audio.loop = true;
    sound.hidden = false;
  }
  var started = false;
  function startMusic() {
    if (!audio || started) return;
    started = true;
    try { audio.currentTime = MUSIC.start || 0; } catch (e) {}
    audio.play().then(function () { sound.textContent = '❚❚ Pause the song'; }).catch(function () { started = false; });
  }
  sound.addEventListener('click', function (e) {
    e.stopPropagation();
    if (!audio) return;
    if (audio.paused) { started = true; audio.play(); sound.textContent = '❚❚ Pause the song'; }
    else { audio.pause(); sound.textContent = '♪ Play the song'; }
  });
  document.getElementById('prev').addEventListener('click', function (e) { e.stopPropagation(); go(-1); });
  document.getElementById('next').addEventListener('click', function (e) { e.stopPropagation(); go(1); });
  document.querySelector('.stage').addEventListener('click', function (e) {
    go(e.clientX < window.innerWidth / 2 ? -1 : 1);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight' || e.key === ' ') go(1);
    if (e.key === 'ArrowLeft') go(-1);
  });
  var x0 = null;
  document.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
    x0 = null;
  });
  window.addEventListener('resize', function () { var keep = at; build(); at = keep; show(); });
  build();
})();
</script>
</body>
</html>
`;
}
