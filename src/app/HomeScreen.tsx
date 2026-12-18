const MODULES = [
  {
    id: 'story',
    title: 'Story video',
    text: 'A 30-second 9:16 video cut to the beat of your own music.',
  },
  {
    id: 'post',
    title: 'Insta post',
    text: 'A single photo, a carousel of up to 10, or a collage.',
  },
  {
    id: 'album',
    title: 'E-album',
    text: 'A classic, collage or magazine-style album, ready to print.',
  },
] as const;

interface HomeScreenProps {
  onStart: () => void;
}

export function HomeScreen({ onStart }: HomeScreenProps) {
  return (
    <main className="screen home">
      <section className="hero">
        <h1>Your photos, made into something worth keeping.</h1>
        <p className="lead">
          Pick photos and videos, answer a few quick questions, and download a story video, Insta
          posts or a printable e-album. Everything happens on your device.
        </p>
        <button type="button" className="btn btn-primary btn-lg" onClick={onStart}>
          Get started
        </button>
      </section>

      <section className="module-grid" aria-label="What you can make">
        {MODULES.map((m) => (
          <article key={m.id} className="card module-card">
            <h2>{m.title}</h2>
            <p>{m.text}</p>
          </article>
        ))}
      </section>

      <section className="privacy-note">
        <h2>Private by design</h2>
        <p>
          Your photos never leave your device. Nothing is stored: refresh the page and everything is
          gone.
        </p>
      </section>
    </main>
  );
}
