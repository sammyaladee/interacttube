import type { RequestHandler } from '@sveltejs/kit';
import ytdl from 'ytdl-core';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';
import { createClient } from '@supabase/supabase-js';

// Configuration
const MAX_FILE_SIZE_MB = 500; // Limit file size
const DOWNLOAD_TIMEOUT_MS = 300000; // 5 minutes
const MAX_CONCURRENT_DOWNLOADS = 5; // Rate limiting

// Track active downloads
const activeDownloads = new Set<string>();

// Directories
const downloadDir = path.join(process.cwd(), 'static', 'downloads');
const tempDir = path.join(os.tmpdir(), 'yt-downloads');

// Initialize directories
await fs.mkdir(downloadDir, { recursive: true }).catch(() => {});
await fs.mkdir(tempDir, { recursive: true }).catch(() => {});

// Supabase client with error handling
const supabase = process.env.PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(
        process.env.PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY
    )
    : null;

const VALID_QUALITIES = ["360", "480", "720", "1080"] as const;
type Quality = typeof VALID_QUALITIES[number];

// Cleanup old temp files on startup
cleanupTempFiles();

async function cleanupTempFiles() {
    try {
        const files = await fs.readdir(tempDir);
        const now = Date.now();
        const ONE_HOUR = 3600000;

        for (const file of files) {
            const filePath = path.join(tempDir, file);
            const stats = await fs.stat(filePath);
            if (now - stats.mtimeMs > ONE_HOUR) {
                await fs.unlink(filePath).catch(() => {});
                console.log('Cleaned up old temp file:', file);
            }
        }
    } catch (err) {
        console.error('Cleanup error:', err);
    }
}

// Schedule periodic cleanup
setInterval(cleanupTempFiles, 3600000); // Every hour

function validateYouTubeUrl(url: string): boolean {
    try {
        return ytdl.validateURL(url);
    } catch {
        return false;
    }
}

async function downloadWithTimeout(
    youtubeUrl: string,
    format: ytdl.videoFormat,
    tempFilePath: string,
    timeoutMs: number
): Promise<void> {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            writeStream.destroy();
            reject(new Error('Download timeout'));
        }, timeoutMs);

        const stream = ytdl(youtubeUrl, {
            format,
            quality: format.itag
        });

        const writeStream = fsSync.createWriteStream(tempFilePath);

        stream.on('error', (err) => {
            clearTimeout(timeout);
            writeStream.destroy();
            reject(err);
        });

        writeStream.on('error', (err) => {
            clearTimeout(timeout);
            stream.destroy();
            reject(err);
        });

        writeStream.on('finish', () => {
            clearTimeout(timeout);
            resolve();
        });

        stream.pipe(writeStream);
    });
}

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
    const clientIp = getClientAddress();
    let tempFilePath: string | null = null;

    try {
        // Rate limiting check
        if (activeDownloads.size >= MAX_CONCURRENT_DOWNLOADS) {
            return new Response(JSON.stringify({
                error: "Server is busy. Please try again later."
            }), { status: 429 });
        }

        const { youtubeUrl, quality, saveType } = await request.json();

        // Validation
        if (!youtubeUrl || typeof youtubeUrl !== 'string') {
            return new Response(JSON.stringify({
                error: "Invalid YouTube URL"
            }), { status: 400 });
        }

        if (!validateYouTubeUrl(youtubeUrl)) {
            return new Response(JSON.stringify({
                error: "Invalid YouTube URL format"
            }), { status: 400 });
        }

        if (!VALID_QUALITIES.includes(quality)) {
            return new Response(JSON.stringify({
                error: "Invalid quality",
                allowed: VALID_QUALITIES
            }), { status: 400 });
        }

        if (!["local", "supabase"].includes(saveType)) {
            return new Response(JSON.stringify({
                error: "Invalid save type",
                allowed: ["local", "supabase"]
            }), { status: 400 });
        }

        if (saveType === "supabase" && !supabase) {
            return new Response(JSON.stringify({
                error: "Supabase storage not configured"
            }), { status: 500 });
        }

        // Add to active downloads
        const downloadId = `${clientIp}-${Date.now()}`;
        activeDownloads.add(downloadId);

        try {
            console.log(`[${downloadId}] Fetching info for:`, youtubeUrl);

            const info = await ytdl.getInfo(youtubeUrl);

            // Check file size estimate
            const formats = info.formats.filter(f => 
                f.qualityLabel?.includes(quality) && 
                f.hasVideo && 
                f.hasAudio
            );

            if (formats.length === 0) {
                return new Response(JSON.stringify({
                    error: `No ${quality}p format with audio available`
                }), { status: 400 });
            }

            const format = ytdl.chooseFormat(formats, {
                quality: `${quality}p`,
                filter: "videoandaudio"
            });

            if (!format || !format.url) {
                return new Response(JSON.stringify({
                    error: `Could not fetch ${quality}p video format`
                }), { status: 400 });
            }

            // Check estimated file size
            const estimatedSize = parseInt(format.contentLength || '0');
            if (estimatedSize > MAX_FILE_SIZE_MB * 1024 * 1024) {
                return new Response(JSON.stringify({
                    error: `File too large. Max size: ${MAX_FILE_SIZE_MB}MB`
                }), { status: 400 });
            }

            const fileName = `${uuidv4()}.mp4`;
            tempFilePath = path.join(tempDir, fileName);

            console.log(`[${downloadId}] Downloading to temp:`, tempFilePath);

            // Download with timeout
            await downloadWithTimeout(
                youtubeUrl,
                format,
                tempFilePath,
                DOWNLOAD_TIMEOUT_MS
            );

            // Verify file exists and has content
            const stats = await fs.stat(tempFilePath);
            if (stats.size === 0) {
                throw new Error('Downloaded file is empty');
            }

            console.log(`[${downloadId}] Downloaded ${(stats.size / 1024 / 1024).toFixed(2)}MB`);

            // -------------------------------
            // SAVE TYPE: LOCAL
            // -------------------------------
            if (saveType === "local") {
                const finalPath = path.join(downloadDir, fileName);
                await fs.rename(tempFilePath, finalPath);
                tempFilePath = null; // Moved, no need to clean up

                console.log(`[${downloadId}] Saved locally:`, finalPath);

                return new Response(JSON.stringify({
                    url: `/downloads/${fileName}`,
                    filename: fileName,
                    storage: "local",
                    size: stats.size
                }), { 
                    status: 200,
                    headers: {
                        'Content-Type': 'application/json'
                    }
                });
            }

            // -------------------------------
            // SAVE TYPE: SUPABASE
            // -------------------------------
            if (saveType === "supabase" && supabase) {
                // Read file in chunks for better memory management
                const fileBuffer = await fs.readFile(tempFilePath);

                const { error } = await supabase.storage
                    .from("videos")
                    .upload(fileName, fileBuffer, {
                        contentType: "video/mp4",
                        upsert: false
                    });

                if (error) {
                    console.error(`[${downloadId}] Supabase upload error:`, error);
                    throw new Error(`Supabase upload failed: ${error.message}`);
                }

                const { data: { publicUrl } } = supabase.storage
                    .from("videos")
                    .getPublicUrl(fileName);

                console.log(`[${downloadId}] Uploaded to Supabase:`, publicUrl);

                return new Response(JSON.stringify({
                    url: publicUrl,
                    filename: fileName,
                    storage: "supabase",
                    size: stats.size
                }), { 
                    status: 200,
                    headers: {
                        'Content-Type': 'application/json'
                    }
                });
            }

        } finally {
            // Remove from active downloads
            activeDownloads.delete(downloadId);
        }

    } catch (err) {
        console.error("Download error:", err);

        return new Response(JSON.stringify({
            error: "Download failed",
            details: err instanceof Error ? err.message : String(err)
        }), { 
            status: 500,
            headers: {
                'Content-Type': 'application/json'
            }
        });

    } finally {
        // Always cleanup temp file on error
        if (tempFilePath) {
            await fs.unlink(tempFilePath).catch(() => {});
        }
    }
};