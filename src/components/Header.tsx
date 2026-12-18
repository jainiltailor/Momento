interface HeaderProps {
  onHome?: () => void;
  right?: React.ReactNode;
}

export function Header({ onHome, right }: HeaderProps) {
  return (
    <header className="app-header">
      <button type="button" className="brand" onClick={onHome} aria-label="Momento home">
        <span className="brand-mark" aria-hidden="true" />
        <span className="brand-name">Momento</span>
      </button>
      <div className="header-right">{right}</div>
    </header>
  );
}
