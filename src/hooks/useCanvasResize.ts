import { useEffect, useState } from "react";

/**
 * Sizes the canvas to its container at the device pixel ratio (on mount, on
 * window resize and once more after 100 ms) and returns the size in CSS px,
 * for placing the HTML overlays.
 */
export const useCanvasResize = (
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  containerRef: React.RefObject<HTMLDivElement | null>
) => {
  const [viewport, setViewport] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = container.getBoundingClientRect();

      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(dpr, dpr);
      }
      setViewport({ width: canvas.width / dpr, height: canvas.height / dpr });
    };

    window.addEventListener("resize", handleResize);
    handleResize(); // Initial call

    const timer = setTimeout(handleResize, 100);

    return () => {
      window.removeEventListener("resize", handleResize);
      clearTimeout(timer);
    };
  }, [canvasRef, containerRef]);

  return viewport;
};

export default useCanvasResize;
