// src/routes/api/export-video/+server.ts
import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs/promises';
import type { RequestEvent } from '@sveltejs/kit';
import { json } from '@sveltejs/kit';

const execAsync = promisify(exec);

interface ExportRequest {
  videoUrl: string;
  overlays: Array<{
    id: string;
    type: string;
    content: string;
    x: number;
    y: number;
    startTime: number;
    endTime: number;
    textColor?: string;
    backgroundColor?: string;
    width?: number;
    height?: number;
    [key: string]: any;
  }>;
  format: 'mp4' | 'webm';
}

export async function POST({ request }: RequestEvent) {
  try {
    const data: ExportRequest = await request.json();
    const { videoUrl, overlays, format } = data;

    if (!videoUrl || !overlays) {
      return json({ error: 'Missing video URL or overlays' }, { status: 400 });
    }

    // Create temp directory
    const tempDir = path.join(process.cwd(), 'temp');
    await fs.mkdir(tempDir, { recursive: true });

    const inputVideo = path.join(process.cwd(), 'static', videoUrl.replace(/^\//, ''));
    const outputVideo = path.join(tempDir, `output-${Date.now()}.${format}`);

    // Build FFmpeg filter complex for overlays
    const filterComplex = buildFFmpegFilters(overlays);

    // FFmpeg command to burn overlays into video
    const command = `ffmpeg -i "${inputVideo}" ${filterComplex} -codec:a copy "${outputVideo}"`;

    console.log('Running FFmpeg:', command);

    try {
      await execAsync(command, { timeout: 600000 }); // 10 min timeout
    } catch (error: any) {
      console.error('FFmpeg error:', error);
      return json({ 
        error: 'Video processing failed',
        details: error.message 
      }, { status: 500 });
    }

    // Read the output video file
    const videoBuffer = await fs.readFile(outputVideo);

    // Clean up temp file
    await fs.unlink(outputVideo).catch(() => {});

    // Return video file
    return new Response(videoBuffer, {
      headers: {
        'Content-Type': format === 'mp4' ? 'video/mp4' : 'video/webm',
        'Content-Disposition': `attachment; filename="interactive-video.${format}"`
      }
    });

  } catch (error) {
    console.error('Export error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return json({ error: 'Export failed', details: errorMessage }, { status: 500 });
  }
}

function buildFFmpegFilters(overlays: ExportRequest['overlays']): string {
  // This is a simplified version - full implementation would need:
  // 1. Text overlays with drawtext filter
  // 2. Image overlays with overlay filter
  // 3. Time-based enable/disable for each overlay
  
  let filters: string[] = [];
  
  overlays.forEach((overlay, index) => {
    if (overlay.type === 'text') {
      // Text overlay with timing
      const textFilter = `drawtext=text='${escapeFFmpegText(overlay.content)}':` +
        `x=${overlay.x}:y=${overlay.y}:` +
        `fontcolor=${overlay.textColor || 'white'}:` +
        `fontsize=24:` +
        `box=1:boxcolor=${overlay.backgroundColor || 'black'}@0.5:` +
        `enable='between(t,${overlay.startTime},${overlay.endTime})'`;
      filters.push(textFilter);
    }
    // Add more overlay types here (image, button, etc.)
  });

  if (filters.length === 0) {
    return '-c copy'; // No overlays, just copy
  }

  return `-vf "${filters.join(',')}"`;
}

function escapeFFmpegText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/:/g, '\\:')
    .replace(/\n/g, '\\n');
}