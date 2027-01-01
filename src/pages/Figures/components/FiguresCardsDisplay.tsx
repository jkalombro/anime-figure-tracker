import React from 'react';
import { AnimatePresence } from 'motion/react';
import { FigureCard, FigureItem } from './FigureCard';

interface FiguresCardsDisplayProps {
  figures: FigureItem[];
  onEdit: (figure: FigureItem) => void;
  onDelete: (figure: FigureItem) => void;
  onViewGallery: (images: string[]) => void;
}

export function FiguresCardsDisplay({
  figures,
  onEdit,
  onDelete,
  onViewGallery,
}: FiguresCardsDisplayProps) {
  return (
    <div className="space-y-4">
      <AnimatePresence mode="popLayout">
        {figures.map((figure) => (
          <FigureCard
            key={figure.id}
            figure={figure}
            onEdit={onEdit}
            onDelete={onDelete}
            onViewGallery={onViewGallery}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
