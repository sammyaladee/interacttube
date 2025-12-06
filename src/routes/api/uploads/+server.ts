import type { RequestHandler } from '@sveltejs/kit';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

// Use process.cwd() to get the project root directory
const uploadDir = path.join(process.cwd(), 'static', 'uploads');

// Ensure upload directory exists
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
    console.log('Created upload directory:', uploadDir);
}

const allowedExtensions = ['.mp4', '.webm', '.ogg'];
const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500MB

export const POST: RequestHandler = async ({ request }) => {
    try {
        const data = await request.formData();
        const file = data.get('file') as File;

        if (!file) {
            return new Response(
                JSON.stringify({ 
                    error: 'No file uploaded',
                    details: 'File field is empty'
                }), 
                { 
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                }
            );
        }

        // Validate file size
        if (file.size > MAX_FILE_SIZE) {
            return new Response(
                JSON.stringify({ 
                    error: 'File too large',
                    details: `File size: ${(file.size / 1024 / 1024).toFixed(1)}MB. Maximum allowed: ${MAX_FILE_SIZE / 1024 / 1024}MB`
                }), 
                { 
                    status: 413,
                    headers: { 'Content-Type': 'application/json' }
                }
            );
        }

        // Validate file extension
        const fileExt = path.extname(file.name).toLowerCase();
        if (!allowedExtensions.includes(fileExt)) {
            return new Response(
                JSON.stringify({ 
                    error: 'Invalid file type',
                    details: `File extension: ${fileExt}. Allowed: ${allowedExtensions.join(', ')}`
                }), 
                { 
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                }
            );
        }

        // Generate unique filename
        const fileName = `${uuidv4()}${fileExt}`;
        const filePath = path.join(uploadDir, fileName);

        // Convert file to buffer and save
        const buffer = Buffer.from(await file.arrayBuffer());
        fs.writeFileSync(filePath, buffer);

        console.log(`File uploaded successfully: ${fileName} (${(file.size / 1024 / 1024).toFixed(1)}MB)`);

        return new Response(
            JSON.stringify({ 
                url: `/uploads/${fileName}`,
                size: (file.size / 1024 / 1024).toFixed(1),
                filename: fileName
            }), 
            {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            }
        );
    } catch (err) {
        console.error('Upload error:', err);
        
        const errorMessage = err instanceof Error ? err.message : 'Unknown error';
        const errorStack = err instanceof Error ? err.stack : '';
        
        return new Response(
            JSON.stringify({ 
                error: 'Upload failed',
                details: errorMessage,
                stack: process.env.NODE_ENV === 'development' ? errorStack : undefined
            }), 
            { 
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            }
        );
    }
};