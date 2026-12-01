import React from 'react';
import ARCamera from './ARCamera';
import { RUG_MATERIALS } from '../data';
import { Language } from '../types';

interface RugViewerProps {
  onBack: () => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  defaultWidth?: number;
  defaultHeight?: number;
  initialProductId?: string;
}

export default function RugViewer({ 
  onBack, 
  language, 
  setLanguage, 
  theme, 
  setTheme,
  defaultWidth,
  defaultHeight,
  initialProductId
}: RugViewerProps) {
  return (
    <ARCamera
      category="rug"
      initialMaterials={RUG_MATERIALS}
      defaultPlacementMode="floor"
      defaultPattern="single"
      defaultGlossiness={0.15} // Low gloss for cozy textile feel
      defaultMetallic={0.02} // Very low metallic as requested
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
