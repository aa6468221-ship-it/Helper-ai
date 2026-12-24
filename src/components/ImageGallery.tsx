import { useState } from 'react';
import { ExternalLink, ImageOff, Maximize2, X } from 'lucide-react';
import type { EducationalImage } from '../types';
import { sanitizeExternalUrl } from '../utils/examMath';

interface ImageTileProps {
  image: EducationalImage;
  onInspect: (img: EducationalImage) => void;
}

function ImageTile({ image, onInspect }: ImageTileProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeExternalUrl(image.thumbUrl || image.imageUrl);
  const safeSourceLink = sanitizeExternalUrl(image.sourceUrl);

  return (
    <figure className="group flex flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#161922] transition-colors">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
        {!failed && safeSrc ? (
          <>
            <img
              src={safeSrc}
              alt={image.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setFailed(true)}
              className="h-full w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.02]"
            />
            <button
              type="button"
              onClick={() => onInspect(image)}
              className="absolute top-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-md bg-white/90 text-slate-800 shadow-sm opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-white cursor-pointer"
              aria-label={`View larger image: ${image.title}`}
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-slate-500 dark:text-slate-400">
            <ImageOff className="w-6 h-6" />
            <span className="text-xs font-medium line-clamp-2">{image.title}</span>
          </div>
        )}
      </div>
      <figcaption className="flex flex-col gap-1 p-3 text-xs">
        <p className="font-medium text-slate-900 dark:text-slate-100 line-clamp-1">{image.title}</p>
        <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
          <span className="truncate">
            {image.attribution}
            {image.license ? ` · ${image.license}` : ''}
          </span>
          {safeSourceLink && (
            <a
              href={safeSourceLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              aria-label={`Open source for ${image.title}`}
            >
              <span>Source</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </figcaption>
    </figure>
  );
}

interface ImageGalleryProps {
  images: EducationalImage[];
}

export function ImageGallery({ images }: ImageGalleryProps) {
  const [selected, setSelected] = useState<EducationalImage | null>(null);

  if (images.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-3">
        {images.map((img) => (
          <ImageTile key={img.id} image={img} onInspect={setSelected} />
        ))}
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={selected.title}
          onClick={() => setSelected(null)}
        >
          <div
            className="relative w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141720] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {selected.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {selected.attribution}
                  {selected.license ? ` · ${selected.license}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {sanitizeExternalUrl(selected.sourceUrl) && (
                  <a
                    href={sanitizeExternalUrl(selected.sourceUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <span>Wikimedia Source</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  aria-label="Close image preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4">
              <img
                src={sanitizeExternalUrl(selected.imageUrl) || ''}
                alt={selected.title}
                referrerPolicy="no-referrer"
                className="max-h-[68vh] w-auto object-contain rounded"
              />
            </div>
            {selected.description && (
              <div className="border-t border-slate-200 dark:border-slate-800 px-4 py-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {selected.description}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
