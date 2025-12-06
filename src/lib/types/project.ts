import type { OverlayItem } from './overlay';

export interface Project {
  id: string;           // unique project ID
  videoUrl: string;     // video URL
  overlays: OverlayItem[];
}
