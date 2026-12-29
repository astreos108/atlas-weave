import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

// A silent clip that repeats. It plays only while it is on screen.
// People who ask for less motion see the still picture until they press play.
export function Loop({ src, poster, label, width, height, className }) {
  const video = useRef(null);
  const wanted = useRef(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const clip = video.current;
    // React does not write `muted` into the HTML, and browsers block autoplay without it.
    clip.muted = true;
    wanted.current = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) clip.pause();
        else if (wanted.current) clip.play().catch(() => {});
      },
      { threshold: 0.35 },
    );
    seen.observe(clip);
    return () => seen.disconnect();
  }, []);

  const toggle = () => {
    const clip = video.current;
    wanted.current = clip.paused;
    if (clip.paused) clip.play().catch(() => {});
    else clip.pause();
  };

  return (
    <div className={cn("relative", className)}>
      <video
        ref={video}
        className="h-auto w-full"
        loop
        muted
        playsInline
        preload="none"
        poster={poster}
        width={width}
        height={height}
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      >
        <source src={src} type="video/mp4" />
      </video>
      <button
        type="button"
        onClick={toggle}
        aria-label={`${playing ? "Pause" : "Play"} the clip: ${label}`}
        className="absolute right-2 bottom-2 inline-flex size-8 cursor-pointer items-center justify-center rounded-md border bg-background/90 text-muted-foreground shadow-xs transition-colors hover:text-foreground [&_svg]:size-3.5"
      >
        {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
      </button>
    </div>
  );
}
