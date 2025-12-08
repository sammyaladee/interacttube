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
    // Initialize play-dl with cookies/auth if needed
    if (playDl.setToken) {
        // You can add YouTube cookies here for better reliability
        // playDl.setToken({ youtube: { cookie: 'your-cookies' } });
    }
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
let downloadDir: string;
let tempDir: string;
let initialized = false;
let cleanupIntervalId: NodeJS.Timeout | null = null;

const VALID_QUALITIES = ["360", "480", "720", "1080"] as const;
type Quality = typeof VALID_QUALITIES[number];

// Track which download methods are available
let ytDlpAvailable = false;
let youtubeDlAvailable = false;

async function initializeDirectories() {
    if (initialized) return;
    
    downloadDir = path.join(process.cwd(), 'static', 'downloads');
    tempDir = path.join(os.tmpdir(), 'yt-downloads');
    
    await fs.mkdir(downloadDir, { recursive: true }).catch(() => {});
    await fs.mkdir(tempDir, { recursive: true }).catch(() => {});
    
    // Check for external downloaders
    await checkExternalDownloaders();
    
    // Initial cleanup
    await cleanupTempFiles();
    
    // Set up periodic cleanup only once
    if (!cleanupIntervalId) {
        cleanupIntervalId = setInterval(cleanupTempFiles, CLEANUP_INTERVAL_MS);
    }
    
    initialized = true;
}

async function checkExternalDownloaders() {
    // Check for yt-dlp
    try {
        const { stdout } = await execAsync('yt-dlp --version');
        ytDlpAvailable = true;
        console.log('✓ yt-dlp is available, version:', stdout.trim());
    } catch (err) {
        console.log('✗ yt-dlp not found. Install it from: https://github.com/yt-dlp/yt-dlp/releases');
        console.log('  Windows: winget install yt-dlp');
    }
    
    // Check for youtube-dl
    try {
        const { stdout } = await execAsync('youtube-dl --version');
        youtubeDlAvailable = true;
        console.log('✓ youtube-dl is available, version:', stdout.trim());
    } catch {
        console.log('✗ youtube-dl not found');
    }
    
    // Log summary
    if (!ytDlpAvailable && !youtubeDlAvailable) {
        console.warn('⚠️  WARNING: No external downloaders found. Node.js libraries may fail.');
        console.warn('   Install yt-dlp for best results: https://github.com/yt-dlp/yt-dlp/releases');
    }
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
                console.debug(`Could not clean up ${file}:`, err);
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
        // Fallback regex validation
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
            console.debug(`Could not delete temp file ${filePath}:`, err);
        }
    }
}

// Method 1: ytdl-core (native Node.js)
async function downloadWithYtdlCore(
    youtubeUrl: string,
    quality: Quality,
    tempFilePath: string,
    downloadId: string
): Promise<{ success: boolean; size?: number; error?: string }> {
    return new Promise((resolve) => {
        let isResolved = false;
        
        const timeout = setTimeout(() => {
            if (!isResolved) {
                isResolved = true;
                writeStream.destroy();
                stream.destroy();
                resolve({ success: false, error: 'Download timeout' });
            }
        }, DOWNLOAD_TIMEOUT_MS);

        try {
            console.log(`[${downloadId}] Attempting ytdl-core download...`);
            
            // Add options to bypass some restrictions
            const ytdlOptions = {
                requestOptions: {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        'Accept-Language': 'en-US,en;q=0.9',
                        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                        'Accept-Encoding': 'gzip, deflate',
                        'Connection': 'keep-alive',
                        'Upgrade-Insecure-Requests': '1'
                    }
                },
                // Add agent option to help with 403 errors
                agent: undefined
            };
            
            ytdl.getInfo(youtubeUrl, ytdlOptions).then((info) => {
                console.log(`[${downloadId}] Video title: ${info.videoDetails.title}`);
                console.log(`[${downloadId}] Available formats:`, info.formats.length);
                
                // Log available quality labels for debugging
                const qualityLabels = info.formats
                    .filter(f => f.qualityLabel)
                    .map(f => f.qualityLabel)
                    .filter((v, i, a) => a.indexOf(v) === i);
                console.log(`[${downloadId}] Available qualities:`, qualityLabels);
                
                // Try to find formats with both video and audio
                let formats = info.formats.filter(f => 
                    f.qualityLabel?.includes(quality) && 
                    f.hasVideo && 
                    f.hasAudio
                );

                // Fallback: try finding closest quality
                if (formats.length === 0) {
                    console.log(`[${downloadId}] No exact match for ${quality}p, trying closest...`);
                    const qualityNum = parseInt(quality);
                    formats = info.formats.filter(f => 
                        f.hasVideo && 
                        f.hasAudio &&
                        f.height && 
                        f.height <= qualityNum
                    ).sort((a, b) => (b.height || 0) - (a.height || 0));
                }

                // Fallback: accept any format with video and audio
                if (formats.length === 0) {
                    console.log(`[${downloadId}] No format with height <= ${quality}, trying any format with video+audio...`);
                    formats = info.formats.filter(f => f.hasVideo && f.hasAudio);
                }

                if (formats.length === 0) {
                    clearTimeout(timeout);
                    resolve({ success: false, error: `No suitable format found (requested: ${quality}p, available: ${qualityLabels.join(', ')})` });
                    return;
                }

                // Use the first available format
                const format = formats[0];

                const stream = ytdl(youtubeUrl, {
                    format,
                    quality: format.itag,
                    ...ytdlOptions
                });

                console.log(`[${downloadId}] Using format: ${format.qualityLabel || format.quality} (${format.container})`);

                const writeStream = fsSync.createWriteStream(tempFilePath);

                const handleError = (err: Error) => {
                    if (!isResolved) {
                        isResolved = true;
                        clearTimeout(timeout);
                        writeStream.destroy();
                        stream.destroy();
                        resolve({ success: false, error: err.message });
                    }
                };

                stream.on('error', handleError);
                writeStream.on('error', handleError);

                writeStream.on('finish', async () => {
                    if (!isResolved) {
                        isResolved = true;
                        clearTimeout(timeout);
                        
                        try {
                            const stats = await fs.stat(tempFilePath);
                            if (stats.size === 0) {
                                resolve({ success: false, error: 'Downloaded file is empty' });
                            } else {
                                resolve({ success: true, size: stats.size });
                            }
                        } catch (err) {
                            resolve({ success: false, error: 'Failed to verify downloaded file' });
                        }
                    }
                });

                stream.pipe(writeStream);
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

// Method 2: yt-dlp (external tool - most reliable)
async function downloadWithYtDlp(
    youtubeUrl: string,
    quality: Quality,
    tempFilePath: string,
    downloadId: string
): Promise<{ success: boolean; size?: number; error?: string }> {
    try {
        console.log(`[${downloadId}] Attempting yt-dlp download...`);
        console.log(`[${downloadId}] Command: yt-dlp -f "bestvideo[height<=${quality}]+bestaudio" --merge-output-format mp4`);
        
        // Remove .mp4 extension temporarily as yt-dlp adds it
        const tempFilePathWithoutExt = tempFilePath.replace('.mp4', '');
        
        // yt-dlp command with quality selection
        const command = `yt-dlp -f "bestvideo[height<=${quality}]+bestaudio/best[height<=${quality}]" --merge-output-format mp4 -o "${tempFilePathWithoutExt}.%(ext)s" "${youtubeUrl}"`;
        
        console.log(`[${downloadId}] Executing: ${command}`);
        
        const { stdout, stderr } = await execAsync(command, {
            timeout: DOWNLOAD_TIMEOUT_MS,
            maxBuffer: 10 * 1024 * 1024 // 10MB buffer for output
        });
        
        if (stdout) console.log(`[${downloadId}] yt-dlp stdout:`, stdout.substring(0, 500));
        if (stderr) console.log(`[${downloadId}] yt-dlp stderr:`, stderr.substring(0, 500));
        
        // Check if file was created (yt-dlp adds .mp4 extension)
        const finalPath = `${tempFilePathWithoutExt}.mp4`;
        
        try {
            const stats = await fs.stat(finalPath);
            
            // Move to expected location if different
            if (finalPath !== tempFilePath) {
                await fs.rename(finalPath, tempFilePath);
            }
            
            if (stats.size === 0) {
                return { success: false, error: 'Downloaded file is empty' };
            }
            
            console.log(`[${downloadId}] yt-dlp success: ${(stats.size / 1024 / 1024).toFixed(2)}MB`);
            return { success: true, size: stats.size };
        } catch (statErr) {
            console.error(`[${downloadId}] Could not find downloaded file at ${finalPath}`);
            return { success: false, error: `File not found after download: ${finalPath}` };
        }
        
    } catch (err: any) {
        console.error(`[${downloadId}] yt-dlp error:`, err);
        return { success: false, error: err.message || 'yt-dlp download failed' };
    }
}

// Method 3: youtube-dl (external tool - fallback)
async function downloadWithYoutubeDl(
    youtubeUrl: string,
    quality: Quality,
    tempFilePath: string,
    downloadId: string
): Promise<{ success: boolean; size?: number; error?: string }> {
    try {
        console.log(`[${downloadId}] Attempting youtube-dl download...`);
        
        const command = `youtube-dl -f "bestvideo[height<=${quality}]+bestaudio/best[height<=${quality}]" --merge-output-format mp4 -o "${tempFilePath}" "${youtubeUrl}"`;
        
        const { stdout, stderr } = await execAsync(command, {
            timeout: DOWNLOAD_TIMEOUT_MS
        });
        
        console.log(`[${downloadId}] youtube-dl output:`, stdout);
        if (stderr) console.log(`[${downloadId}] youtube-dl stderr:`, stderr);
        
        const stats = await fs.stat(tempFilePath);
        if (stats.size === 0) {
            return { success: false, error: 'Downloaded file is empty' };
        }
        
        return { success: true, size: stats.size };
    } catch (err: any) {
        return { success: false, error: err.message || 'youtube-dl download failed' };
    }
}

// Method 4: play-dl (Node.js alternative)
async function downloadWithPlayDl(
    youtubeUrl: string,
    quality: Quality,
    tempFilePath: string,
    downloadId: string
): Promise<{ success: boolean; size?: number; error?: string }> {
    if (!playDl) {
        return { success: false, error: 'play-dl not installed' };
    }
    
    try {
        console.log(`[${downloadId}] Attempting play-dl download...`);
        console.log(`[${downloadId}] URL to validate: ${youtubeUrl}`);
        
        // Extract video ID from URL
        let videoId = '';
        try {
            const urlObj = new URL(youtubeUrl);
            if (urlObj.hostname.includes('youtu.be')) {
                videoId = urlObj.pathname.slice(1);
            } else if (urlObj.hostname.includes('youtube.com')) {
                videoId = urlObj.searchParams.get('v') || '';
            }
        } catch {
            // Might be just a video ID
            videoId = youtubeUrl;
        }
        
        if (!videoId) {
            return { success: false, error: 'Could not extract video ID from URL' };
        }
        
        console.log(`[${downloadId}] Extracted video ID: ${videoId}`);
        
        // Reconstruct URL for play-dl
        const cleanUrl = `https://www.youtube.com/watch?v=${videoId}`;
        console.log(`[${downloadId}] Clean URL: ${cleanUrl}`);
        
        // Validate URL with play-dl
        const validated = playDl.yt_validate(cleanUrl);
        console.log(`[${downloadId}] Validation result: ${validated}`);
        
        if (validated !== 'video') {
            return { success: false, error: `play-dl validation failed: ${validated}` };
        }
        
        const info = await playDl.video_info(cleanUrl);
        const video = info.video_details;
        
        console.log(`[${downloadId}] Video found: ${video.title}`);
        
        // Get stream with quality preference
        const qualityNum = parseInt(quality);
        const stream = await playDl.stream(cleanUrl, {
            quality: qualityNum,
            discordPlayerCompatibility: false
        });
        
        return new Promise((resolve) => {
            const writeStream = fsSync.createWriteStream(tempFilePath);
            
            stream.stream.pipe(writeStream);
            
            let downloadedBytes = 0;
            stream.stream.on('data', (chunk: Buffer) => {
                downloadedBytes += chunk.length;
            });
            
            writeStream.on('finish', async () => {
                try {
                    const stats = await fs.stat(tempFilePath);
                    if (stats.size === 0) {
                        resolve({ success: false, error: 'Downloaded file is empty' });
                    } else {
                        console.log(`[${downloadId}] play-dl downloaded ${(stats.size / 1024 / 1024).toFixed(2)}MB`);
                        resolve({ success: true, size: stats.size });
                    }
                } catch (err) {
                    resolve({ success: false, error: 'Failed to verify downloaded file' });
                }
            });
            
            writeStream.on('error', (err) => {
                stream.stream.destroy();
                resolve({ success: false, error: err.message });
            });
            
            stream.stream.on('error', (err: Error) => {
                writeStream.destroy();
                resolve({ success: false, error: err.message });
            });
        });
    } catch (err: any) {
        console.error(`[${downloadId}] play-dl error:`, err);
        return { success: false, error: err.message || 'play-dl download failed' };
    }
}

// Fallback mechanism - tries methods in order
async function downloadWithFallback(
    youtubeUrl: string,
    quality: Quality,
    tempFilePath: string,
    downloadId: string
): Promise<{ success: boolean; size?: number; error?: string; method?: string }> {
    const methods = [];
    
    // Prioritize external tools over Node.js libraries (they're more reliable)
    if (ytDlpAvailable) {
        methods.push({ name: 'yt-dlp', fn: downloadWithYtDlp });
    }
    
    if (youtubeDlAvailable) {
        methods.push({ name: 'youtube-dl', fn: downloadWithYoutubeDl });
    }
    
    if (playDl) {
        methods.push({ name: 'play-dl', fn: downloadWithPlayDl });
    }
    
    // Try ytdl-core last as it's currently broken
    methods.push({ name: 'ytdl-core', fn: downloadWithYtdlCore });
    
    const errors: string[] = [];
    
    // Try each method
    for (const method of methods) {
        console.log(`[${downloadId}] Trying method: ${method.name}`);
        
        const result = await method.fn(youtubeUrl, quality, tempFilePath, downloadId);
        
        if (result.success) {
            console.log(`[${downloadId}] ✓ Success with ${method.name}`);
            return { ...result, method: method.name };
        } else {
            console.log(`[${downloadId}] ✗ ${method.name} failed: ${result.error}`);
            errors.push(`${method.name}: ${result.error}`);
            
            // Clean up failed attempt
            await cleanupTempFile(tempFilePath);
        }
    }
    
    // All methods failed
    const errorMsg = errors.length > 0 
        ? `All download methods failed. Errors: ${errors.join(' | ')}`
        : 'No download methods available';
    
    return {
        success: false,
        error: ytDlpAvailable 
            ? errorMsg 
            : `${errorMsg}. RECOMMENDATION: Install yt-dlp for better reliability: https://github.com/yt-dlp/yt-dlp/releases`
    };
}

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
    await initializeDirectories();
    
    const clientIp = getClientAddress();
    let tempFilePath: string | null = null;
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

        if (!["local", "supabase"].includes(saveType)) {
            return new Response(JSON.stringify({
                error: "Invalid save type",
                allowed: ["local", "supabase"]
            }), { 
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (saveType === "supabase" && !supabaseServer) {
            return new Response(JSON.stringify({
                error: "Supabase storage not configured"
            }), { 
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Check if any download method is available
        if (!ytDlpAvailable && !youtubeDlAvailable && !playDl) {
            return new Response(JSON.stringify({
                error: "No download methods available",
                details: "yt-dlp is installed but not detected by the server. Try restarting the dev server.",
                suggestion: "Run 'yarn dev' again to reinitialize downloaders"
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
            tempFilePath = path.join(tempDir, fileName);

            console.log(`[${downloadId}] Starting download with fallback mechanism`);
            console.log(`[${downloadId}] Available methods: ytdl-core${ytDlpAvailable ? ', yt-dlp' : ''}${youtubeDlAvailable ? ', youtube-dl' : ''}`);

            // Try download with fallback
            const downloadResult = await downloadWithFallback(
                youtubeUrl,
                quality,
                tempFilePath,
                downloadId
            );

            if (!downloadResult.success) {
                throw new Error(downloadResult.error || 'Download failed with all methods');
            }

            const fileSize = downloadResult.size || 0;
            console.log(`[${downloadId}] Downloaded ${(fileSize / 1024 / 1024).toFixed(2)}MB using ${downloadResult.method}`);

            // Check file size
            if (fileSize > MAX_FILE_SIZE_MB * 1024 * 1024) {
                throw new Error(`File too large. Max size: ${MAX_FILE_SIZE_MB}MB`);
            }

            // -------------------------------
            // SAVE TYPE: LOCAL
            // -------------------------------
            if (saveType === "local") {
                const finalPath = path.join(downloadDir, fileName);
                await fs.rename(tempFilePath, finalPath);
                tempFilePath = null;

                console.log(`[${downloadId}] Saved locally:`, finalPath);

                return new Response(JSON.stringify({
                    url: `/downloads/${fileName}`,
                    filename: fileName,
                    storage: "local",
                    size: fileSize,
                    sizeFormatted: `${(fileSize / 1024 / 1024).toFixed(2)}MB`,
                    method: downloadResult.method
                }), { 
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            // -------------------------------
            // SAVE TYPE: SUPABASE
            // -------------------------------
            if (saveType === "supabase" && supabaseServer) {
                const fileBuffer = await fs.readFile(tempFilePath);

                const { error } = await supabaseServer.storage
                    .from("interacttube")
                    .upload(fileName, fileBuffer, {
                        contentType: "video/mp4",
                        upsert: false
                    });

                if (error) {
                    console.error(`[${downloadId}] Supabase upload error:`, error);
                    throw new Error(`Supabase upload failed: ${error.message}`);
                }

                await cleanupTempFile(tempFilePath);
                tempFilePath = null;

                const { data: { publicUrl } } = supabaseServer.storage
                    .from("interacttube")
                    .getPublicUrl(fileName);

                console.log(`[${downloadId}] Uploaded to Supabase:`, publicUrl);

                return new Response(JSON.stringify({
                    url: publicUrl,
                    filename: fileName,
                    storage: "supabase",
                    size: fileSize,
                    sizeFormatted: `${(fileSize / 1024 / 1024).toFixed(2)}MB`,
                    method: downloadResult.method
                }), { 
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            throw new Error('Invalid save type configuration');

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

    } finally {
        await cleanupTempFile(tempFilePath);
    }
};

// Health check endpoint
export const GET: RequestHandler = async () => {
    await initializeDirectories();
    
    return new Response(JSON.stringify({
        status: 'ok',
        downloadMethods: {
            'yt-dlp': ytDlpAvailable,
            'youtube-dl': youtubeDlAvailable,
            'play-dl': !!playDl,
            'ytdl-core': true
        },
        activeDownloads: activeDownloads.size,
        message: ytDlpAvailable 
            ? 'yt-dlp is available and ready' 
            : 'yt-dlp not detected. Please restart server or check PATH.'
    }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
    });
};