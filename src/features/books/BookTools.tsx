import type { ReactNode } from 'react';
import { PHONE, useMatchMedia } from '../../lib/useMatchMedia.ts';

interface BookToolsProps {
  /** What is inside, for the closed panel on phones. */
  title: string;
  /** Something in here still has to be chosen. */
  needed?: boolean;
  children: ReactNode;
}

/** The choices above a book's preview. Folded away on phones, so the book itself comes first. */
export function BookTools({ title, needed = false, children }: BookToolsProps) {
  const phone = useMatchMedia(PHONE);
  if (!phone) return <div className="card book-tools">{children}</div>;
  return (
    <details className="card book-fold" open={needed || undefined}>
      <summary>{title}</summary>
      <div className="book-tools">{children}</div>
    </details>
  );
}
