import type { RequestHandler } from '@sveltejs/kit';
// Using @distube/ytdl-core (more maintained fork)
// Install: yarn add @distube/ytdl-core
import ytdl from '@distube/ytdl-core';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';
import { supabaseServer } from '$lib/supabaseServerClient';
import { exec } from 'child_process';
import { promisify } from 'util';

// Optional: Install play-dl as backup: npm install play-dl
let playDl: any = null;
try {
    playDl = await import('play-dl');
} catch {
    console.log('play-dl not installed (optional backup)');
}

const execAsync = promisify(exec);

// Configuration
const MAX_FILE_SIZE_MB = 500;
const DOWNLOAD_TIMEOUT_MS = 300000; // 5 minutes
const MAX_CONCURRENT_DOWNLOADS = 5;
const CLEANUP_INTERVAL_MS = 3600000; // 1 hour
const TEMP_FILE_MAX_AGE_MS = 3600000; // 1 hour

// Track active downloads with metadata
const activeDownloads = new Map<string, { startTime: number; url: string }>();

// Directories (lazy initialization)
let tempDir: string;
let initialized = false;
let cleanupIntervalId: NodeJS.Timeout | null = null;
let isServerless = false;

const VALID_QUALITIES = ["360", "480", "720", "1080"] as const;
type Quality = typeof VALID_QUALITIES[number];

// Track which download methods are available
let ytDlpAvailable = false;
let youtubeDlAvailable = false;
let ytDlpCommand = 'yt-dlp';

async function initializeDirectories() {
    if (initialized) return;
    
    // Detect serverless environment (Netlify, Vercel, etc.)
    isServerless = !!(process.env.NETLIFY || process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    
    if (isServerless) {
        console.log('🔧 Serverless environment detected');
        // Use /tmp which is writable in serverless environments
        tempDir = path.join('/tmp', 'yt-downloads');
    } else {
        console.log('🔧 Standard server environment detected');
        tempDir = path.join(os.tmpdir(), 'yt-downloads');
    }
    
    await fs.mkdir(tempDir, { recursive: true }).catch(() => {});
    console.log(`📁 Temp directory: ${tempDir}`);
    
    // Check for external downloaders (won't work on Netlify but check anyway)
    await checkExternalDownloaders();
    
    // Initial cleanup
    await cleanupTempFiles();
    
    // Set up periodic cleanup only once (not needed in serverless)
    if (!cleanupIntervalId && !isServerless) {
        cleanupIntervalId = setInterval(cleanupTempFiles, CLEANUP_INTERVAL_MS);
    }
    
    initialized = true;
}

async function checkExternalDownloaders() {
    // Common yt-dlp installation paths
    const ytDlpPaths = [
        'yt-dlp',
        path.join(os.homedir(), 'bin', 'yt-dlp.exe'),
        path.join(os.homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Links', 'yt-dlp.exe'),
        'C:\\Windows\\yt-dlp.exe',
        '/usr/local/bin/yt-dlp',
        '/usr/bin/yt-dlp'
    ];
    
    // Check for yt-dlp in common locations
    for (const ytDlpPath of ytDlpPaths) {
        try {
            if (ytDlpPath !== 'yt-dlp') {
                try {
                    await fs.access(ytDlpPath);
                } catch {
                    continue;
                }
            }
            
            const { stdout } = await execAsync(`"${ytDlpPath}" --version`, { timeout: 5000 });
            ytDlpAvailable = true;
            ytDlpCommand = ytDlpPath;
            console.log(`✓ yt-dlp found at: ${ytDlpPath}`);
            console.log(`  Version: ${stdout.trim()}`);
            return;
        } catch {
            // Continue to next path
        }
    }
    
    console.log('✗ yt-dlp not found (external downloaders not available in serverless)');
}

async function cleanupTempFiles() {
    if (!tempDir) return;
    
    try {
        const files = await fs.readdir(tempDir);
        const now = Date.now();

        const cleanupPromises = files.map(async (file) => {
            try {
                const filePath = path.join(tempDir, file);
                const stats = await fs.stat(filePath);
                
                if (now - stats.mtimeMs > TEMP_FILE_MAX_AGE_MS) {
                    await fs.unlink(filePath);
                    console.log(`Cleaned up old temp file: ${file}`);
                }
            } catch (err) {
                // Ignore errors
            }
        });

        await Promise.all(cleanupPromises);
    } catch (err) {
        console.error('Cleanup error:', err);
    }
}

function cleanupStaleDownloads() {
    const now = Date.now();
    const staleThreshold = DOWNLOAD_TIMEOUT_MS + 60000;
    
    for (const [downloadId, metadata] of activeDownloads.entries()) {
        if (now - metadata.startTime > staleThreshold) {
            console.warn(`Removing stale download: ${downloadId}`);
            activeDownloads.delete(downloadId);
        }
    }
}

function validateYouTubeUrl(url: string): boolean {
    try {
        return ytdl.validateURL(url);
    } catch {
        const regex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+$/;
        return regex.test(url);
    }
}

async function cleanupTempFile(filePath: string | null) {
    if (filePath) {
        try {
            await fs.unlink(filePath);
            console.log(`Cleaned up temp file: ${filePath}`);
        } catch (err) {
            // Ignore errors
        }
    }
}

// Method 1: ytdl-core with streaming to Supabase (no local file needed)
async function downloadWithYtdlCoreStream(
    youtubeUrl: string,
    quality: Quality,
    fileName: string,
    downloadId: string
): Promise<{ success: boolean; size?: number; error?: string; url?: string }> {
    if (!supabaseServer) {
        return { success: false, error: 'Supabase not configured' };
    }

    return new Promise((resolve) => {
        let isResolved = false;
        
        const timeout = setTimeout(() => {
            if (!isResolved) {
                isResolved = true;
                if (stream) stream.destroy();
                resolve({ success: false, error: 'Download timeout' });
            }
        }, DOWNLOAD_TIMEOUT_MS);

        try {
            console.log(`[${downloadId}] Attempting ytdl-core streaming download...`);
            
            const ytdlOptions = {
                requestOptions: {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        'Accept-Language': 'en-US,en;q=0.9',
                    }
                }
            };
            
            ytdl.getInfo(youtubeUrl, ytdlOptions).then(async (info) => {
                console.log(`[${downloadId}] Video: ${info.videoDetails.title}`);
                
                // Find best format
                let formats = info.formats.filter(f => 
                    f.qualityLabel?.includes(quality) && 
                    f.hasVideo && 
                    f.hasAudio
                );

                if (formats.length === 0) {
                    const qualityNum = parseInt(quality);
                    formats = info.formats.filter(f => 
                        f.hasVideo && 
                        f.hasAudio &&
                        f.height && 
                        f.height <= qualityNum
                    ).sort((a, b) => (b.height || 0) - (a.height || 0));
                }

                if (formats.length === 0) {
                    formats = info.formats.filter(f => f.hasVideo && f.hasAudio);
                }

                if (formats.length === 0) {
                    clearTimeout(timeout);
                    resolve({ success: false, error: `No suitable format found` });
                    return;
                }

                const format = formats[0];
                console.log(`[${downloadId}] Using format: ${format.qualityLabel || format.quality}`);

                const stream = ytdl(youtubeUrl, {
                    format,
                    quality: format.itag,
                    ...ytdlOptions
                });

                // Collect chunks in memory for serverless
                const chunks: Buffer[] = [];
                let totalSize = 0;

                stream.on('data', (chunk: Buffer) => {
                    chunks.push(chunk);
                    totalSize += chunk.length;
                });

                stream.on('error', (err) => {
                    if (!isResolved) {
                        isResolved = true;
                        clearTimeout(timeout);
                        resolve({ success: false, error: err.message });
                    }
                });

                stream.on('end', async () => {
                    if (!isResolved) {
                        isResolved = true;
                        clearTimeout(timeout);
                        
                        try {
                            const fileBuffer = Buffer.concat(chunks);
                            console.log(`[${downloadId}] Downloaded ${(fileBuffer.length / 1024 / 1024).toFixed(2)}MB to memory`);

                            // Upload directly to Supabase
                            const { error } = await supabaseServer.storage
                                .from("interacttube")
                                .upload(fileName, fileBuffer, {
                                    contentType: "video/mp4",
                                    upsert: false
                                });

                            if (error) {
                                console.error(`[${downloadId}] Supabase upload error:`, error);
                                resolve({ success: false, error: `Supabase upload failed: ${error.message}` });
                                return;
                            }

                            const { data: { publicUrl } } = supabaseServer.storage
                                .from("interacttube")
                                .getPublicUrl(fileName);

                            console.log(`[${downloadId}] Uploaded to Supabase:`, publicUrl);
                            resolve({ success: true, size: fileBuffer.length, url: publicUrl });
                        } catch (err: any) {
                            resolve({ success: false, error: err.message });
                        }
                    }
                });

            }).catch((err) => {
                if (!isResolved) {
                    isResolved = true;
                    clearTimeout(timeout);
                    resolve({ success: false, error: err.message });
                }
            });
        } catch (err) {
            if (!isResolved) {
                isResolved = true;
                clearTimeout(timeout);
                resolve({ success: false, error: err instanceof Error ? err.message : String(err) });
            }
        }
    });
}

// Method 2: play-dl with streaming
async function downloadWithPlayDlStream(
    youtubeUrl: string,
    quality: Quality,
    fileName: string,
    downloadId: string
): Promise<{ success: boolean; size?: number; error?: string; url?: string }> {
    if (!playDl || !supabaseServer) {
        return { success: false, error: 'play-dl not installed or Supabase not configured' };
    }
    
    try {
        console.log(`[${downloadId}] Attempting play-dl streaming download...`);
        
        // Extract video ID
        let videoId = '';
        try {
            const urlObj = new URL(youtubeUrl);
            if (urlObj.hostname.includes('youtu.be')) {
                videoId = urlObj.pathname.slice(1);
            } else if (urlObj.hostname.includes('youtube.com')) {
                videoId = urlObj.searchParams.get('v') || '';
            }
        } catch {
            videoId = youtubeUrl;
        }
        
        if (!videoId) {
            return { success: false, error: 'Could not extract video ID' };
        }
        
        const cleanUrl = `https://www.youtube.com/watch?v=${videoId}`;
        
        const validated = playDl.yt_validate(cleanUrl);
        if (validated !== 'video') {
            return { success: false, error: `Invalid video: ${validated}` };
        }
        
        const info = await playDl.video_info(cleanUrl);
        console.log(`[${downloadId}] Video: ${info.video_details.title}`);
        
        const qualityNum = parseInt(quality);
        const stream = await playDl.stream(cleanUrl, {
            quality: qualityNum,
            discordPlayerCompatibility: false
        });
        
        return new Promise((resolve) => {
            const chunks: Buffer[] = [];
            let totalSize = 0;
            
            stream.stream.on('data', (chunk: Buffer) => {
                chunks.push(chunk);
                totalSize += chunk.length;
            });
            
            stream.stream.on('end', async () => {
                try {
                    const fileBuffer = Buffer.concat(chunks);
                    console.log(`[${downloadId}] Downloaded ${(fileBuffer.length / 1024 / 1024).toFixed(2)}MB to memory`);

                    const { error } = await supabaseServer.storage
                        .from("interacttube")
                        .upload(fileName, fileBuffer, {
                            contentType: "video/mp4",
                            upsert: false
                        });

                    if (error) {
                        resolve({ success: false, error: `Supabase upload failed: ${error.message}` });
                        return;
                    }

                    const { data: { publicUrl } } = supabaseServer.storage
                        .from("interacttube")
                        .getPublicUrl(fileName);

                    console.log(`[${downloadId}] Uploaded to Supabase:`, publicUrl);
                    resolve({ success: true, size: fileBuffer.length, url: publicUrl });
                } catch (err: any) {
                    resolve({ success: false, error: err.message });
                }
            });
            
            stream.stream.on('error', (err: Error) => {
                resolve({ success: false, error: err.message });
            });
        });
    } catch (err: any) {
        return { success: false, error: err.message || 'play-dl download failed' };
    }
}

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
    await initializeDirectories();
    
    const clientIp = getClientAddress();
    let downloadId: string | null = null;

    try {
        cleanupStaleDownloads();
        
        if (activeDownloads.size >= MAX_CONCURRENT_DOWNLOADS) {
            return new Response(JSON.stringify({
                error: "Server is busy. Please try again later.",
                activeDownloads: activeDownloads.size
            }), { 
                status: 429,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const body = await request.json();
        const { youtubeUrl, quality, saveType } = body;

        // Validation
        if (!youtubeUrl || typeof youtubeUrl !== 'string') {
            return new Response(JSON.stringify({
                error: "Invalid YouTube URL"
            }), { 
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (!validateYouTubeUrl(youtubeUrl)) {
            return new Response(JSON.stringify({
                error: "Invalid YouTube URL format"
            }), { 
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (!VALID_QUALITIES.includes(quality)) {
            return new Response(JSON.stringify({
                error: "Invalid quality",
                allowed: VALID_QUALITIES
            }), { 
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // On serverless (Netlify), force Supabase storage
        if (isServerless && saveType === "local") {
            return new Response(JSON.stringify({
                error: "Local storage not available on serverless platforms",
                details: "Please use Supabase storage instead",
                suggestion: "Select 'Supabase' as save type"
            }), { 
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (!["local", "supabase"].includes(saveType)) {
            return new Response(JSON.stringify({
                error: "Invalid save type",
                allowed: ["local", "supabase"]
            }), { 
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (!supabaseServer) {
            return new Response(JSON.stringify({
                error: "Supabase storage not configured",
                details: "This is required for serverless deployments"
            }), { 
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        downloadId = `${clientIp}-${Date.now()}-${uuidv4().slice(0, 8)}`;
        activeDownloads.set(downloadId, {
            startTime: Date.now(),
            url: youtubeUrl
        });

        try {
            const fileName = `${uuidv4()}.mp4`;

            console.log(`[${downloadId}] Starting download (serverless: ${isServerless})`);

            // Try streaming methods (no local file needed)
            const methods = [
                { name: 'play-dl', fn: () => downloadWithPlayDlStream(youtubeUrl, quality, fileName, downloadId) },
                { name: 'ytdl-core', fn: () => downloadWithYtdlCoreStream(youtubeUrl, quality, fileName, downloadId) }
            ];

            const errors: string[] = [];

            for (const method of methods) {
                console.log(`[${downloadId}] Trying method: ${method.name}`);
                
                const result = await method.fn();
                
                if (result.success) {
                    console.log(`[${downloadId}] ✓ Success with ${method.name}`);
                    
                    const fileSize = result.size || 0;
                    
                    return new Response(JSON.stringify({
                        url: result.url,
                        filename: fileName,
                        storage: "supabase",
                        size: fileSize,
                        sizeFormatted: `${(fileSize / 1024 / 1024).toFixed(2)}MB`,
                        method: method.name
                    }), { 
                        status: 200,
                        headers: { 'Content-Type': 'application/json' }
                    });
                } else {
                    console.log(`[${downloadId}] ✗ ${method.name} failed: ${result.error}`);
                    errors.push(`${method.name}: ${result.error}`);
                }
            }

            // All methods failed
            throw new Error(`All download methods failed. ${errors.join(' | ')}`);

        } finally {
            if (downloadId) {
                activeDownloads.delete(downloadId);
            }
        }

    } catch (err) {
        console.error("Download error:", err);

        return new Response(JSON.stringify({
            error: "Download failed",
            details: err instanceof Error ? err.message : String(err)
        }), { 
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
};

// Health check endpoint
export const GET: RequestHandler = async () => {
    await initializeDirectories();
    
    return new Response(JSON.stringify({
        status: 'ok',
        environment: isServerless ? 'serverless' : 'standard',
        downloadMethods: {
            'play-dl-stream': !!playDl,
            'ytdl-core-stream': true,
            'yt-dlp': ytDlpAvailable
        },
        activeDownloads: activeDownloads.size,
        supabaseConfigured: !!supabaseServer,
        message: isServerless 
            ? 'Running in serverless mode (streaming to Supabase only)'
            : 'Running in standard mode'
    }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
    });
};