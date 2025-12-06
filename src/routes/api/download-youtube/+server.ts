// src/routes/api/download-youtube/+server.ts
import { spawn } from 'child_process';
import { json } from '@sveltejs/kit';
import { supabase } from '$lib/supabaseServerClient';

interface DownloadRequest {
  videoId: string;
  quality?: '360' | '480' | '720' | '1080';
}

export async function POST({ request }: any) {
  try {
    const { videoId, quality = '720' }: DownloadRequest = await request.json();

    if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return json({ error: 'Invalid video ID' }, { status: 400 });
    }

    const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const bucketName = 'videos';
    const s3Path = `${videoId}_${quality}p.mp4`;

    // Spawn yt-dlp to pipe output to stdout
    const ytdlp = spawn('python', [
      '-m', 'yt_dlp',
      '-f', `bestvideo[height<=${quality}]+bestaudio/best[height<=${quality}]`,
      '--merge-output-format', 'mp4',
      '--extractor-args', 'youtube:player_client=default',
      '-o', '-', // output to stdout
      youtubeUrl
    ]);

    const chunks: Buffer[] = [];

    ytdlp.stdout.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    ytdlp.stderr.on('data', (data) => console.error(data.toString()));

    const exitCode: number = await new Promise((resolve, reject) => {
      ytdlp.on('close', resolve);
      ytdlp.on('error', reject);
    });

    if (exitCode !== 0) {
      return json({ error: 'yt-dlp failed' }, { status: 500 });
    }

    const videoBuffer = Buffer.concat(chunks);

    const { error: uploadError, data } = await supabase.storage
      .from(bucketName)
      .upload(s3Path, videoBuffer, {
        cacheControl: '3600',
        upsert: true,
        contentType: 'video/mp4'
      });

    if (uploadError) {
      console.error('Upload failed:', uploadError);
      return json({ error: 'Failed to upload video', details: uploadError.message }, { status: 500 });
    }

    const { data: publicData } = supabase.storage
      .from(bucketName)
      .getPublicUrl(s3Path);

    return json({
      url: publicData.publicUrl,
      size: (videoBuffer.length / 1024 / 1024).toFixed(2),
      quality
    });

  } catch (error: any) {
    console.error('Server error:', error);
    return json({ error: 'Server error', details: error.message }, { status: 500 });
  }
}
