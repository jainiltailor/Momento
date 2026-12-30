import { useEffect, useMemo, useRef, useState } from 'react';
import { fromFileList } from '../features/media/collect.ts';
import { useMedia } from '../features/media/store.ts';
import './home.css';

interface HomeScreenProps {
  onStart: () => void;
}

/** Little painted scenes for the demo, until the visitor drops in their own photos. */
function Scene({ k }: { k: number }) {
  const id = `sc${k}`;
  const skies = [
    ['#ffb36b', '#e8577b'],
    ['#7cc6e8', '#e9f6ff'],
    ['#1c2152', '#5a3d8a'],
    ['#f4a51c', '#ffe0a3'],
    ['#2e6f8e', '#a7d8d4'],
  ][k % 5]!;
  return (
    <svg viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={skies[0]} />
          <stop offset="1" stopColor={skies[1]} />
        </linearGradient>
      </defs>
      <rect width="90" height="160" fill={`url(#${id})`} />
      {k % 5 === 0 && (
        <>
          <circle cx="45" cy="88" r="22" fill="#ffe6a8" />
          <rect y="98" width="90" height="62" fill="#1f7a72" />
          <path d="M0 104 Q22 99 45 104 T90 104 V112 Q68 107 45 112 T0 112Z" fill="#2a9188" />
        </>
      )}
      {k % 5 === 1 && (
        <>
          <path d="M0 120 L28 70 L46 98 L62 62 L90 112 V160 H0Z" fill="#2c4a6e" />
          <path d="M54 76 L62 62 L70 76 Z" fill="#fff" />
          <rect y="128" width="90" height="32" fill="#3f7a4f" />
        </>
      )}
      {k % 5 === 2 && (
        <>
          {[8, 22, 36, 52, 66, 78].map((x, i) => (
            <rect key={x} x={x} y={74 - (i % 3) * 14} width="11" height={90} fill="#141838" />
          ))}
          {Array.from({ length: 18 }, (_, i) => (
            <rect
              key={i}
              x={10 + (i % 6) * 13}
              y={84 + Math.floor(i / 6) * 12}
              width="3"
              height="4"
              fill="#ffd36b"
            />
          ))}
          <circle cx="70" cy="30" r="7" fill="#fff6d8" />
        </>
      )}
      {k % 5 === 3 && (
        <>
          {Array.from({ length: 7 }, (_, i) => (
            <g key={i}>
              <circle cx={12 + i * 11} cy={60 + (i % 2) * 18} r="9" fill="#fff" opacity="0.35" />
              <path d={`M${8 + i * 11} 122 h8 l-1 6 h-6z`} fill="#8a3b1d" />
              <path d={`M${12 + i * 11} 112 q3 5 0 9 q-3 -4 0 -9`} fill="#ffcf3a" />
            </g>
          ))}
          <rect y="128" width="90" height="32" fill="#6b2b45" />
        </>
      )}
      {k % 5 === 4 && (
        <>
          <ellipse cx="45" cy="104" rx="28" ry="8" fill="#e9e1d3" />
          <path d="M24 74 h42 l-4 28 q-17 8 -34 0z" fill="#f7f3ec" />
          <ellipse cx="45" cy="75" rx="21" ry="5" fill="#9b5b32" />
          <path d="M66 80 q10 2 6 12 q-4 4 -8 2" stroke="#f7f3ec" strokeWidth="4" fill="none" />
          <path
            d="M38 62 q4 -6 0 -12 M48 62 q4 -6 0 -12"
            stroke="#fff"
            strokeWidth="1.6"
            fill="none"
            opacity="0.8"
          />
        </>
      )}
    </svg>
  );
}

function Shot({ k, photos }: { k: number; photos: string[] }) {
  const url = photos.length ? photos[k % photos.length] : null;
  return url ? <img src={url} alt="" /> : <Scene k={k} />;
}

type Demo = 'story' | 'image' | 'post' | 'album';

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

const TITLE = 'GOA 2026';

function StoryDemo({ photos, playing }: { photos: string[]; playing: boolean }) {
  const [shot, setShot] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setShot((s) => (s + 1) % 6), 1250);
    return () => window.clearInterval(t);
  }, [playing]);
  const fx = ['in-fade', 'in-flash', 'in-whip', 'in-zoom', 'in-flash', 'in-whip'][shot]!;
  return (
    <div className="demo-story" role="img" aria-label="A story video cut to the beat">
      <div key={shot} className={`demo-shot ${fx}`}>
        <Shot k={shot} photos={photos} />
      </div>
      {shot === 0 && (
        <p className="demo-title" aria-hidden="true">
          {[...TITLE].map((c, i) => (
            <span key={i} style={{ animationDelay: `${i * 90}ms` }}>
              {c === ' ' ? '\u00a0' : c}
            </span>
          ))}
        </p>
      )}
      <div className="demo-beat" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <i key={i} className={i === shot ? 'on' : ''} />
        ))}
      </div>
    </div>
  );
}

/** A story image: up to 9 photos as polaroids on one 9:16 page, re-laid out on tap. */
function ImageDemo({ photos }: { photos: string[] }) {
  const [look, setLook] = useState(0);
  const looks = [
    // polaroid pile
    [
      [18, 14, 46, -7],
      [42, 30, 46, 6],
      [16, 50, 46, 4],
      [44, 66, 44, -5],
    ],
    // grid
    [
      [6, 14, 42, 0],
      [52, 14, 42, 0],
      [6, 44, 42, 0],
      [52, 44, 42, 0],
    ],
    // hero and strip
    [
      [8, 12, 84, 0],
      [8, 58, 26, 0],
      [37, 58, 26, 0],
      [66, 58, 26, 0],
    ],
  ][look]!;
  return (
    <button
      type="button"
      className={`demo-image look-${look}`}
      aria-label="A story image. Tap for another layout"
      onClick={() => setLook((l) => (l + 1) % 3)}
    >
      {looks.map(([x, y, w, r], i) => (
        <span
          key={i}
          className="image-photo"
          style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, transform: `rotate(${r}deg)` }}
        >
          <Shot k={i + 1} photos={photos} />
        </span>
      ))}
      <strong className="image-title">weekend dump</strong>
      <span className="image-hint">Tap for another layout</span>
    </button>
  );
}

function PostDemo({ photos }: { photos: string[] }) {
  const [slide, setSlide] = useState(0);
  const x0 = useRef<number | null>(null);
  const go = (d: number) => setSlide((s) => Math.max(0, Math.min(3, s + d)));
  return (
    <div
      className="demo-post"
      onPointerDown={(e) => (x0.current = e.clientX)}
      onPointerUp={(e) => {
        if (x0.current === null) return;
        const dx = e.clientX - x0.current;
        if (Math.abs(dx) > 25) go(dx < 0 ? 1 : -1);
        x0.current = null;
      }}
    >
      <div className="post-head" aria-hidden="true">
        <i /> <span>you</span>
      </div>
      <div className="post-track" style={{ transform: `translateX(${-slide * 100}%)` }}>
        {[0, 1, 2, 3].map((k) => (
          <div key={k} className="post-slide">
            {k === 2 ? (
              <div className="post-collage">
                {[1, 3, 4, 0].map((j) => (
                  <div key={j}>
                    <Shot k={j} photos={photos} />
                  </div>
                ))}
              </div>
            ) : (
              <Shot k={k * 2 + 1} photos={photos} />
            )}
          </div>
        ))}
      </div>
      <div className="post-dots">
        {[0, 1, 2, 3].map((k) => (
          <button
            key={k}
            type="button"
            className={k === slide ? 'on' : ''}
            aria-label={`Slide ${k + 1}`}
            aria-pressed={k === slide}
            onClick={() => setSlide(k)}
          />
        ))}
      </div>
      <p className="post-caption">Swipe the carousel. Caption and hashtags come with it.</p>
    </div>
  );
}

function AlbumDemo({ photos }: { photos: string[] }) {
  const [turned, setTurned] = useState(0);
  const leaves = 3;
  return (
    <button
      type="button"
      className="demo-album"
      aria-label={`Turn the page (${turned + 1} of ${leaves + 1})`}
      onClick={() => setTurned((t) => (t + 1) % (leaves + 1))}
    >
      <div className="album-book">
        <div className="album-page left">
          <Shot k={2} photos={photos} />
          <span className="album-tape" />
        </div>
        {Array.from({ length: leaves }, (_, i) => (
          <div
            key={i}
            className={`album-leaf${i < turned ? ' turned' : ''}`}
            style={{ zIndex: i < turned ? i : leaves - i }}
          >
            <div className="album-face front">
              {i === 0 ? (
                <div className="album-cover">
                  <Shot k={0} photos={photos} />
                  <strong>Our trip</strong>
                </div>
              ) : (
                <div className="album-grid">
                  <Shot k={i + 2} photos={photos} />
                  <Shot k={i + 3} photos={photos} />
                </div>
              )}
            </div>
            <div className="album-face back">
              <div className="album-spot">
                <Shot k={i + 1} photos={photos} />
              </div>
              <em>Day {i + 1}</em>
            </div>
          </div>
        ))}
      </div>
      <span className="album-hint">Tap to turn the page</span>
    </button>
  );
}

/** The page was reloaded: if it wasn't on purpose, the phone may have done it. */
function wasReloaded(): boolean {
  const nav = performance.getEntriesByType?.('navigation')[0] as
    PerformanceNavigationTiming | undefined;
  return nav?.type === 'reload';
}

function ReloadNote() {
  const [show, setShow] = useState(wasReloaded);
  if (!show) return null;
  return (
    <p className="notice reload-note" role="status">
      <span>
        Did the page reload by itself? Phones sometimes reload a page left in the background (for
        example while you choose a song) to free memory. Momento keeps nothing, so add your photos
        again. Adding fewer at a time, or choosing the song first, helps.
      </span>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShow(false)}>
        OK
      </button>
    </p>
  );
}

export function HomeScreen({ onStart }: HomeScreenProps) {
  const [demo, setDemo] = useState<Demo>('story');
  const [dropped, setDropped] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(!reduced);
  const input = useRef<HTMLInputElement>(null);
  const photos = useMemo(() => dropped.map((f) => URL.createObjectURL(f)), [dropped]);
  useEffect(() => () => photos.forEach((u) => URL.revokeObjectURL(u)), [photos]);

  const take = (files: FileList | null) => {
    const pics = [...(files ?? [])].filter((f) => f.type.startsWith('image/'));
    if (pics.length) setDropped(pics.slice(0, 12));
  };
  const startWith = async () => {
    if (dropped.length) await useMedia.getState().addFiles(fromFileList(dropped));
    onStart();
  };

  return (
    <main className="screen home">
      <ReloadNote />
      <section
        className={`home-hero${over ? ' is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files);
        }}
      >
        <div className="hero-copy">
          <h1 className="hero-title">
            <span>Your camera roll,</span> <span>cut to the beat.</span>
          </h1>
          <p className="hero-lead">
            Drop in your photos, videos and a song. Get a story video, story images, Insta posts, an
            e-album, 4K photo stamps and a journal you can print. Free, and it all happens on your
            device.
          </p>
          <div className="hero-actions">
            <button type="button" className="hero-cta" onClick={() => void startWith()}>
              {dropped.length
                ? `Make something from these ${dropped.length} photos`
                : 'Get started'}
            </button>
            <button type="button" className="hero-try" onClick={() => input.current?.click()}>
              {dropped.length ? 'Try other photos' : 'Try it with a few photos'}
            </button>
            <input
              ref={input}
              type="file"
              accept="image/*"
              multiple
              hidden
              data-testid="home-try-input"
              onChange={(e) => take(e.target.files)}
            />
          </div>
          <p className="hero-drop">
            {dropped.length
              ? 'Your photos are in the preview now. They stay in this tab and nowhere else.'
              : 'Or drag photos onto this panel to see them in the phone.'}
          </p>
        </div>

        <div className="hero-device">
          <div className="device-tabs" role="tablist" aria-label="Preview">
            {(
              [
                ['story', 'Story'],
                ['image', 'Image'],
                ['post', 'Post'],
                ['album', 'Album'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={demo === id}
                className={demo === id ? 'on' : ''}
                onClick={() => setDemo(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className={`device device-${demo}`}>
            <div className="device-screen">
              {demo === 'story' && <StoryDemo photos={photos} playing={playing} />}
              {demo === 'image' && <ImageDemo photos={photos} />}
              {demo === 'post' && <PostDemo photos={photos} />}
              {demo === 'album' && <AlbumDemo photos={photos} />}
            </div>
          </div>
          {demo === 'story' && (
            <button type="button" className="device-play" onClick={() => setPlaying((p) => !p)}>
              {playing ? 'Pause' : 'Play'}
            </button>
          )}
        </div>
      </section>

      <section className="home-makes" aria-label="What you can make">
        <article className="make make-story">
          <h2>Story video</h2>
          <p>
            A 9:16 video cut to your song. Pick from up to 12 options with titles that land letter
            by letter, flash cuts, cut-outs and captions from what people say.
          </p>
        </article>
        <article className="make make-image">
          <h2>Story image</h2>
          <p>
            Up to 9 photos on one story, or a set of a few: polaroid piles, grids, scrapbook pages
            and cut-outs, with room left for Instagram's stickers.
          </p>
        </article>
        <article className="make make-post">
          <h2>Insta post</h2>
          <p>
            A carousel of up to 20 slides, a collage of up to 9, or one picture that flows across
            the slides. Caption ideas and hashtags included.
          </p>
        </article>
        <article className="make make-album">
          <h2>E-album</h2>
          <p>
            A book with patterns, tape and doodles, a map of where you went, and a print-ready PDF.
            Or a page-turning e-album with your song, to send on WhatsApp.
          </p>
        </article>
        <article className="make make-stamps">
          <h2>Stamps</h2>
          <p>
            Every photo as a realistic postage stamp in 4K, with the place and date it was taken.
            Mix seven designs, and collect them in a stamp book.
          </p>
        </article>
        <article className="make make-journal">
          <h2>Momento Journal</h2>
          <p>
            All your photos in one book, by place and date, with captions you can edit. Five styles,
            any page size, ready to print and keep.
          </p>
        </article>
      </section>

      <section className="home-steps" aria-label="How it works">
        <h2>How it works</h2>
        <ol>
          <li>
            <strong>Add photos and videos</strong>
            <span>Up to 500 of them, from your phone or computer.</span>
          </li>
          <li>
            <strong>Say what it's for</strong>
            <span>"Riya's 21st in Goa" sets the titles, captions and look.</span>
          </li>
          <li>
            <strong>Pick, change, download</strong>
            <span>Choose an option, change anything in your own words, and save it.</span>
          </li>
        </ol>
      </section>

      <section className="home-private">
        <h2>Private by design</h2>
        <p>
          Your photos never leave your device, and nothing is stored: refresh the page and
          everything is gone. To name exact places on stamps and in the journal, Wikipedia is sent
          the location of a photo, never the photo. You can turn that off there.
        </p>
      </section>
    </main>
  );
}
