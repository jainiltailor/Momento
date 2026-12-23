import './grid.css';

interface GridPreviewProps {
  /** The new post or the story's cover. */
  src: string | null;
  /** Width / height of the image, so the 3:4 crop is shown as Instagram shows it. */
  aspect: number;
  label?: string;
}

/**
 * How a post or reel looks on a profile grid, which shows every tile at 3:4.
 * The other tiles are blank placeholders: nothing of the user's profile is
 * loaded.
 */
export function GridPreview({ src, aspect, label = 'Your new post' }: GridPreviewProps) {
  const cropped = Math.abs(aspect - 3 / 4) > 0.01;
  return (
    <figure className="grid-preview">
      <div className="grid-tiles" role="img" aria-label={`${label} on a profile grid`}>
        <div className="grid-tile is-new">{src && <img src={src} alt="" />}</div>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="grid-tile" aria-hidden="true" />
        ))}
      </div>
      <figcaption className="muted">
        {cropped
          ? 'On your profile grid, Instagram shows the middle 3:4 of it.'
          : 'This fills a profile grid tile exactly.'}
      </figcaption>
    </figure>
  );
}
