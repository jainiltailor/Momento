let supported: boolean | null = null;

/** Whether canvas 2D supports CSS filters (Chrome, Edge, Firefox; not Safari). */
export function canvasFilterSupported(): boolean {
  if (supported !== null) return supported;
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx || !('filter' in ctx)) return (supported = false);
    ctx.filter = 'blur(1px)';
    supported = ctx.filter === 'blur(1px)';
  } catch {
    supported = false;
  }
  return supported;
}
