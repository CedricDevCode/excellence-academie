import { useState } from 'react';

type Props = {
  src: string;
  alt: string;
  className?: string;
  fallback?: string;
};

export default function OptimizedImage({ src, alt, className = '', fallback = '/images/logo%20exacademy.jpeg' }: Props) {
  const [current, setCurrent] = useState(src);
  const [loaded, setLoaded] = useState(false);

  return (
    <img
      src={current}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={`${className} ${loaded ? 'opacity-100' : 'opacity-0'} transition-opacity duration-200`}
      onLoad={() => setLoaded(true)}
      onError={() => {
        if (current !== fallback) setCurrent(fallback);
        else setLoaded(true);
      }}
    />
  );
}
