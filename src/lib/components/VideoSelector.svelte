<script lang="ts">
  import { selectedVideo } from '$lib/stores/videoStore';

  let file: File | null = null;
  let youtubeUrl = '';
  let uploading = false;
  let downloading = false;
  let selectedQuality: '360' | '480' | '720' | '1080' = '720';
  let downloadProgress = '';
  let uploadProgress = '';
  let uploadError = '';
  let uploadPercentage = 0;

  const allowedTypes = ['.mp4', '.webm', '.ogg'];
  const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500MB

  async function uploadVideo() {
    if (!file) return;

    uploadError = '';
    uploadProgress = '';
    uploadPercentage = 0;

    // Validate file extension
    const fileExt = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!allowedTypes.includes(fileExt)) {
      uploadError = 'Unsupported video format. Allowed: .mp4, .webm, .ogg';
      return;
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      uploadError = `File too large (${(file.size / 1024 / 1024).toFixed(1)}MB). Maximum size: ${MAX_FILE_SIZE / 1024 / 1024}MB`;
      return;
    }

    uploading = true;
    uploadProgress = `Uploading ${file.name} (${(file.size / 1024 / 1024).toFixed(1)}MB)...`;

    const formData = new FormData();
    formData.append('file', file);

    try {
      // Use XMLHttpRequest for progress tracking
      const xhr = new XMLHttpRequest();
      
      // Track upload progress
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          uploadPercentage = Math.round((e.loaded / e.total) * 100);
          uploadProgress = `Uploading: ${uploadPercentage}% (${(e.loaded / 1024 / 1024).toFixed(1)}MB / ${(e.total / 1024 / 1024).toFixed(1)}MB)`;
        }
      });

      // Handle completion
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
              const error = JSON.parse(xhr.responseText);
              reject(error);
            } catch (e) {
              reject({ error: `Server error: ${xhr.status}`, details: xhr.responseText });
            }
          }
        });

        xhr.addEventListener('error', () => {
          reject({ error: 'Network error', details: 'Failed to connect to server. Check if dev server is running.' });
        });

        xhr.addEventListener('timeout', () => {
          reject({ error: 'Upload timeout', details: 'The upload took too long. Try a smaller file or check your connection.' });
        });

        xhr.addEventListener('abort', () => {
          reject({ error: 'Upload cancelled', details: 'The upload was cancelled.' });
        });
      });

      // Set a longer timeout for large files (10 minutes)
      xhr.timeout = 600000;
      
      xhr.open('POST', '/api/uploads');
      xhr.send(formData);

      const data = await uploadPromise;
      
      selectedVideo.set(data.url);
      uploadProgress = 'Upload successful!';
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
    }
  }

  async function downloadYoutubeVideo() {
    if (!youtubeUrl) return;

    const regex =
      /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
    const match = youtubeUrl.match(regex);

    if (!match) {
      alert('Invalid YouTube URL');
      return;
    }

    downloading = true;
    downloadProgress = 'Starting download...';

    try {
      const res = await fetch('/api/download-youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          videoId: match[1],
          quality: selectedQuality 
        })
      });

      const data = await res.json();

      if (!res.ok) {
        console.error('Server error:', data);
        alert(`Download failed: ${data.error}\n\nDetails: ${data.details || 'No additional details'}`);
        return;
      }

      selectedVideo.set(data.url);
      downloadProgress = `Downloaded successfully! (${data.size}MB at ${data.quality}p)`;
      setTimeout(() => downloadProgress = '', 3000);
    } catch (err) {
      console.error('Network error:', err);
      alert('Network error: Failed to connect to server');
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
    padding: 0.5rem;
    background-color: #d1fae5;
    border-radius: 0.25rem;
    font-size: 0.875rem;
    color: #065f46;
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
</style>

<div class="container">
  <h3>Select Video for Editor</h3>

  <div class="info">
    💡 Lower quality = faster download. 720p recommended for editing.
  </div>

  <!-- Upload from computer -->
  <input
    type="file"
    accept="video/*"
    on:change={handleFileChange}
  />
  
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

  <!-- Download YouTube video -->
  <input
    type="text"
    placeholder="Paste YouTube URL here"
    bind:value={youtubeUrl}
  />

  <div>
    <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">
      Select Quality (lower = faster):
    </label>
    <div class="quality-selector">
      <button
        class="quality-btn"
        class:active={selectedQuality === '360'}
        on:click={() => selectedQuality = '360'}
        type="button"
      >
        360p (Fast)
      </button>
      <button
        class="quality-btn"
        class:active={selectedQuality === '480'}
        on:click={() => selectedQuality = '480'}
        type="button"
      >
        480p
      </button>
      <button
        class="quality-btn"
        class:active={selectedQuality === '720'}
        on:click={() => selectedQuality = '720'}
        type="button"
      >
        720p (Recommended)
      </button>
      <button
        class="quality-btn"
        class:active={selectedQuality === '1080'}
        on:click={() => selectedQuality = '1080'}
        type="button"
      >
        1080p (Slower)
      </button>
    </div>
  </div>

  <button on:click={downloadYoutubeVideo} disabled={downloading || !youtubeUrl}>
    {downloading ? 'Downloading...' : `Download YouTube Video (${selectedQuality}p)`}
  </button>

  {#if downloadProgress}
    <div class="progress">{downloadProgress}</div>
  {/if}

  <hr />

  <!-- Preview -->
  {#if $selectedVideo}
    <video
      src={$selectedVideo}
      controls
      playsinline
      muted
      preload="metadata"
    ></video>
  {/if}
</div>