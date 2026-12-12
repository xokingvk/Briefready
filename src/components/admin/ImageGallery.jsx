import { useState } from 'react';
import { Image as ImageIcon, Maximize2 } from 'lucide-react';
import DesignPreviewModal, { DesignThumbnail } from './DesignPreviewModal';

export default function ImageGallery({
  images = [],
  generatedTemplates = [],
}) {
  const [activeItem, setActiveItem] = useState(null);

  // Combine images from submission-logs/<ref>/images/ with any generated HTML templates.
  const genById = new Map();
  generatedTemplates.forEach((tpl) => {
    if (tpl?.id !== undefined && tpl?.id !== null) {
      genById.set(String(tpl.id), tpl);
    }
  });

  const seenGenIds = new Set();
  const galleryItems = images.map((img) => {
    const matchedGen = img.template_id ? genById.get(String(img.template_id)) : null;
    if (matchedGen) {
      seenGenIds.add(String(matchedGen.id));
    }

    return {
      key: `img-${img.filename}`,
      id: img.template_id || img.filename,
      title: img.template_name || img.title || img.filename,
      style: img.style || matchedGen?.style || '',
      description: img.template_description || matchedGen?.description || '',
      filename: img.template_filename || img.filename,
      imageUrl: img.image_url || img.url || '',
      previewUrl: img.preview_url || matchedGen?.preview_url || '',
      isSelected: Boolean(img.is_selected || matchedGen?.is_selected),
    };
  });

  // Also include any generated HTML templates that didn't have a corresponding file in images/.
  generatedTemplates.forEach((tpl, idx) => {
    const idStr = String(tpl.id ?? idx + 1);
    if (!seenGenIds.has(idStr) && tpl.preview_url) {
      galleryItems.push({
        key: `gen-${idStr}`,
        id: idStr,
        title: tpl.template_name || tpl.name || `Template ${idStr}`,
        style: tpl.style || '',
        description: tpl.template_description || tpl.description || '',
        filename: tpl.template_filename || `template-${idStr}.html`,
        imageUrl: tpl.image_url || '',
        previewUrl: tpl.preview_url,
        isSelected: Boolean(tpl.is_selected),
      });
    }
  });

  if (galleryItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#D9DCE2] bg-[#FAFAF8] px-4 py-8 text-center">
        <ImageIcon className="h-7 w-7 text-[#8B929C]" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-[#1C1E21]">
          No design images stored in this submission
        </p>
        <p className="mt-1 text-xs text-[#6E747E]">
          Images saved in the submission&apos;s <code className="font-mono">images/</code> folder
          will appear here.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {galleryItems.map((item) => (
          <article
            key={item.key}
            className={`flex flex-col overflow-hidden rounded-lg border bg-white transition-colors ${
              item.isSelected
                ? 'border-[#3B5BDB]/50 ring-1 ring-[#3B5BDB]/15'
                : 'border-[#E6E8EC] hover:border-[#C5CAD3]'
            }`}
          >
            <DesignThumbnail
              title={item.title}
              imageUrl={item.imageUrl}
              previewUrl={item.previewUrl}
              showSelectedBadge={item.isSelected}
              onPreview={() => setActiveItem(item)}
            />

            <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
              <div>
                <h4 className="truncate text-sm font-semibold text-[#1C1E21]">
                  {item.title}
                </h4>
                {item.style && (
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#555B64]">
                    {item.style}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[#F0F1F4] pt-2.5">
                <span className="truncate rounded border border-[#E6E8EC] bg-[#FAFAF8] px-2 py-0.5 font-mono text-[11px] text-[#6E747E]">
                  {item.filename}
                </span>

                <button
                  type="button"
                  onClick={() => setActiveItem(item)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#D9DCE2] bg-white px-2.5 py-1 text-xs font-medium text-[#1C1E21] transition-colors hover:border-[#3B5BDB] hover:text-[#3B5BDB]"
                >
                  <Maximize2 className="h-3 w-3" aria-hidden="true" />
                  Preview
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <DesignPreviewModal item={activeItem} onClose={() => setActiveItem(null)} />
    </>
  );
}
