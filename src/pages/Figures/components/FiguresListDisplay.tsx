import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { Image as ImageIcon } from 'lucide-react';
import { FigureItem } from './FigureCard';
import { abbreviateMaker as defaultAbbreviateMaker, formatCurrency } from '../../../shared/utils/utils';

interface FiguresListDisplayProps {
  figures: FigureItem[];
  onSelectFigure: (figure: FigureItem) => void;
  abbreviateMaker?: (maker: string) => string;
}

interface SeriesGroup {
  key: string;
  name: string;
  items: FigureItem[];
}

export function FiguresListDisplay({
  figures,
  onSelectFigure,
  abbreviateMaker = defaultAbbreviateMaker,
}: FiguresListDisplayProps) {
  const groups = useMemo<SeriesGroup[]>(() => {
    const map = new Map<string, SeriesGroup>();

    figures.forEach((figure) => {
      const rawSeries = (figure.sourceAnime || '').trim() || 'Other / Uncategorized';
      const normalizedKey = rawSeries.toLowerCase();

      if (!map.has(normalizedKey)) {
        map.set(normalizedKey, {
          key: normalizedKey,
          name: rawSeries,
          items: [],
        });
      }

      map.get(normalizedKey)!.items.push(figure);
    });

    const sortedGroups = Array.from(map.values()).sort((a, b) => {
      if (b.items.length !== a.items.length) {
        return b.items.length - a.items.length;
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });

    // Preserve the exact in-group order from useFigureFilter (already sorted by sortField & sortOrder)
    return sortedGroups;
  }, [figures]);

  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const itemCountLabel = `${group.items.length} ${group.items.length === 1 ? 'item' : 'items'}`;

        return (
          <motion.section
            key={group.key}
            layout
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-bg-surface border border-border-subtle rounded-2xl overflow-hidden"
          >
            {/* Series Group Header */}
            <div className="flex items-baseline justify-between gap-4 px-4 sm:px-5 py-2.5 bg-bg-card border-b border-border-subtle">
              <h3 className="text-sm sm:text-[15px] font-black uppercase text-text-main tracking-wide truncate">
                {group.name}
              </h3>
              <span className="text-[10px] sm:text-[11px] font-black text-accent-soft uppercase tracking-widest shrink-0 tabular-nums">
                {itemCountLabel}
              </span>
            </div>

            {/* Figure Rows */}
            <div className="divide-y divide-border-subtle/40">
              {group.items.map((figure) => {
                const hasImages = Boolean(figure.imageUrls?.some(Boolean));

                return (
                  <button
                    key={figure.id}
                    type="button"
                    onClick={() => onSelectFigure(figure)}
                    className="w-full text-left px-3.5 sm:px-5 py-1.5 sm:py-2 flex flex-row items-center justify-between gap-2 sm:gap-4 hover:bg-bg-card/60 active:bg-bg-card transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent-primary"
                  >
                    <div className="min-w-0 flex-1 flex items-center gap-2">
                      <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {hasImages && (
                          <ImageIcon
                            className="w-3.5 h-3.5 text-text-muted/70"
                            aria-label="Has photo"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex items-center flex-wrap gap-x-1.5 gap-y-0 leading-snug">
                        <span className="font-semibold text-text-main/90 text-xs sm:text-[13px] tracking-tight">
                          {figure.characterName}
                        </span>
                        <span className="text-text-muted/35 text-[10px] font-normal shrink-0">•</span>
                        <span
                          className="text-text-muted uppercase text-[9px] sm:text-[10px] font-bold tracking-wider shrink-0"
                          title={figure.maker}
                        >
                          {abbreviateMaker(figure.maker)}
                        </span>
                        {figure.figureLine && (
                          <>
                            <span className="text-text-muted/35 text-[10px] font-normal shrink-0">•</span>
                            <span className="text-accent-soft/85 font-medium text-[10px] sm:text-xs shrink-0">
                              {figure.figureLine}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1 text-[10px] sm:text-[11px] uppercase tracking-wider shrink-0 whitespace-nowrap tabular-nums">
                      <span className="text-text-muted/60 font-semibold">Price:</span>
                      <span className="text-text-main/90 font-bold">
                        {formatCurrency(figure.totalPrice || 0)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.section>
        );
      })}
    </div>
  );
}
