'use client';

import { useState, useEffect } from 'react';

interface PlayerHeadshotProps {
  src?: string | null;
  name: string;
  className?: string;
  width?: number;
  height?: number;
}

const FALLBACK_IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 140'%3E%3Crect width='140' height='140' fill='%23222228'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23666' font-size='48' font-family='sans-serif'%3E%3F%3C/text%3E%3C/svg%3E";

function makeAvatarUrl(name: string): string {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'NBA')}&background=222228&color=F0F0F2&size=140`;
}

export function PlayerHeadshot({
  src,
  name,
  className,
  width = 140,
  height = 140,
}: PlayerHeadshotProps) {
  const initialSrc = src && src.trim() ? src : makeAvatarUrl(name);
  const [imgSrc, setImgSrc] = useState(initialSrc);
  const [hasErrored, setHasErrored] = useState(false);

  useEffect(() => {
    setImgSrc(src && src.trim() ? src : makeAvatarUrl(name));
    setHasErrored(false);
  }, [src, name]);

  const handleError = () => {
    if (!hasErrored) {
      setHasErrored(true);
      const avatar = makeAvatarUrl(name);
      setImgSrc(imgSrc === avatar ? FALLBACK_IMG : avatar);
    } else if (imgSrc !== FALLBACK_IMG) {
      setImgSrc(FALLBACK_IMG);
    }
  };

  return (
    <img
      src={imgSrc}
      alt={name}
      className={className}
      width={width}
      height={height}
      loading="lazy"
      onError={handleError}
    />
  );
}
