import React from 'react';
import ARCamera from './ARCamera';
import { TABLO_RUG_MATERIALS } from '../data';
import { Language } from '../types';

interface TableRugViewerProps {
  onBack: () => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  defaultWidth?: number;
  defaultHeight?: number;
  initialProductId?: string;
}

export default function TableRugViewer({ 
  onBack, 
  language, 
  setLanguage, 
  theme, 
  setTheme,
  defaultWidth,
  defaultHeight,
  initialProductId
}: TableRugViewerProps) {
  return (
    <ARCamera
      category="table-rug"
      initialMaterials={TABLO_RUG_MATERIALS}
      defaultPlacementMode="wall" // Vertical by default for paintings
      defaultPattern="single"
      defaultGlossiness={0.25} // Subtly reflecting for varnish or silk
      defaultMetallic={0.03} // Very low metallic as requested
      isRepeating={false} // Non-repeating as requested
      onBackToMenu={onBack}
      language={language}
      setLanguage={setLanguage}
      theme={theme}
      setTheme={setTheme}
      defaultWidth={defaultWidth}
      defaultHeight={defaultHeight}
      initialProductId={initialProductId}
    />
  );
}
