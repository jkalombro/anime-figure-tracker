import React, { useEffect, useState } from 'react';
import { Edit2, Trash2, Gift, Image as ImageIcon, Maximize2 } from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import { FigureItem } from './FigureCard';
import { cn, formatCurrency } from '../../../shared/utils/utils';

interface FigureDetailsModalProps {
  figure: FigureItem | null;
  onClose: () => void;
  onEdit: (figure: FigureItem) => void;
  onDelete: (figure: FigureItem) => void;
  onViewGallery: (images: string[], initialIndex: number) => void;
}

export function FigureDetailsModal({
  figure,
  onClose,
  onEdit,
  onDelete,
  onViewGallery,
}: FigureDetailsModalProps) {
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  useEffect(() => {
    setActiveImageIndex(0);
  }, [figure?.id]);

  const images = Array.isArray(figure?.imageUrls) ? figure.imageUrls.filter(Boolean) : [];
  const hasImages = images.length > 0;
  const activeImage = hasImages ? images[activeImageIndex] || images[0] : null;

  return (
    <Modal
      isOpen={Boolean(figure)}
      onClose={onClose}
      title={figure?.characterName || 'Figure Details'}
      className="md:max-w-2xl"
      footer={
        figure ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onEdit(figure)}
              className="flex-1 h-12 bg-accent-primary text-white rounded-xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-accent-soft transition-all active:scale-[0.99] shadow-lg shadow-accent-primary/20 cursor-pointer"
            >
              <Edit2 className="w-4 h-4" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDelete(figure)}
              className="flex-1 h-12 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-red-500 hover:text-white transition-all active:scale-[0.99] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        ) : undefined
      }
    >
      {figure && (
        <div className="space-y-6">
          {/* Image Preview */}
          <div className="space-y-3">
            {activeImage ? (
              <button
                type="button"
                onClick={() => onViewGallery(images, activeImageIndex)}
                className="w-full h-64 sm:h-80 rounded-2xl overflow-hidden border border-border-subtle bg-bg-card relative group cursor-pointer block"
              >
                <img
                  src={activeImage}
                  alt={figure.characterName}
                  className="w-full h-full object-contain bg-bg-deep/50"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute bottom-3 right-3 px-2.5 py-1.5 rounded-lg bg-black/60 backdrop-blur-sm text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-3.5 h-3.5" />
                  View Fullscreen
                </div>
              </button>
            ) : (
              <div className="w-full h-44 rounded-2xl border border-dashed border-border-subtle bg-bg-card/40 flex flex-col items-center justify-center gap-2 text-text-muted">
                <ImageIcon className="w-8 h-8 opacity-40" />
                <span className="text-[11px] font-bold uppercase tracking-widest opacity-60">
                  No Image Available
                </span>
              </div>
            )}

            {images.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {images.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={cn(
                      'w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer bg-bg-card',
                      idx === activeImageIndex
                        ? 'border-accent-primary shadow-md'
                        : 'border-border-subtle opacity-60 hover:opacity-100'
                    )}
                  >
                    <img
                      src={url}
                      alt={`${figure.characterName} ${idx + 1}`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Status Badges */}
          <div className="flex flex-wrap gap-2">
            {figure.isGifted ? (
              <span className="px-2.5 py-1 bg-amber-500/10 text-amber-500 text-[10px] font-black uppercase tracking-widest rounded-lg border border-amber-500/20 flex items-center gap-1.5">
                <Gift className="w-3 h-3" />
                Gift
              </span>
            ) : (
              <span className="px-2.5 py-1 bg-blue-500/10 text-blue-500 text-[10px] font-black uppercase tracking-widest rounded-lg border border-blue-500/20">
                Purchased: {figure.condition === 'PRE-ORDERED' ? 'PO' : (figure.condition || 'MSIB')}
              </span>
            )}
            {figure.isSold && (
              <span className="px-2.5 py-1 bg-green-500/10 text-green-500 text-[10px] font-black uppercase tracking-widest rounded-lg border border-green-500/20">
                Sold
              </span>
            )}
            {figure.isLost && (
              <span className="px-2.5 py-1 bg-red-500/10 text-red-500 text-[10px] font-black uppercase tracking-widest rounded-lg border border-red-500/20">
                Lost
              </span>
            )}
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 bg-bg-card rounded-xl border border-border-subtle">
              <p className="text-[10px] uppercase font-black tracking-wider text-text-muted mb-1">
                Source Series
              </p>
              <p className="text-sm font-bold text-text-main break-words">
                {figure.sourceAnime || '—'}
              </p>
            </div>

            <div className="p-4 bg-bg-card rounded-xl border border-border-subtle">
              <p className="text-[10px] uppercase font-black tracking-wider text-text-muted mb-1">
                Price
              </p>
              <p className="text-sm font-black text-text-main tabular-nums">
                {formatCurrency(figure.totalPrice || 0)}
              </p>
            </div>

            <div className="p-4 bg-bg-card rounded-xl border border-border-subtle">
              <p className="text-[10px] uppercase font-black tracking-wider text-text-muted mb-1">
                Product Line / Series
              </p>
              <p className="text-sm font-bold text-text-main break-words">
                {figure.maker || '—'}
              </p>
            </div>

            <div className="p-4 bg-bg-card rounded-xl border border-border-subtle">
              <p className="text-[10px] uppercase font-black tracking-wider text-text-muted mb-1">
                Set / Scale
              </p>
              <p className="text-sm font-bold text-text-main break-words">
                {figure.figureLine || '—'}
              </p>
            </div>
          </div>

          {/* Additional Details */}
          {figure.description && (
            <div className="p-4 bg-bg-card rounded-xl border border-border-subtle">
              <p className="text-[10px] uppercase font-black tracking-wider text-text-muted mb-1.5">
                Additional Details
              </p>
              <p className="text-sm text-text-main leading-relaxed whitespace-pre-wrap break-words">
                {figure.description}
              </p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
