// src/routes/api/interactive_videos/+server.ts
import type { RequestHandler } from '@sveltejs/kit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(__dirname, '../../../static/uploads');

export const GET: RequestHandler = async () => {
  try {
    if (!fs.existsSync(uploadDir)) {
      return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    const files = fs.readdirSync(uploadDir).filter(f => /\.(mp4|webm|ogg)$/i.test(f));

    const videos = files.map((file, idx) => ({
      id: idx + 1,
      title: file,
      url: `/uploads/${file}`
    }));

    return new Response(JSON.stringify(videos), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: 'Failed to read uploaded videos' }), { status: 500 });
  }
};
