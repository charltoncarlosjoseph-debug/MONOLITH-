import { useEffect, useState } from 'react';
import { Disc3 } from 'lucide-react';

interface ArtworkImageProps {
  src?: string;
  alt: string;
  className?: string;
  monochromeFilter?: boolean;
}

export function ArtworkImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  monochromeFilter = false,
}: ArtworkImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-neutral-800 via-neutral-900 to-black text-neutral-400 ${className}`}
        aria-label={alt}
      >
        <Disc3 className="w-1/3 h-1/3 opacity-60" strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-neutral-800 via-neutral-900 to-black text-neutral-400"
        >
          <Disc3 className="w-1/3 h-1/3 opacity-45" strokeWidth={1.5} />
        </div>
      )}
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`relative ${className} ${monochromeFilter ? 'grayscale contrast-115' : ''} ${
          loaded ? 'opacity-100' : 'opacity-0'
        } transition-opacity duration-200`}
      />
    </div>
  );
}
