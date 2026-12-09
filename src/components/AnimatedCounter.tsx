import { useEffect, useRef, useState } from 'react';
import { useInView, useMotionValue, useSpring } from 'framer-motion';

interface AnimatedCounterProps {
  value: number;
  duration?: number;
  formatter?: (n: number) => string;
  className?: string;
}

/**
 * Animated number counter — counts up from 0 to `value` once it enters the viewport.
 * Uses framer-motion spring for natural easing.
 */
const AnimatedCounter = ({ value, formatter, className }: AnimatedCounterProps) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-20% 0px' });
  const motionValue = useMotionValue(0);
  const spring = useSpring(motionValue, { damping: 26, stiffness: 110, mass: 0.6 });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (inView) motionValue.set(value);
  }, [inView, value, motionValue]);

  useEffect(() => {
    const unsub = spring.on('change', (v) => setDisplay(v));
    return () => unsub();
  }, [spring]);

  const rendered = formatter ? formatter(display) : Math.round(display).toLocaleString('es-MX');

  return (
    <span ref={ref} className={className}>
      {rendered}
    </span>
  );
};

export default AnimatedCounter;
