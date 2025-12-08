import type { RequestHandler } from '@sveltejs/kit';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { supabaseServer } from '$lib/supabaseServerClient';

// Configuration
const ALLOWED_EXTENSIONS = ['.mp4', '.webm', '.ogg'];
const ALLOWED_MIME_TYPES = ['video/mp4', 'video/webm', 'video/ogg'];
const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500MB
const BUCKET = 'interacttube';
const UPLOAD_TIMEOUT = 10 * 60 * 1000; // 10 minutes

// Rate limiting: track uploads per user (in-memory, consider Redis for production)
const uploadCounts = new Map<string, { count: number; resetAt: number }>();
const MAX_UPLOADS_PER_HOUR = 10;

// Helper: Check rate limit
function checkRateLimit(userId: string): { allowed: boolean; retryAfter?: number } {
    const now = Date.now();
    const userLimit = uploadCounts.get(userId);

    if (!userLimit || now > userLimit.resetAt) {
        // Reset or initialize
        uploadCounts.set(userId, {
            count: 1,
            resetAt: now + 3600000 // 1 hour
        });
        return { allowed: true };
    }

    if (userLimit.count >= MAX_UPLOADS_PER_HOUR) {
        const retryAfter = Math.ceil((userLimit.resetAt - now) / 1000);
        return { allowed: false, retryAfter };
    }

    userLimit.count++;
    return { allowed: true };
}

// Helper: Validate file content (basic check)
async function validateVideoFile(file: File): Promise<{ valid: boolean; error?: string }> {
    try {
        // Check magic bytes for common video formats
        const buffer = await file.slice(0, 12).arrayBuffer();
        const bytes = new Uint8Array(buffer);
        
        // MP4: starts with ftyp
        const ftypCheck = 
            bytes[4] === 0x66 && bytes[5] === 0x74 && 
            bytes[6] === 0x79 && bytes[7] === 0x70;
        
        // WebM: starts with 0x1A 0x45 0xDF 0xA3
        const webmCheck = 
            bytes[0] === 0x1A && bytes[1] === 0x45 && 
            bytes[2] === 0xDF && bytes[3] === 0xA3;

        // OGG: starts with 'OggS'
        const oggCheck = 
            bytes[0] === 0x4F && bytes[1] === 0x67 && 
            bytes[2] === 0x67 && bytes[3] === 0x53;

        if (!ftypCheck && !webmCheck && !oggCheck) {
            return { valid: false, error: 'File content does not match video format' };
        }

        return { valid: true };
    } catch (err) {
        return { valid: false, error: 'Failed to validate file content' };
    }
}

// Helper: Clean up orphaned storage file
async function cleanupStorageFile(pathKey: string): Promise<void> {
    try {
        await supabaseServer.storage.from(BUCKET).remove([pathKey]);
        console.log('Cleaned up orphaned file:', pathKey);
    } catch (err) {
        console.error('Failed to cleanup file:', pathKey, err);
    }
}

// Helper: Extract auth token from request
function getAuthToken(request: Request): string | null {
    const authHeader = request.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
        return authHeader.substring(7);
    }
    return null;
}

export const POST: RequestHandler = async ({ request, cookies }) => {
    const startTime = Date.now();
    let uploadedFilePath: string | null = null;

    try {
        // ============================================
        // 1. AUTHENTICATION
        // ============================================
        const token = getAuthToken(request) || cookies.get('sb-access-token');
        
        if (!token) {
            return new Response(JSON.stringify({
                error: 'Unauthorized',
                message: 'No authentication token provided'
            }), { 
                status: 401,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Get user with token
        const { data: { user }, error: authError } = await supabaseServer.auth.getUser(token);

        if (authError || !user) {
            return new Response(JSON.stringify({
                error: 'Unauthorized',
                message: 'Invalid or expired token'
            }), { 
                status: 401,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const userId = user.id;

        // ============================================
        // 2. RATE LIMITING
        // ============================================
        const rateLimit = checkRateLimit(userId);
        if (!rateLimit.allowed) {
            return new Response(JSON.stringify({
                error: 'Rate limit exceeded',
                message: `Maximum ${MAX_UPLOADS_PER_HOUR} uploads per hour`,
                retryAfter: rateLimit.retryAfter
            }), { 
                status: 429,
                headers: {
                    'Content-Type': 'application/json',
                    'Retry-After': String(rateLimit.retryAfter)
                }
            });
        }

        // ============================================
        // 3. FILE VALIDATION
        // ============================================
        const data = await request.formData();
        const file = data.get('file') as File;

        if (!file || !(file instanceof File)) {
            return new Response(JSON.stringify({ 
                error: 'No file uploaded' 
            }), { 
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Validate extension
        const ext = path.extname(file.name).toLowerCase();
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
            return new Response(JSON.stringify({ 
                error: 'Invalid file type',
                message: `Allowed types: ${ALLOWED_EXTENSIONS.join(', ')}`,
                received: ext
            }), { 
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Validate MIME type
        if (!ALLOWED_MIME_TYPES.includes(file.type)) {
            return new Response(JSON.stringify({ 
                error: 'Invalid MIME type',
                message: `Allowed types: ${ALLOWED_MIME_TYPES.join(', ')}`,
                received: file.type
            }), { 
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Validate file size
        if (file.size > MAX_FILE_SIZE) {
            return new Response(JSON.stringify({
                error: 'File too large',
                message: `Maximum size: ${MAX_FILE_SIZE / 1024 / 1024}MB`,
                received: `${(file.size / 1024 / 1024).toFixed(1)}MB`
            }), { 
                status: 413,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Validate file content (magic bytes check)
        const contentValidation = await validateVideoFile(file);
        if (!contentValidation.valid) {
            return new Response(JSON.stringify({
                error: 'Invalid file content',
                message: contentValidation.error
            }), { 
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // ============================================
        // 4. UPLOAD TO STORAGE
        // ============================================
        const fileName = `${uuidv4()}${ext}`;
        const pathKey = `${userId}/${fileName}`;
        uploadedFilePath = pathKey;

        console.log(`[Upload] User: ${userId}, File: ${fileName}, Size: ${(file.size / 1024 / 1024).toFixed(2)}MB`);

        // Use file directly instead of loading into memory
        const { error: uploadError } = await supabaseServer.storage
            .from(BUCKET)
            .upload(pathKey, file, {
                upsert: false, // Prevent overwriting
                contentType: file.type,
                cacheControl: '3600' // 1 hour cache
            });

        if (uploadError) {
            throw new Error(`Storage upload failed: ${uploadError.message}`);
        }

        // Get public URL
        const { data: urlData } = supabaseServer.storage
            .from(BUCKET)
            .getPublicUrl(pathKey);

        const videoUrl = urlData.publicUrl;

        // ============================================
        // 5. CREATE DATABASE RECORD
        // ============================================
        const title = path.basename(file.name, ext).substring(0, 200); // Limit title length

        const { data: project, error: projectError } = await supabaseServer
            .from('projects')
            .insert({
                user_id: userId,
                title: title || 'Untitled Project',
                video_url: videoUrl,
                overlays: [],
                thumbnail_url: null,
            })
            .select()
            .single();

        if (projectError) {
            // Cleanup uploaded file if DB insert fails
            await cleanupStorageFile(pathKey);
            throw new Error(`Database insert failed: ${projectError.message}`);
        }

        const duration = Date.now() - startTime;
        console.log(`[Upload] Success in ${duration}ms - Project ID: ${project.id}`);

        return new Response(JSON.stringify({
            success: true,
            url: videoUrl,
            projectId: project.id,
            fileName,
            fileSize: file.size,
            uploadDuration: duration
        }), { 
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });

    } catch (err: any) {
        console.error('[Upload] Error:', err);

        // Attempt cleanup on error
        if (uploadedFilePath) {
            await cleanupStorageFile(uploadedFilePath);
        }

        // Check for timeout
        if (Date.now() - startTime > UPLOAD_TIMEOUT) {
            return new Response(JSON.stringify({
                error: 'Upload timeout',
                message: 'Upload took too long. Please try with a smaller file.'
            }), { 
                status: 408,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify({
            error: 'Upload failed',
            message: err.message || 'An unexpected error occurred'
        }), { 
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
};

// Optional: Cleanup old rate limit entries periodically
setInterval(() => {
    const now = Date.now();
    for (const [userId, limit] of uploadCounts.entries()) {
        if (now > limit.resetAt + 3600000) { // 1 hour after reset
            uploadCounts.delete(userId);
        }
    }
}, 3600000); // Run every hour