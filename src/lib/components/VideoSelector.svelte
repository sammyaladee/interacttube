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

  async function uploadVideo() {
    if (!file) return;

    console.log('=== UPLOAD DEBUG START ===');
    console.log('File details:', {
      name: file.name,
      size: file.size,
      type: file.type,
      lastModified: file.lastModified
    });

    uploadError = '';
    uploadProgress = '';
    uploadPercentage = 0;

    // Validate file extension
    const fileExt = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    console.log('File extension:', fileExt);
    if (!allowedTypes.includes(fileExt)) {
      uploadError = 'Unsupported video format. Allowed: .mp4, .webm, .ogg';
      console.log('Validation failed: unsupported format');
      return;
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      uploadError = `File too large (${(file.size / 1024 / 1024).toFixed(1)}MB). Maximum size: ${MAX_FILE_SIZE / 1024 / 1024}MB`;
      console.log('Validation failed: file too large');
      return;
    }

    uploading = true;
    uploadProgress = `Uploading ${file.name} (${(file.size / 1024 / 1024).toFixed(1)}MB)...`;

    // Get auth token from Supabase session
    let token: string | undefined;
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      console.log('Session check:', { hasSession: !!session, error: sessionError });
      
      if (sessionError || !session) {
        uploadError = 'Authentication required. Please log in first.';
        uploading = false;
        console.log('No valid session found');
        return;
      }
      
      token = session.access_token;
      console.log('Auth token retrieved from session');
    } catch (err) {
      console.error('Failed to get session:', err);
      uploadError = 'Authentication error. Please try logging in again.';
      uploading = false;
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    console.log('FormData created, file appended');

    try {
      const xhr = new XMLHttpRequest();
      console.log('XMLHttpRequest created');
      
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          uploadPercentage = Math.round((e.loaded / e.total) * 100);
          uploadProgress = `Uploading: ${uploadPercentage}% (${(e.loaded / 1024 / 1024).toFixed(1)}MB / ${(e.total / 1024 / 1024).toFixed(1)}MB)`;
          console.log('Upload progress:', uploadPercentage + '%', `(${e.loaded}/${e.total} bytes)`);
        }
      });

      const uploadPromise = new Promise((resolve, reject) => {
        xhr.addEventListener('load', () => {
          console.log('XHR load event fired');
          console.log('Status:', xhr.status);
          console.log('Status Text:', xhr.statusText);
          console.log('Response Text (first 500 chars):', xhr.responseText?.substring(0, 500));
          console.log('Response Headers:', xhr.getAllResponseHeaders());
          
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const parsed = JSON.parse(xhr.responseText);
              console.log('Successfully parsed response:', parsed);
              resolve(parsed);
            } catch (e) {
              console.error('Failed to parse JSON response:', e);
              console.log('Raw response:', xhr.responseText);
              reject(new Error('Invalid JSON response'));
            }
          } else {
            console.error('Server returned error status:', xhr.status);
            try {
              const error = JSON.parse(xhr.responseText);
              console.log('Parsed error response:', error);
              reject(error);
            } catch (e) {
              console.error('Failed to parse error response:', e);
              reject({ error: `Server error: ${xhr.status}`, details: xhr.responseText });
            }
          }
        });

        xhr.addEventListener('error', (e) => {
          console.error('XHR error event fired:', e);
          console.log('XHR readyState:', xhr.readyState);
          console.log('XHR status:', xhr.status);
          console.log('XHR statusText:', xhr.statusText);
          reject({ error: 'Network error', details: 'Failed to connect to server. Check if dev server is running.' });
        });

        xhr.addEventListener('timeout', () => {
          console.error('XHR timeout event fired');
          console.log('Timeout was set to:', xhr.timeout, 'ms');
          reject({ error: 'Upload timeout', details: 'The upload took too long. Try a smaller file or check your connection.' });
        });

        xhr.addEventListener('abort', () => {
          console.error('XHR abort event fired');
          reject({ error: 'Upload cancelled', details: 'The upload was cancelled.' });
        });

        xhr.addEventListener('loadstart', () => {
          console.log('XHR loadstart event - upload beginning');
        });

        xhr.addEventListener('loadend', () => {
          console.log('XHR loadend event - upload ended (success or failure)');
        });
      });

      xhr.timeout = 600000;
      console.log('Timeout set to:', xhr.timeout, 'ms (10 minutes)');
      console.log('Opening POST request to: /api/uploads');
      xhr.open('POST', '/api/uploads');
      
      // Add Authorization header with token
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      console.log('Authorization header set');
      
      console.log('Request opened, sending FormData...');
      xhr.send(formData);
      console.log('FormData sent, waiting for response...');

      const data = await uploadPromise;
      console.log('Upload promise resolved with data:', data);
      
      selectedVideo.set(data.url);
      uploadProgress = 'Upload successful!';
      uploadPercentage = 100;
      console.log('Video URL set in store:', data.url);
      
      setTimeout(() => {
        uploadProgress = '';
        uploadPercentage = 0;
        file = null;
        console.log('UI reset after successful upload');
      }, 3000);
      
    } catch (err: any) {
      console.error('=== UPLOAD ERROR CAUGHT ===');
      console.error('Error object:', err);
      console.error('Error type:', typeof err);
      console.error('Error constructor:', err?.constructor?.name);
      console.error('Error keys:', Object.keys(err || {}));
      
      if (err.error) {
        uploadError = `${err.error}${err.details ? '\n\n' + err.details : ''}`;
        console.log('Displaying structured error:', uploadError);
      } else if (err instanceof Error) {
        uploadError = `Error: ${err.message}`;
        console.log('Displaying Error instance:', uploadError);
      } else {
        uploadError = 'Upload failed with unknown error';
        console.log('Displaying generic error');
      }
      
      uploadPercentage = 0;
    } finally {
      uploading = false;
      console.log('=== UPLOAD DEBUG END ===');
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
    downloadProgress = 'Connecting...';
    downloadStage = 'starting';

    try {
      const res = await fetch('/api/download-youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          videoId: match[1],
          quality: selectedQuality 
        })
      });

      if (!res.ok) {
        const data = await res.json();
        alert(`Download failed: ${data.error}\n\nDetails: ${data.details || 'No additional details'}`);
        downloading = false;
        return;
      }

      // Read the SSE stream
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error('No response body');
      }

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              downloadStage = data.stage;
              downloadProgress = data.message;

              if (data.stage === 'complete') {
                selectedVideo.set(data.url);
                setTimeout(() => {
                  downloadProgress = '';
                  downloadStage = '';
                }, 3000);
              } else if (data.stage === 'error') {
                alert(`Error: ${data.message}\n${data.error || ''}`);
              }
            } catch (e) {
              console.error('Failed to parse SSE data:', e);
            }
          }
        }
      }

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
    padding: 0.75rem;
    background-color: #d1fae5;
    border-radius: 0.25rem;
    font-size: 0.875rem;
    color: #065f46;
    position: relative;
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
    <div class="progress" class:downloading={downloadStage === 'downloading'} class:uploading={downloadStage === 'uploading'}>
      <span class="spinner"></span>
      {downloadProgress}
    </div>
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