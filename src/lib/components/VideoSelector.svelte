<script lang="ts">
  import { selectedVideo } from '$lib/stores/videoStore';
  import { supabase } from '$lib/supabaseClient';

  let file: File | null = null;
  let youtubeUrl = '';
  let uploading = false;
  let downloading = false;
  let selectedQuality: '360' | '480' | '720' | '1080' = '720';
  let downloadProgress = '';
  let downloadStage = '';
  let uploadProgress = '';
  let uploadError = '';
  let uploadPercentage = 0;

  const allowedTypes = ['.mp4', '.webm', '.ogg'];
  const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500MB

  function extractYouTubeId(url: string): string | null {
    // Trim whitespace
    url = url.trim();
    
    // More comprehensive patterns to handle various YouTube URL formats
    // Updated to handle query parameters after the video ID
    const patterns = [
      /(?:youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})(?:[&?]|$)/,
      /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})(?:[?&]|$)/,
      /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})(?:[?&]|$)/,
      /(?:youtube\.com\/v\/)([a-zA-Z0-9_-]{11})(?:[?&]|$)/,
      /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})(?:[?&]|$)/,
    ];
    
    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match && match[1]) {
        console.log('Extracted YouTube ID:', match[1]);
        return match[1];
      }
    }
    
    // If no pattern matched but the input looks like a video ID (11 chars)
    if (/^[a-zA-Z0-9_-]{11}$/.test(url)) {
      console.log('Input appears to be a video ID:', url);
      return url;
    }
    
    console.log('Could not extract YouTube ID from:', url);
    return null;
  }

  async function uploadVideo() {
    if (!file) return;

    console.log('=== UPLOAD START ===');
    uploadError = '';
    uploadProgress = '';
    uploadPercentage = 0;

    const fileExt = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!allowedTypes.includes(fileExt)) {
      uploadError = 'Unsupported video format. Allowed: .mp4, .webm, .ogg';
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      uploadError = `File too large (${(file.size / 1024 / 1024).toFixed(1)}MB). Maximum: ${MAX_FILE_SIZE / 1024 / 1024}MB`;
      return;
    }

    uploading = true;
    uploadProgress = `Uploading ${file.name}...`;

    let token: string | undefined;
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError || !session) {
        uploadError = 'Authentication required. Please log in first.';
        uploading = false;
        return;
      }
      
      token = session.access_token;
    } catch (err) {
      console.error('Session error:', err);
      uploadError = 'Authentication error. Please try logging in again.';
      uploading = false;
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    try {
      const xhr = new XMLHttpRequest();
      
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          uploadPercentage = Math.round((e.loaded / e.total) * 100);
          uploadProgress = `Uploading: ${uploadPercentage}%`;
        }
      });

      const uploadPromise = new Promise((resolve, reject) => {
        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch (e) {
              reject(new Error('Invalid JSON response'));
            }
          } else {
            try {
              reject(JSON.parse(xhr.responseText));
            } catch (e) {
              reject({ error: `Server error: ${xhr.status}` });
            }
          }
        });

        xhr.addEventListener('error', () => {
          reject({ error: 'Network error', details: 'Failed to connect to server' });
        });

        xhr.addEventListener('timeout', () => {
          reject({ error: 'Upload timeout' });
        });
      });

      xhr.timeout = 600000;
      xhr.open('POST', '/api/uploads');
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.send(formData);

      const data = await uploadPromise;
      console.log('Upload success:', data);
      
      // Set the video URL in the store (will auto-save to localStorage)
      selectedVideo.set(data.url);
      
      // Dispatch event so parent can reload projects
      window.dispatchEvent(new CustomEvent('projectUploaded', { 
        detail: { url: data.url, projectId: data.projectId } 
      }));
      
      uploadProgress = '✓ Upload successful!';
      uploadPercentage = 100;
      
      setTimeout(() => {
        uploadProgress = '';
        uploadPercentage = 0;
        file = null;
      }, 3000);
      
    } catch (err: any) {
      console.error('Upload error:', err);
      
      if (err.error) {
        uploadError = `${err.error}${err.details ? '\n\n' + err.details : ''}`;
      } else if (err instanceof Error) {
        uploadError = `Error: ${err.message}`;
      } else {
        uploadError = 'Upload failed with unknown error';
      }
      
      uploadPercentage = 0;
    } finally {
      uploading = false;
      console.log('=== UPLOAD END ===');
    }
  }

  async function downloadYoutubeVideo() {
    if (!youtubeUrl) {
      alert('Please enter a YouTube URL');
      return;
    }

    const videoId = extractYouTubeId(youtubeUrl);
    
    console.log('YouTube URL:', youtubeUrl);
    console.log('Extracted video ID:', videoId);
    
    if (!videoId) {
      alert('Invalid YouTube URL. Please paste a valid YouTube link like:\nhttps://www.youtube.com/watch?v=VIDEO_ID\nor\nhttps://youtu.be/VIDEO_ID');
      return;
    }

    console.log('Starting download for video ID:', videoId);

    downloading = true;
    downloadProgress = 'Connecting...';
    downloadStage = 'starting';

    try {
      // Backend expects: youtubeUrl, quality, saveType
      const requestBody = { 
        youtubeUrl: youtubeUrl,  // Full YouTube URL
        quality: selectedQuality,
        saveType: 'supabase'  // or 'local' depending on your preference
      };
      console.log('Sending request with body:', requestBody);
      
      const res = await fetch('/api/download-youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      console.log('Response status:', res.status);
      console.log('Response ok:', res.ok);

      if (!res.ok) {
        const errorText = await res.text();
        console.error('Error response:', errorText);
        
        let errorData;
        try {
          errorData = JSON.parse(errorText);
        } catch (e) {
          errorData = { error: errorText };
        }
        
        alert(`Download failed (${res.status}): ${errorData.error || errorText}`);
        downloading = false;
        downloadProgress = '';
        downloadStage = '';
        return;
      }

      // Backend returns direct JSON response, not SSE
      const data = await res.json();
      console.log('Download success:', data);
      
      downloadStage = 'complete';
      downloadProgress = '✓ Download complete!';
      
      // Set the video URL from response
      selectedVideo.set(data.url);
      window.dispatchEvent(new CustomEvent('projectUploaded'));
      
      setTimeout(() => {
        downloadProgress = '';
        downloadStage = '';
        youtubeUrl = '';
      }, 3000);

    } catch (err) {
      console.error('Download error:', err);
      alert('Network error: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      downloading = false;
    }
  }

  function handleFileChange(e: Event) {
    const target = e.target as HTMLInputElement;
    file = target.files?.[0] || null;
    uploadError = '';
    uploadProgress = '';
    uploadPercentage = 0;
  }
</script>

<style>
  .container {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    max-width: 500px;
    margin: auto;
  }

  button {
    padding: 0.5rem 1rem;
    background-color: #1d4ed8;
    color: white;
    border: none;
    border-radius: 0.25rem;
    cursor: pointer;
  }

  button:disabled {
    background-color: #94a3b8;
    cursor: not-allowed;
  }

  video {
    max-width: 100%;
    border-radius: 6px;
    margin-top: 0.5rem;
  }

  hr {
    margin: 1rem 0;
  }

  .error {
    padding: 0.75rem;
    background-color: #fee2e2;
    border-left: 4px solid #ef4444;
    border-radius: 0.25rem;
    font-size: 0.875rem;
    white-space: pre-wrap;
  }

  .info {
    padding: 0.75rem;
    background-color: #dbeafe;
    border-left: 4px solid #3b82f6;
    border-radius: 0.25rem;
    font-size: 0.875rem;
  }

  .quality-selector {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .quality-btn {
    padding: 0.5rem 1rem;
    background-color: #e5e7eb;
    color: #1f2937;
    border: 2px solid transparent;
    border-radius: 0.25rem;
    cursor: pointer;
    font-size: 0.875rem;
  }

  .quality-btn.active {
    background-color: #3b82f6;
    color: white;
    border-color: #2563eb;
  }

  .progress {
    padding: 0.75rem;
    background-color: #d1fae5;
    border-radius: 0.25rem;
    font-size: 0.875rem;
    color: #065f46;
  }

  .progress.downloading {
    background-color: #dbeafe;
    color: #1e40af;
  }

  .progress.uploading {
    background-color: #fef3c7;
    color: #92400e;
  }

  .progress-bar {
    margin-top: 0.5rem;
    height: 8px;
    background-color: #e5e7eb;
    border-radius: 4px;
    overflow: hidden;
  }

  .progress-bar-fill {
    height: 100%;
    background-color: #3b82f6;
    transition: width 0.3s ease;
  }

  .file-info {
    font-size: 0.875rem;
    color: #6b7280;
    margin-top: -0.5rem;
  }

  .spinner {
    display: inline-block;
    width: 14px;
    height: 14px;
    border: 2px solid rgba(0, 0, 0, 0.1);
    border-radius: 50%;
    border-top-color: #3b82f6;
    animation: spin 0.8s linear infinite;
    margin-right: 0.5rem;
    vertical-align: middle;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }
</style>

<div class="container">
  <h3>Select Video for Editor</h3>

  <div class="info">
    💡 Lower quality = faster download. 720p recommended for editing.
  </div>

  <input type="file" accept="video/*" on:change={handleFileChange} />
  
  {#if file}
    <div class="file-info">
      Selected: {file.name} ({(file.size / 1024 / 1024).toFixed(1)}MB)
    </div>
  {/if}

  <button on:click={uploadVideo} disabled={uploading || !file}>
    {uploading ? 'Uploading...' : 'Upload Video'}
  </button>

  {#if uploadProgress}
    <div class="progress">
      {uploadProgress}
      {#if uploadPercentage > 0 && uploadPercentage < 100}
        <div class="progress-bar">
          <div class="progress-bar-fill" style="width: {uploadPercentage}%"></div>
        </div>
      {/if}
    </div>
  {/if}

  {#if uploadError}
    <div class="error">{uploadError}</div>
  {/if}

  <hr />

  <input type="text" placeholder="Paste YouTube URL here" bind:value={youtubeUrl} />

  <div>
    <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">
      Select Quality (lower = faster):
    </label>
    <div class="quality-selector">
      <button class="quality-btn" class:active={selectedQuality === '360'} 
        on:click={() => selectedQuality = '360'} type="button">
        360p (Fast)
      </button>
      <button class="quality-btn" class:active={selectedQuality === '480'}
        on:click={() => selectedQuality = '480'} type="button">
        480p
      </button>
      <button class="quality-btn" class:active={selectedQuality === '720'}
        on:click={() => selectedQuality = '720'} type="button">
        720p (Recommended)
      </button>
      <button class="quality-btn" class:active={selectedQuality === '1080'}
        on:click={() => selectedQuality = '1080'} type="button">
        1080p (Slower)
      </button>
    </div>
  </div>

  <button on:click={downloadYoutubeVideo} disabled={downloading || !youtubeUrl}>
    {downloading ? 'Downloading...' : `Download YouTube Video (${selectedQuality}p)`}
  </button>

  {#if downloadProgress}
    <div class="progress" class:downloading={downloadStage === 'downloading'} 
      class:uploading={downloadStage === 'uploading'}>
      <span class="spinner"></span>
      {downloadProgress}
    </div>
  {/if}

  <hr />

  {#if $selectedVideo}
    <video src={$selectedVideo} controls playsinline muted preload="metadata"></video>
  {/if}
</div>