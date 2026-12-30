import { EditGroups } from '../edit/EditGroups.tsx';
import { useEffect, useRef, useState } from 'react';
import { canShareFiles, downloadBlob, shareFiles, slugify } from '../../lib/download.ts';
import { isTouchDevice } from '../../lib/device.ts';
import { keepAwake } from '../../lib/wakeLock.ts';
import { STORY_SIZE, TIER_LABEL, type Tier } from '../analysis/capability.ts';
import { FONT_LABEL } from '../../lib/render/fonts.ts';
import type { FontId, LookMood } from '../../lib/render/recipe.ts';
import { useAnalysis } from '../analysis/store.ts';
import { useMedia } from '../media/store.ts';
import { MusicStep } from '../music/MusicStep.tsx';
import { useMusic } from '../music/store.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { NewPhotos } from '../create/NewPhotos.tsx';
import { useProject } from '../project/store.ts';
import { Wizard } from '../wizard/Wizard.tsx';
import { decodeAudio, mixAudio } from './audio.ts';
import { canUseWebCodecs, encodeStory, renderCover, type EncodeProgress } from './encode.ts';
import { GridPreview } from '../output/GridPreview.tsx';
import type { Platform, TitleStyle } from './plan.ts';
import { STORY_QUESTIONS } from './questions.ts';
import { StoryPreview } from './StoryPreview.tsx';
import { Timeline } from './Timeline.tsx';
import { SpeechPanel } from './SpeechPanel.tsx';
import { VideoBgPanel } from './VideoBgPanel.tsx';
import {
  currentStoryAnswers,
  itemOrder,
  generateStories,
  moreLikeStory,
  repaceStories,
  shuffleStory,
  storyQuality,
  useStory,
  type StoryVariantState,
} from './store.ts';
import { ReferenceBox } from '../reference/ReferenceBox.tsx';
import './story.css';
import { InstagramSongCard } from '../music/InstagramSongCard.tsx';
import { BottomSheet, CarouselCount, carouselKeys } from '../output/ResultsChrome.tsx';
import { PHONE, useMatchMedia } from '../../lib/useMatchMedia.ts';
import { KindBadge, KindFilter } from '../kinds/KindFilter.tsx';
import { useKinds, visibleByKind } from '../kinds/kinds.ts';

export function StoryScreen({ onBack }: { onBack: () => void }) {
  const { phase, setPhase, answer, variants, selected, select } = useStory();
  const phone = useMatchMedia(PHONE);
  const [sheet, setSheet] = useState(false);
  const othersReady = useUnsaved(
    (s) => s.pending.post !== undefined && s.pending.album !== undefined,
  );
  useStory((s) => s.answers);
  useProject((s) => s.hints);
  const musicReady = useMusic((s) => s.status === 'ready');
  const skipped = useMusic((s) => s.skipped);
  const musicUrl = useMusic((s) => s.url);
  const musicStart = useMusic((s) => s.start);
  const answers = currentStoryAnswers();
  const chosen = variants.find((v) => v.id === selected) ?? null;

  return (
    <main className="screen story">
      <h1 className="screen-title">Story video</h1>

      {phase === 'music' && (
        <>
          {othersReady && (
            <p className="notice" role="status">
              Your post and album are ready in their tabs. Choose a song, or No music, to make the
              story.
            </p>
          )}
          <MusicStep />
          <div className="action-bar story-actions">
            <button type="button" className="btn btn-ghost" onClick={onBack}>
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!musicReady && !skipped}
              onClick={() => setPhase('wizard')}
            >
              Continue
            </button>
          </div>
        </>
      )}

      {phase === 'wizard' && (
        <Wizard
          title="Story video"
          questions={STORY_QUESTIONS}
          answers={answers}
          onAnswer={answer}
          onBack={() => setPhase('music')}
          onDone={generateStories}
        />
      )}

      {phase === 'results' && (
        <>
          <NewPhotos module="story" />
          <div className="results-head">
            <p className="muted">
              Each option is cut to {musicReady ? 'the beat of your song' : 'a steady pace'}. Press
              Play to watch, pick one, then make the video.
            </p>
            <button type="button" className="btn btn-sm" onClick={() => setPhase('wizard')}>
              Change answers
            </button>
          </div>
          {variants[0]?.plan.shots.length === 0 ? (
            <p className="muted">No photos or videos to use. Add some to the library first.</p>
          ) : (
            <>
              <ReferenceBox />
              <SongParts />
              <OptionCarousel
                variants={variants}
                selected={selected}
                onSelect={select}
                musicUrl={musicUrl}
                musicStart={musicStart}
              />
            </>
          )}
          {chosen && (
            <section className="variant-detail" aria-label={`${chosen.name}, selected`}>
              <StoryPreview
                plan={chosen.plan}
                musicUrl={musicUrl}
                musicStart={musicStart}
                label={chosen.name}
                large
                clock
              />
              <div className="detail-side">
                <StoryRender variant={chosen} />
                {phone ? (
                  <BottomSheet
                    title="Make changes"
                    open={sheet}
                    onOpenChange={setSheet}
                    action={
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setSheet(false);
                          document
                            .querySelector('.download-panel')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }}
                      >
                        Make video
                      </button>
                    }
                  >
                    <StoryEdit variant={chosen} />
                  </BottomSheet>
                ) : (
                  <StoryEdit variant={chosen} />
                )}
              </div>
            </section>
          )}
          {chosen && <Timeline variant={chosen} />}
        </>
      )}
    </main>
  );
}

/** Try another part of the song: every option re-times to it, keeping its settings. */
function SongParts() {
  const analysis = useMusic((s) => s.analysis);
  const length = useMusic((s) => s.length);
  const start = useMusic((s) => s.start);
  if (!analysis) return null;
  const parts = (analysis.clips[length]?.suggestions ?? analysis.suggestions).slice(0, 4);
  if (parts.length < 2) return null;
  const mmss = (t: number) =>
    `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  return (
    <div className="song-parts" role="group" aria-label="Part of the song">
      <span className="muted">Part of the song:</span>
      {parts.map((p) => (
        <button
          key={p.start}
          type="button"
          className={`chip${Math.abs(p.start - start) < 0.3 ? ' is-on' : ''}`}
          aria-pressed={Math.abs(p.start - start) < 0.3}
          title={p.reason}
          onClick={() => repaceStories(p.start)}
        >
          {p.label} · {mmss(p.start)}
        </button>
      ))}
    </div>
  );
}

/** Mounts a live preview only when its card scrolls into view, so many options stay light. */
function LazyPreview(props: Parameters<typeof StoryPreview>[0]) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setSeen(true);
      },
      { rootMargin: '200px' },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return (
    <div ref={ref} className="lazy-preview">
      {seen ? <StoryPreview {...props} /> : <div className="story-preview placeholder" />}
    </div>
  );
}

function OptionCarousel({
  variants,
  selected,
  onSelect,
  musicUrl,
  musicStart,
}: {
  variants: StoryVariantState[];
  selected: string | null;
  onSelect: (id: string) => void;
  musicUrl: string | null;
  musicStart: number;
}) {
  const track = useRef<HTMLUListElement>(null);
  const phone = useMatchMedia(PHONE);
  const kindsOn = useKinds((k) => k.on);
  const all = variants;
  variants = visibleByKind(all, kindsOn);
  const scroll = (dir: number) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' });
  };
  return (
    <div className="story-carousel">
      <KindFilter items={all} />
      <div className="carousel-head">
        <p className="muted">
          {variants.length} options, best first. Swipe or use the arrows to see more.
        </p>
        <div className="carousel-arrows">
          <button
            type="button"
            className="btn btn-sm"
            aria-label="Earlier options"
            onClick={() => scroll(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="btn btn-sm"
            aria-label="More options"
            onClick={() => scroll(1)}
          >
            ›
          </button>
        </div>
      </div>
      <ul
        ref={track}
        className="variant-grid story-grid carousel-track"
        aria-label="Options"
        onKeyDown={carouselKeys}
      >
        {variants.map((v, k) => (
          <li key={v.id} className={`variant-card card${v.id === selected ? ' is-selected' : ''}`}>
            {k < 3 ? (
              <StoryPreview
                plan={v.plan}
                musicUrl={musicUrl}
                musicStart={musicStart}
                label={v.name}
              />
            ) : (
              <LazyPreview
                plan={v.plan}
                musicUrl={musicUrl}
                musicStart={musicStart}
                label={v.name}
              />
            )}
            <div className="story-card-text">
              <span className="variant-name">{v.name}</span>
              <KindBadge kind={v.kind} />
              <span className="variant-desc muted">
                {v.description} {v.plan.shots.length} shots.
              </span>
              <div className="card-actions">
                <button
                  type="button"
                  className="btn btn-sm variant-choose"
                  aria-pressed={v.id === selected}
                  onClick={() => onSelect(v.id)}
                >
                  {v.id === selected ? 'Selected' : 'Choose this'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => shuffleStory(v.id)}
                  aria-label={`Shuffle ${v.name}`}
                >
                  Shuffle
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => moreLikeStory(v.id)}
                  aria-label={`More like ${v.name}`}
                >
                  More like this
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {phone && variants.length > 1 && <CarouselCount list={track} count={variants.length} />}
    </div>
  );
}

function StoryRender({ variant }: { variant: StoryVariantState }) {
  const device = useAnalysis((s) => s.tier);
  const auto = storyQuality(variant.plan, device);
  // Users can choose a lower quality on slow or low-memory devices.
  const [override, setOverride] = useState<Tier | null>(null);
  const [sizeNote, setSizeNote] = useState<string | null>(null);
  const quality = override
    ? { ...auto, tier: override, ...STORY_SIZE[override], notice: null }
    : auto;
  const tiers = (['4k', '2k', '1080p', '720p'] as Tier[]).filter(
    (t) => STORY_SIZE[t].width <= STORY_SIZE[auto.tier].width,
  );
  const [progress, setProgress] = useState<EncodeProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ file: File; url: string; key: string } | null>(null);
  const cancelled = useRef(false);
  const title = useProject((s) => s.hints.title);
  const hasSong = !!useMusic((s) => s.file);
  const [withSong, setWithSong] = useState(true);
  const tapped = useMusic((s) => s.tapped);
  const songFile = useMusic((s) => s.file?.name ?? '');
  const songStart = useMusic((s) => s.start);
  const songLength = useMusic((s) => s.length);
  // Made without sound but timed to a song: show how to add it in Instagram.
  const igSong = tapped
    ? { song: tapped.song, start: tapped.igStart }
    : hasSong && !withSong
      ? { song: songFile.replace(/\.[^.]+$/, ''), start: songStart }
      : null;
  const key = JSON.stringify(variant.options) + quality.tier + (withSong ? '' : '|silent');
  const fresh = result && result.key === key ? result : null;
  const [cover, setCover] = useState<{ file: File; url: string; key: string } | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const planKey = JSON.stringify(variant.options);
  const freshCover = cover && cover.key === planKey ? cover : null;
  useEffect(
    () => () => {
      if (cover) URL.revokeObjectURL(cover.url);
    },
    [cover],
  );

  /** A 1080 × 1920 cover; Instagram shows its middle 3:4 on the profile grid. */
  const makeCover = async () => {
    setCoverBusy(true);
    try {
      const blob = await renderCover(variant.plan, 1080, 1920);
      const file = new File([blob], `${slugify(title || 'momento-story')}-cover.jpg`, {
        type: 'image/jpeg',
      });
      setCover({ file, url: URL.createObjectURL(file), key: planKey });
      return file;
    } catch (err) {
      console.error(err);
      setError('Making the cover failed. Try again, or use a frame from the video in Instagram.');
      return null;
    } finally {
      setCoverBusy(false);
    }
  };

  const saveCover = async () => {
    const file = freshCover?.file ?? (await makeCover());
    if (!file) return;
    if (isTouchDevice() && canShareFiles([file]) && (await shareFiles([file], title || 'Momento')))
      return;
    downloadBlob(file, file.name);
  };

  const make = async () => {
    setError(null);
    cancelled.current = false;
    setProgress({ stage: 'preparing', done: 0, total: 1 });
    const release = await keepAwake();
    try {
      const music = useMusic.getState();
      // Speech captions need the voices they show.
      const clipAudio = currentStoryAnswers().clipAudio === 'blend' || !!variant.options.speech;
      const webcodecs = await canUseWebCodecs(quality.width, quality.height);
      const size = webcodecs ? quality : { width: 720, height: 1280 };
      setSizeNote(
        webcodecs || quality.width <= 720
          ? null
          : `This browser couldn't make ${quality.width}×${quality.height}, so the video is 720×1280. Chrome or Edge on a computer can make 2K and 4K.`,
      );
      const musicBuffer = music.file && withSong ? await decodeAudio(music.file) : null;
      const clips = new Map<string, AudioBuffer>();
      if (clipAudio) {
        const items = useMedia.getState().items;
        for (const shot of variant.plan.shots) {
          const it = shot.items[0];
          if (it?.kind !== 'video' || clips.has(it.id)) continue;
          const media = items.find((i) => i.id === it.id);
          const buf = media ? await decodeAudio(media.blob) : null;
          if (buf) clips.set(it.id, buf);
        }
      }
      const audio = await mixAudio({
        plan: variant.plan,
        music: musicBuffer,
        musicStart: music.start,
        clips,
      });
      const blob = await encodeStory({
        plan: variant.plan,
        width: size.width,
        height: size.height,
        audio,
        onProgress: setProgress,
        isCancelled: () => cancelled.current,
      });
      if (result) URL.revokeObjectURL(result.url);
      const where = variant.options.platform;
      const suffix = where && where !== 'instagram' ? `-${where}` : '';
      const file = new File([blob], `${slugify(title || 'momento-story')}${suffix}.mp4`, {
        type: 'video/mp4',
      });
      setResult({ file, url: URL.createObjectURL(file), key });
      useStory.getState().setMade(file);
    } catch (err) {
      if ((err as DOMException).name !== 'AbortError') {
        console.error(err);
        setError(
          'Making the video failed. Try a lower quality by using fewer or smaller videos, or another browser.',
        );
      }
    } finally {
      release();
      setProgress(null);
    }
  };

  const save = async () => {
    if (!fresh) return;
    if (
      isTouchDevice() &&
      canShareFiles([fresh.file]) &&
      (await shareFiles([fresh.file], title || 'Momento'))
    ) {
      useUnsaved.getState().mark('story', false);
      return;
    }
    downloadBlob(fresh.file, fresh.file.name);
    useUnsaved.getState().mark('story', false);
  };

  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0;
  return (
    <section className="download-panel card">
      <h3>Make the video</h3>
      <p className="muted" style={{ margin: 0 }}>
        {variant.plan.duration.toFixed(0)} s, {quality.width}×{quality.height}, MP4.
      </p>
      {quality.notice && <p className="quality-notice">{quality.notice}</p>}
      {sizeNote && <p className="quality-notice">{sizeNote}</p>}
      {!progress && (
        <label className="edit-row">
          <span>Made for</span>
          <select
            value={variant.options.platform ?? 'instagram'}
            onChange={(e) =>
              useStory.getState().setOptions(variant.id, { platform: e.target.value as Platform })
            }
          >
            <option value="instagram">Instagram Reels and Stories</option>
            <option value="tiktok">TikTok</option>
            <option value="shorts">YouTube Shorts</option>
            <option value="whatsapp">WhatsApp Status</option>
          </select>
        </label>
      )}
      {!progress && PLATFORM_TIP[variant.options.platform ?? 'instagram'] && (
        <p className="muted platform-tip">
          {PLATFORM_TIP[variant.options.platform ?? 'instagram']}
        </p>
      )}
      {tiers.length > 1 && !progress && (
        <label className="edit-row">
          <span>Quality</span>
          <select value={quality.tier} onChange={(e) => setOverride(e.target.value as Tier)}>
            {tiers.map((t) => (
              <option key={t} value={t}>
                {TIER_LABEL[t]} ({STORY_SIZE[t].width}×{STORY_SIZE[t].height})
                {t === auto.tier ? ', best for this video' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {hasSong && !progress && (
        <div className="rights-note">
          <label className="pe-check">
            <input
              type="checkbox"
              checked={withSong}
              onChange={(e) => setWithSong(e.target.checked)}
            />
            Put the song in the video file
          </label>
          <p className="muted">
            Instagram, TikTok and YouTube can mute a video, or show it to fewer people, if it uses a
            song the poster has no rights to. If you're not sure, untick this: the cuts still follow
            the song, and you add the same part of it from the app's own music library when you
            post.
          </p>
        </div>
      )}
      {!fresh && !progress && (
        <div className="download-actions">
          <button type="button" className="btn btn-primary" onClick={() => void make()}>
            Make video
          </button>
        </div>
      )}
      {progress && (
        <div className="analysis-progress" aria-live="polite">
          <span>
            {progress.stage === 'waiting'
              ? 'Waiting for the other video to finish…'
              : progress.stage === 'preparing'
                ? 'Getting photos and videos ready…'
                : progress.stage === 'rendering'
                  ? `Rendering… ${pct}%`
                  : 'Finishing…'}
          </span>
          <div className="meter-track">
            <div
              className="meter-fill"
              style={{ width: `${progress.stage === 'rendering' ? pct : 100}%` }}
            />
          </div>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => (cancelled.current = true)}
          >
            Cancel
          </button>
        </div>
      )}
      {fresh && (
        <>
          <video className="story-result" src={fresh.url} controls playsInline />
          <div className="download-actions">
            <button type="button" className="btn btn-primary" onClick={() => void save()}>
              {isTouchDevice() ? 'Save to gallery' : 'Download MP4'}
            </button>
          </div>
          {igSong && (
            <InstagramSongCard song={igSong.song} start={igSong.start} length={songLength} />
          )}
        </>
      )}
      {result && !fresh && !progress && (
        <p className="muted">You changed the video; make it again to download.</p>
      )}
      <div className="story-cover">
        <div>
          <h4>Cover image</h4>
          <p className="muted">
            1080×1920 JPEG of the title frame, to pick as the reel's cover in Instagram.
          </p>
          <div className="download-actions">
            <button
              type="button"
              className="btn"
              disabled={coverBusy || !!progress}
              onClick={() => void (freshCover ? saveCover() : makeCover())}
            >
              {coverBusy ? 'Making the cover…' : freshCover ? 'Download cover' : 'Make cover'}
            </button>
          </div>
        </div>
        {freshCover && <GridPreview src={freshCover.url} aspect={9 / 16} label="Your reel" />}
      </div>
      {error && <p className="notice is-warn">{error}</p>}
    </section>
  );
}

const MOODS: Array<[LookMood, string]> = [
  ['clean', 'Clean'],
  ['vibrant', 'Vibrant'],
  ['vintage', 'Vintage'],
  ['pastel', 'Pastel'],
  ['mono', 'Black & white'],
];

function StoryEdit({ variant }: { variant: StoryVariantState }) {
  const { edit, describeChange, undo, redo, resetVariant, feedback, setOptions } = useStory();
  const [request, setRequest] = useState('');
  const o = variant.options;
  const run = (op: Parameters<typeof edit>[1][number]) => edit(variant.id, [op]);
  const submit = () => {
    if (!request.trim()) return;
    if (describeChange(variant.id, request).unknown.length === 0) setRequest('');
  };

  return (
    <section className="edit-panel card" aria-label="Edit">
      <div className="edit-head">
        <h3>Make changes</h3>
        <div className="edit-head-actions">
          <button
            type="button"
            className="btn btn-sm"
            disabled={!variant.history.length}
            onClick={() => undo(variant.id)}
          >
            Undo
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!variant.future.length}
            onClick={() => redo(variant.id)}
          >
            Redo
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => resetVariant(variant.id)}
          >
            Reset
          </button>
        </div>
      </div>
      <div className="edit-describe">
        <label htmlFor={`describe-${variant.id}`}>Describe a change</label>
        <div className="edit-describe-row">
          <input
            id={`describe-${variant.id}`}
            type="text"
            value={request}
            placeholder='e.g. "faster cuts, black and white"'
            onChange={(e) => setRequest(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!request.trim()}
            onClick={submit}
          >
            Apply
          </button>
        </div>
        {feedback && (feedback.unknown.length > 0 || feedback.notes.length > 0) && (
          <div className="edit-feedback" role="status">
            {feedback.unknown.length > 0 && (
              <p>
                I didn't understand “{feedback.unknown.join('”, “')}”. Try:{' '}
                {[
                  'faster cuts',
                  'use photo 3 first',
                  'change the title to Goa 2026',
                  'black and white',
                ].map((e) => (
                  <button
                    key={e}
                    type="button"
                    className="example-chip"
                    onClick={() => setRequest(e)}
                  >
                    {e}
                  </button>
                ))}
              </p>
            )}
            {feedback.notes.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </div>
        )}
      </div>
      <EditGroups>
        <fieldset className="edit-group" data-group="Text">
          <legend>Text</legend>
          <div className="edit-grid">
            <TitleFields
              key={`${variant.id}|${o.title}|${o.subtitle}`}
              title={o.text === 'none' ? '' : o.title}
              subtitle={o.text === 'none' ? '' : o.subtitle}
              onCommit={(title, subtitle) => {
                const ops = [];
                if (title !== o.title) ops.push({ type: 'title' as const, value: title });
                if (subtitle !== o.subtitle)
                  ops.push({ type: 'subtitle' as const, value: subtitle });
                if (ops.length) edit(variant.id, ops);
              }}
            />
            <label className="edit-field">
              <span>Font</span>
              <select
                value={o.font}
                onChange={(e) => run({ type: 'font', font: e.target.value as FontId })}
              >
                {(Object.keys(FONT_LABEL) as FontId[]).map((f) => (
                  <option key={f} value={f}>
                    {FONT_LABEL[f]}
                  </option>
                ))}
              </select>
            </label>
            <label className="edit-field">
              <span>Title style</span>
              <select
                value={variant.plan.title?.style ?? 'pop'}
                onChange={(e) =>
                  setOptions(variant.id, { titleStyle: e.target.value as TitleStyle })
                }
              >
                {TITLE_STYLES.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="edit-field">
              <span>Text</span>
              <div className="segmented">
                <button
                  type="button"
                  className={o.text === 'none' ? 'is-on' : ''}
                  onClick={() => run({ type: 'removeText' })}
                >
                  Off
                </button>
              </div>
            </div>
          </div>
        </fieldset>
        <fieldset className="edit-group" data-group="Look">
          <legend>Look</legend>
          <div className="edit-grid">
            <label className="edit-field">
              <span>Look</span>
              <select
                value={o.mood}
                onChange={(e) => run({ type: 'mood', mood: e.target.value as LookMood })}
              >
                {MOODS.map(([m, label]) => (
                  <option key={m} value={m}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="edit-field">
              <span>Sound effects</span>
              <select
                value={String(o.sfx ?? 0)}
                onChange={(e) =>
                  setOptions(variant.id, { sfx: Number(e.target.value) || undefined })
                }
              >
                <option value="0">Off</option>
                <option value="0.35">Soft</option>
                <option value="0.7">Normal</option>
                <option value="1">Loud</option>
              </select>
            </label>
          </div>
        </fieldset>
        <fieldset className="edit-group" data-group="Pace">
          <legend>Pace</legend>
          <div className="edit-grid">
            <div className="edit-field">
              <span>Pace</span>
              <div className="segmented">
                <button type="button" onClick={() => run({ type: 'pace', factor: 0.75 })}>
                  Slower
                </button>
                <button type="button" onClick={() => run({ type: 'pace', factor: 1.35 })}>
                  Faster
                </button>
              </div>
            </div>
            <div className="edit-field">
              <span>Length</span>
              <div className="segmented">
                <button
                  type="button"
                  className={o.length <= 12 ? 'is-on' : ''}
                  title="7 to 15 seconds keeps the most viewers watching to the end"
                  onClick={() =>
                    setOptions(variant.id, { length: Math.min(10, variant.original.length) })
                  }
                >
                  Short (10 s)
                </button>
                <button
                  type="button"
                  className={o.length === variant.original.length ? 'is-on' : ''}
                  onClick={() => setOptions(variant.id, { length: variant.original.length })}
                >
                  Full ({Math.round(variant.original.length)} s)
                </button>
              </div>
            </div>
            <div className="edit-field">
              <span>Opening</span>
              <div className="segmented">
                <button
                  type="button"
                  className={o.hook !== false ? 'is-on' : ''}
                  aria-pressed={o.hook !== false}
                  title="Open on your strongest photo or clip, to stop the scroll"
                  onClick={() => setOptions(variant.id, { hook: o.hook === false })}
                >
                  Best moment first
                </button>
              </div>
            </div>
          </div>
        </fieldset>
        <fieldset className="edit-group" data-group="Ending">
          <legend>Ending</legend>
          <div className="edit-grid">
            <div className="edit-field">
              <span>Ending</span>
              <div className="segmented">
                <button
                  type="button"
                  className={o.loop ? 'is-on' : ''}
                  aria-pressed={!!o.loop}
                  title="The last moment matches the first, so it plays round without a jump"
                  onClick={() => setOptions(variant.id, { loop: !o.loop })}
                >
                  Loop to start
                </button>
                <button
                  type="button"
                  className={o.endCard ? 'is-on' : ''}
                  aria-pressed={!!o.endCard}
                  onClick={() =>
                    setOptions(variant.id, {
                      endCard: o.endCard ? undefined : o.title.trim() || 'thanks for watching',
                    })
                  }
                >
                  Closing card
                </button>
              </div>
            </div>
          </div>
        </fieldset>
      </EditGroups>
      <LiveToggle variant={variant} />
      <VideoTrims variant={variant} onTrim={(trims) => setOptions(variant.id, { trims })} />
      <SpeechPanel variant={variant} />
      <VideoBgPanel variant={variant} />
      <p className="muted edit-privacy">Changes are kept only while this page is open.</p>
    </section>
  );
}

/** What changes for each app. Text placement follows its safe zone everywhere. */
const PLATFORM_TIP: Record<Platform, string> = {
  instagram: '',
  tiktok: "Text keeps clear of TikTok's caption and its buttons down the right.",
  shorts: 'Text keeps clear of the Shorts buttons on the right and the channel name below.',
  whatsapp:
    'WhatsApp Status takes videos up to 90 seconds and shows them at 720p, so 720p is plenty and quicker to make.',
};

const TITLE_STYLES: Array<[TitleStyle, string]> = [
  ['pop', 'Words pop in'],
  ['typewriter', 'Typewriter'],
  ['slide', 'Slide up'],
  ['boxed', 'Sticker boxes'],
  ['clean', 'Clean and small'],
  ['neon', 'Neon sign'],
  ['wave', 'Letters wave in'],
];

/** Live and Motion Photos: play their short clip, or use the still. */
function LiveToggle({ variant }: { variant: StoryVariantState }) {
  const count = useMedia((s) => s.items.filter((i) => i.live).length);
  const setOptions = useStory((s) => s.setOptions);
  if (count === 0) return null;
  return (
    <label className="pe-check live-toggle">
      <input
        type="checkbox"
        checked={variant.options.live !== false}
        onChange={(e) => setOptions(variant.id, { live: e.target.checked })}
      />
      Play {count === 1 ? 'the Live Photo' : `the ${count} Live and Motion Photos`} as short clips
    </label>
  );
}

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Choose where each video in the story starts. */
function VideoTrims({
  variant,
  onTrim,
}: {
  variant: StoryVariantState;
  onTrim: (trims: Record<string, number>) => void;
}) {
  const items = useMedia((s) => s.items);
  const used = itemOrder(variant.plan)
    .map((id) => items.find((i) => i.id === id))
    .filter(
      (i): i is NonNullable<typeof i> => !!i && i.kind === 'video' && (i.duration ?? 0) > 1.5,
    );
  const [draft, setDraft] = useState<Record<string, number>>({});
  if (used.length === 0) return null;
  const startOf = (id: string) =>
    draft[id] ??
    variant.options.trims?.[id] ??
    variant.plan.shots.flatMap((s) => s.items).find((x) => x.id === id)?.srcIn ??
    0;
  return (
    <div className="video-trims">
      <h4>Video start points</h4>
      <p className="muted">Drag to choose where each clip starts. Release to apply.</p>
      {used.map((v, k) => {
        const max = Math.max(0, (v.duration ?? 0) - 1);
        const at = Math.min(max, startOf(v.id));
        return (
          <label key={v.id} className="trim-row">
            <span>
              Video {k + 1} · starts at {mmss(at)} of {mmss(v.duration ?? 0)}
            </span>
            <input
              type="range"
              min={0}
              max={max}
              step={0.1}
              value={at}
              onChange={(e) => setDraft((d) => ({ ...d, [v.id]: Number(e.target.value) }))}
              onPointerUp={() => {
                if (draft[v.id] === undefined) return;
                onTrim({ ...variant.options.trims, [v.id]: draft[v.id]! });
                setDraft({});
              }}
              onKeyUp={() => {
                if (draft[v.id] === undefined) return;
                onTrim({ ...variant.options.trims, [v.id]: draft[v.id]! });
                setDraft({});
              }}
            />
          </label>
        );
      })}
    </div>
  );
}

function TitleFields({
  title: t0,
  subtitle: s0,
  onCommit,
}: {
  title: string;
  subtitle: string;
  onCommit: (t: string, s: string) => void;
}) {
  const [title, setTitle] = useState(t0);
  const [subtitle, setSubtitle] = useState(s0);
  const commit = () => onCommit(title, subtitle);
  return (
    <>
      <label className="edit-field">
        <span>Title</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
      </label>
      <label className="edit-field">
        <span>Subtitle</span>
        <input
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
      </label>
    </>
  );
}
