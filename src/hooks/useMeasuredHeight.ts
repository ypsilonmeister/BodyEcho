import { useCallback, useRef, useState } from "react";

/**
 * Tracks an element's rendered height with a ResizeObserver. Returns the
 * height as state (for JSX), a ref mirror (for the render loop) and the
 * callback ref to attach to the element.
 */
export const useMeasuredHeight = () => {
  const [height, setHeight] = useState(0);
  const heightRef = useRef(0);
  const measureRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const measure = () => {
      const h = el.getBoundingClientRect().height;
      heightRef.current = h;
      setHeight(h);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);

  return { height, heightRef, measureRef };
};

export default useMeasuredHeight;
