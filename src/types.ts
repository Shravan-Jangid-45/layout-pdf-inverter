export interface PageConfig {
  id: number; // Original page index (0-based)
  included: boolean;
  rotation: number; // 0, 90, 180, 270
}

export interface MarginConfig {
  top: number;
  bottom: number;
  left: number;
  right: number;
  alternative: boolean; // Alternating margins (Left <-> Right)
  auto: boolean; // Equalize left/right margins and horizontal gap
}

export interface HeaderFooterConfig {
  textLeft: string;
  textCenter: string;
  textRight: string;
  enabled: boolean;
  startPage: number; // For (x) value
  color: string; // hex
  yOffset: number; // Distance from edge in pt
}

export interface CustomText {
  id: string;
  text: string;
  x: number; // Percentage 0-100
  y: number; // Percentage 0-100
  fontSize: number;
  isBold: boolean;
  color: string; // hex
  targetPages: string; // Comma separated string of sheet indices like "1, 2, 5-8"
}

export type NUpLayout = 1 | 2 | 3 | 4 | 6 | 8;

export interface AppConfig {
  layout: NUpLayout;
  paperSize: 'original' | 'a4' | 'letter' | 'legal';
  orientation: 'portrait' | 'landscape';
  margins: MarginConfig;
  innerPadding: number; // Gap between grid items in mm
  showBorder: boolean;
  borderWidth: number;
  borderColor: string; // Hex code
  colorMode: 'color' | 'grayscale';
  invertColors: boolean;
  header: HeaderFooterConfig;
  footer: HeaderFooterConfig;
  customTexts: CustomText[];
}

export const DEFAULT_CONFIG: AppConfig = {
  layout: 1,
  paperSize: 'original',
  orientation: 'portrait',
  margins: { top: 0, bottom: 0, left: 0, right: 0, alternative: false, auto: false },
  innerPadding: 0,
  showBorder: false,
  borderWidth: 1,
  borderColor: '#000000',
  colorMode: 'color',
  invertColors: false,
  header: { textLeft: '', textCenter: '', textRight: '', enabled: false, startPage: 1, color: '#000000', yOffset: 20 },
  footer: { textLeft: '', textCenter: '', textRight: '', enabled: false, startPage: 1, color: '#000000', yOffset: 15 },
  customTexts: [],
};
