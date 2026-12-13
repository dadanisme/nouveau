import { useEffect, useState } from 'react';

/**
 * The content width of an element in pixels, kept current as it resizes; undefined until it has
 * been measured. Attach `ref` to the element.
 */
export function useElementWidth<T extends Element>() {
  const [element, ref] = useState<T | null>(null);
  const [width, setWidth] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!element) return;
    // Reports the initial size as soon as it is observed, then every change.
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { ref, width };
}
