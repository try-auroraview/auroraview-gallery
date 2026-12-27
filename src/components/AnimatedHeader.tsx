import { useRef, useEffect, type ReactNode } from 'react';
import gsap from 'gsap';

interface AnimatedHeaderProps {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}

export function AnimatedHeader({ title, subtitle, children }: AnimatedHeaderProps) {
  return (
    <header className="av-hero">
      <div className="av-hero-light" aria-hidden="true">
        <svg viewBox="0 0 600 190" preserveAspectRatio="xMaxYMid slice" fill="none">
          <defs>
            <linearGradient id="av-ice" x1="158" y1="114" x2="554" y2="40" gradientUnits="userSpaceOnUse">
              <stop stopColor="#8BE6EE" stopOpacity="0" />
              <stop offset=".37" stopColor="#69C2ED" stopOpacity=".56" />
              <stop offset=".73" stopColor="#7289E8" stopOpacity=".74" />
              <stop offset="1" stopColor="#859CEE" stopOpacity=".18" />
            </linearGradient>
            <linearGradient id="av-rim" x1="392" y1="-34" x2="432" y2="205" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F4FEFF" stopOpacity=".15" />
              <stop offset=".45" stopColor="#EDFAFF" stopOpacity=".96" />
              <stop offset="1" stopColor="#D7F9FF" stopOpacity=".05" />
            </linearGradient>
            <linearGradient id="av-refraction" x1="437" y1="83" x2="547" y2="196" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" stopOpacity=".75" />
              <stop offset=".38" stopColor="#ABD8FE" stopOpacity=".22" />
              <stop offset="1" stopColor="#678BD9" stopOpacity=".45" />
            </linearGradient>
          </defs>
          <path d="M70 193C248 203 213 23 342 26C422 28 409 174 614 86V217H70Z" fill="url(#av-ice)" />
          <path d="M60 209C230 219 241 60 332 41C455 15 442 211 623 112" stroke="url(#av-rim)" strokeWidth="1.6" />
          <path d="M195 206C360 151 290-36 502-55C373 22 445 184 648 173V206Z" fill="url(#av-refraction)" />
          <path d="M196 206C360 151 290-36 502-55" stroke="url(#av-rim)" strokeWidth="2" />
          <path d="M342 209C400 167 472-42 655 36L664 212Z" fill="url(#av-ice)" />
          <path d="M301 213C422 189 419 31 643 27C589 95 631 197 731 194V221Z" fill="url(#av-refraction)" />
          <path d="M300 213C422 189 419 31 643 27" stroke="url(#av-rim)" strokeWidth="2.4" />
          <path d="M258 194C358 171 459 94 617 150V206H257Z" fill="url(#av-rim)" fillOpacity=".46" />
        </svg>
      </div>
      <div className="av-hero-copy">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="av-hero-tools">{children}</div>
    </header>
  );
}

interface AnimatedTitleProps {
  text: string;
  className?: string;
  delay?: number;
}

export function AnimatedTitle({ text, className, delay = 0 }: AnimatedTitleProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const titleEl = titleRef.current;
    if (!titleEl) return;

    // Split text into words
    const words = text.split(' ');
    titleEl.innerHTML = words
      .map((word) => `<span class="inline-block mr-2">${word}</span>`)
      .join('');

    const wordElements = titleEl.querySelectorAll('span');

    gsap.fromTo(
      wordElements,
      {
        opacity: 0,
        y: 30,
        scale: 0.8,
      },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.5,
        stagger: 0.1,
        delay,
        ease: 'power3.out',
      }
    );
  }, [text, delay]);

  return (
    <h2 ref={titleRef} className={className}>
      {text}
    </h2>
  );
}

/**
 * GlowingText - Text with animated glow effect
 */
interface GlowingTextProps {
  children: ReactNode;
  className?: string;
  glowColor?: string;
}

export function GlowingText({
  children,
  className,
  glowColor = 'rgba(167, 139, 250, 0.5)',
}: GlowingTextProps) {
  const textRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const text = textRef.current;
    if (!text) return;

    gsap.to(text, {
      textShadow: `0 0 20px ${glowColor}, 0 0 40px ${glowColor}`,
      duration: 1.5,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    });
  }, [glowColor]);

  return (
    <span ref={textRef} className={className}>
      {children}
    </span>
  );
}
