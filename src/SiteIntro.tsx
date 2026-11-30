import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import "./site-intro.css";

export type IntroMode = "session" | "always" | "off";

const sessionKey = "reshwanth-schedule:intro-seen";
const reducedMotion = "(prefers-reduced-motion: reduce)";
const duration = 3800;
let playedInDocument = false;

function shouldPlay(mode: IntroMode) {
  if (mode === "off" || window.matchMedia(reducedMotion).matches) return false;
  if (mode === "always") return true;
  if (playedInDocument) return false;
  try {
    return sessionStorage.getItem(sessionKey) !== "true";
  } catch {
    return true;
  }
}

export function SiteIntro({
  logoUrl,
  title,
  eligible,
  mode = "session",
}: {
  logoUrl: string;
  title: string;
  eligible: boolean;
  mode?: IntroMode;
}) {
  const [playing, setPlaying] = useState(() => eligible && shouldPlay(mode));
  const dialog = useRef<HTMLDialogElement>(null);
  const orbitGradient = useId();
  const dismiss = useCallback(() => {
    if (dialog.current?.open) dialog.current.close();
    setPlaying(false);
  }, []);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!playing || !element) return;
    const motion = window.matchMedia(reducedMotion);
    if (!eligible || mode === "off" || motion.matches || !element.showModal) {
      dismiss();
      return;
    }

    if (!element.open) element.showModal();
    if (mode === "session") {
      playedInDocument = true;
      try {
        sessionStorage.setItem(sessionKey, "true");
      } catch {
        // The current page still remembers the intro when storage is unavailable.
      }
    }

    const timer = window.setTimeout(dismiss, duration);
    const handleMotion = () => {
      if (motion.matches) dismiss();
    };
    motion.addEventListener("change", handleMotion);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener("change", handleMotion);
    };
  }, [eligible, playing, mode, dismiss]);

  if (!playing) return null;

  return (
    <dialog
      className="site-intro"
      aria-label={title + " introduction"}
      ref={dialog}
      style={{ "--site-intro-duration": duration + "ms" } as CSSProperties}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onAnimationEnd={(event) => {
        if (
          event.target === event.currentTarget &&
          event.animationName === "site-intro-fade"
        ) {
          dismiss();
        }
      }}
    >
      <div className="site-intro__glow" aria-hidden="true" />
      <div className="site-intro__stage" aria-hidden="true">
        <svg className="site-intro__orbit" viewBox="0 0 440 320" fill="none">
          <defs>
            <linearGradient
              id={orbitGradient}
              x1="28"
              y1="260"
              x2="388"
              y2="62"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#7d57b8" stopOpacity=".08" />
              <stop offset=".42" stopColor="#9064cd" stopOpacity=".75" />
              <stop offset=".74" stopColor="#7047af" />
              <stop offset="1" stopColor="#bd9ce8" stopOpacity=".25" />
            </linearGradient>
          </defs>
          <path
            d="M 54,218 C 25,178 115,106 219,79 C 319,52 414,68 416,103 C 418,137 335,195 234,229 C 167,251 102,253 70,237"
            pathLength="1"
            stroke={`url(#${orbitGradient})`}
            strokeWidth="1.35"
            strokeLinecap="round"
          />
        </svg>
        <div className="site-intro__mark">
          <img src={logoUrl} alt="" onError={dismiss} fetchPriority="high" />
          <span
            className="site-intro__sweep"
            style={{ maskImage: 'url("' + logoUrl + '")' }}
          />
        </div>
        <p className="site-intro__title">{title}</p>
      </div>
      <button type="button" className="site-intro__skip" onClick={dismiss}>
        Skip intro
      </button>
    </dialog>
  );
}
