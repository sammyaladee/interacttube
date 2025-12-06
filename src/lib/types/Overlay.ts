export interface OverlayItem {
  id: string;
  type: 'text' | 'image';
  content: string; // text content or image URL
  x: number;
  y: number;
  startTime: number; // in seconds
  endTime: number;   // in seconds
  textColor?: string;
  backgroundColor?: string;
  width?: number;
  height?: number;
}
export type OverlayType = 'text' | 'image' | 'button' | 'hotspot' | 'quiz' | 'timer' | 'poll';

export interface OverlayItem {
  id: string;
  type: OverlayType;
  content: string;
  x: number;
  y: number;
  startTime: number;
  endTime: number;
  
  // Text-specific
  textColor?: string;
  backgroundColor?: string;
  
  // Image-specific
  width?: number;
  height?: number;
  
  // Button-specific
  buttonColor?: string;
  url?: string;
  hoverColor?: string;
  
  // Hotspot-specific
  shape?: 'circle' | 'rectangle';
  radius?: number;
  popupContent?: string;
  pauseOnClick?: boolean;
  
  // Quiz-specific
  question?: string;
  answers?: string[];
  correctAnswer?: number;
  correctFeedback?: string;
  incorrectFeedback?: string;
  
  // Poll-specific
  options?: string[];
}