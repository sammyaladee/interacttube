<script lang="ts">
  import { overlays } from '$lib/components/overlay/OverlayStore';
  import { selectedVideo } from '$lib/stores/videoStore';

  export let videoElement: HTMLVideoElement | undefined = undefined;

  let recording = false;
  let progress = 0;
  let canvasElement: HTMLCanvasElement;
  let hiddenVideoElement: HTMLVideoElement;
  let mediaRecorder: MediaRecorder | null = null;
  let recordedChunks: Blob[] = [];
  let statusMessage = '';
  let isStopping = false;

  // Image cache to avoid reloading images every frame
  const _imageCache: Record<string, HTMLImageElement> = {};

  async function startRecording() {
    if (!$selectedVideo) {
      alert('Please select a video first');
      return;
    }

    if (!videoElement && !hiddenVideoElement) {
      alert('Video not ready. Please wait and try again.');
      return;
    }

    if ($overlays.length === 0) {
      const confirm = window.confirm('No overlays detected. Export video without overlays?');
      if (!confirm) return;
    }

    recording = true;
    progress = 0;
    recordedChunks = [];
    statusMessage = 'Preparing...';
    isStopping = false;

    try {
      const canvas = canvasElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported');

      // Use the passed video element or the hidden one
      const video = videoElement || hiddenVideoElement;

      // ---------- PATCHED: use the actual rendered video rect (not offsetWidth) ----------
      // This fixes the coordinate mismatch: display space -> video pixel space.
      const rect = video.getBoundingClientRect();
      const displayWidth = rect.width;
      const displayHeight = rect.height;
      // -------------------------------------------------------------------------------

      // Get the actual video dimensions (natural resolution)
      // NOTE: video.videoWidth/Height give the pixel resolution of the media
      const actualWidth = video.videoWidth || 1280;
      const actualHeight = video.videoHeight || 720;

      console.log('Display size:', displayWidth, 'x', displayHeight);
      console.log('Actual video size:', actualWidth, 'x', actualHeight);

      // ---------- PATCHED: compute scale factors based on rendered area ----------
      const scaleX = actualWidth / displayWidth;
      const scaleY = actualHeight / displayHeight;
      console.log('Scale factors:', scaleX, scaleY);
      // -------------------------------------------------------------------------

      // Set canvas size to match actual video resolution
      canvas.width = actualWidth;
      canvas.height = actualHeight;

      // Reset video to start
      video.currentTime = 0;
      await new Promise(resolve => setTimeout(resolve, 100));
      await video.play();

      statusMessage = 'Recording...';

      // Capture canvas stream with fixed framerate
      const stream = canvas.captureStream(30); // 30 FPS
      console.log('Canvas stream created, tracks:', stream.getTracks().length);
      console.log('Stream active:', stream.active);
      console.log('Video track settings:', stream.getVideoTracks()[0]?.getSettings());

      // Try to add audio from video
      try {
        // Create an AudioContext to capture audio
        const audioContext = new AudioContext();
        const source = audioContext.createMediaElementSource(video);
        const destination = audioContext.createMediaStreamDestination();
        source.connect(destination);
        source.connect(audioContext.destination); // Also play audio

        const audioTracks = destination.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          audioTracks.forEach(track => stream.addTrack(track));
          console.log('Audio captured via AudioContext');
        }
      } catch (e) {
        console.warn('Could not capture audio:', e);
      }

      console.log('Final stream tracks:', stream.getTracks().length);

      const duration = video.duration;
      let animationId;
      let frameCount = 0;
      let lastLogTime = Date.now();

      // Store scale factors for overlay transformation (pass these into drawOverlay)
      const overlayScaleX = scaleX;
      const overlayScaleY = scaleY;

      // Render loop with continuous drawing
      const render = () => {
        if (!recording || isStopping) {
          if (animationId) cancelAnimationFrame(animationId);
          return;
        }

        const currentTime = video.currentTime;
        frameCount++;

        // Log FPS every second
        const now = Date.now();
        if (now - lastLogTime > 1000) {
          console.log('Rendering at ~' + frameCount + ' FPS, video time:', currentTime.toFixed(2));
          frameCount = 0;
          lastLogTime = now;
        }

        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw video frame sized to the canvas (actual pixels)
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Draw overlays at current time (transform from display coords -> canvas coords)
        $overlays.forEach(overlay => {
          if (currentTime >= overlay.startTime && currentTime <= overlay.endTime) {
            try {
              drawOverlay(ctx, overlay, canvas.width, canvas.height, overlayScaleX, overlayScaleY);
            } catch (e) {
              console.error('Error drawing overlay:', overlay.type, e);
            }
          }
        });

        // Update progress
        progress = Math.min(99, Math.round((currentTime / duration) * 100));

        // Check if video has ended or reached the end
        if (video.ended || currentTime >= duration - 0.1) {
          progress = 100;
          console.log('Video ended, stopping recording...');
          stopRecording();
          return;
        }

        // Continue rendering
        animationId = requestAnimationFrame(render);
      };

      // Also listen for video ended event as backup
      video.onended = () => {
        if (recording && !isStopping) {
          console.log('Video ended event fired');
          progress = 100;
          stopRecording();
        }
      };

      // Start render loop FIRST to populate canvas
      console.log('Starting render loop...');
      console.log('Current overlays:', JSON.stringify($overlays.map(o => ({
        type: o.type,
        x: o.x,
        y: o.y,
        startTime: o.startTime,
        endTime: o.endTime,
        content: o.content || o.text
      }))));

      animationId = requestAnimationFrame(render);

      // Wait for a few frames to be drawn
      await new Promise(resolve => setTimeout(resolve, 300));

      // NOW set up and start MediaRecorder
      let options;
      const codecs = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4'
      ];

      // Find first supported codec
      const supportedCodec = codecs.find(codec => MediaRecorder.isTypeSupported(codec));

      if (!supportedCodec) {
        throw new Error('No supported video codec found in your browser');
      }

      console.log('Using codec:', supportedCodec);

      // Try different bitrates - some browsers are picky
      const bitrate = 2500000; // 2.5 Mbps
      console.log('Using bitrate:', bitrate);

      options = { 
        mimeType: supportedCodec, 
        videoBitsPerSecond: bitrate
      };

      mediaRecorder = new MediaRecorder(stream, options);
      console.log('MediaRecorder created, mimeType:', mediaRecorder.mimeType);

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunks.push(event.data);
          console.log('Data chunk received:', event.data.size, 'bytes');
        }
      };

      mediaRecorder.onstop = () => {
        console.log('MediaRecorder stopped. Total chunks:', recordedChunks.length);
        statusMessage = 'Processing...';

        const mimeType = mediaRecorder?.mimeType || 'video/webm';
        console.log('Creating blob with mimeType:', mimeType);

        const blob = new Blob(recordedChunks, { type: mimeType });
        console.log('Blob created, size:', blob.size, 'bytes');

        if (blob.size === 0) {
          alert('❌ Recording failed: No data captured');
          recording = false;
          statusMessage = '';
          progress = 0;
          isStopping = false;
          return;
        }

        downloadVideo(blob, mimeType);
        recording = false;
        statusMessage = '';
        progress = 0;
        isStopping = false;
      };

      mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        alert('Recording error occurred');
        recording = false;
        statusMessage = '';
        progress = 0;
        isStopping = false;
      };

      console.log('Starting MediaRecorder...');
      mediaRecorder.start(1000); // Collect data every 1000ms (1 second chunks)
      console.log('MediaRecorder started, state:', mediaRecorder.state);

    } catch (error) {
      console.error('Recording error:', error);
      alert('Failed to start recording: ' + (error instanceof Error ? error.message : 'Unknown error'));
      recording = false;
      statusMessage = '';
      progress = 0;
    }
  }

  function stopRecording() {
    if (isStopping) {
      console.log('Already stopping, ignoring duplicate call');
      return;
    }

    isStopping = true;
    console.log('stopRecording called');
    console.log('Recorded chunks so far:', recordedChunks.length);

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      console.log('Stopping mediaRecorder, state:', mediaRecorder.state);

      // Request any remaining data before stopping
      mediaRecorder.requestData();

      // Use a small timeout to ensure all data is collected
      setTimeout(() => {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
          console.log('MediaRecorder.stop() called');
        }
      }, 100);
    } else {
      console.log('MediaRecorder already inactive or null');
      // Reset state if mediaRecorder isn't active
      recording = false;
      isStopping = false;
      statusMessage = '';
      progress = 0;
    }

    if (videoElement) {
      videoElement.pause();
    }
    if (hiddenVideoElement) {
      hiddenVideoElement.pause();
    }
  }

  /**
   * Draw overlay on the canvas.
   * overlay.x and overlay.y are expected to be coordinates in the displayed video element (CSS pixels).
   * We transform them to the canvas (actual video pixels) by multiplying by scaleX, scaleY.
   */
  function drawOverlay(ctx: CanvasRenderingContext2D, overlay: any, canvasWidth: number, canvasHeight: number, scaleX: number = 1, scaleY: number = 1) {
    ctx.save();

    // Transform overlay coordinates from display space to video pixel space:
    // overlay.x/y are CSS/display pixels measured against the rendered video element.
    // Multiply by scaleX/scaleY to map into actual video pixel coordinates (canvas).
    let x = (overlay.x ?? 0) * scaleX;
    let y = (overlay.y ?? 0) * scaleY;

    // Scale dimensions too
    let width = (overlay.width ?? 200) * scaleX;
    let height = (overlay.height ?? 150) * scaleY;

    // Scale font using average scale so it stays proportional
    let fontSize = (overlay.fontSize ?? 24) * ((scaleX + scaleY) / 2);

    // Soft padding so text backgrounds don't touch edges
    const padding = Math.max(8, Math.round(8 * ((scaleX + scaleY) / 2)));

    // Soft clamp: keep overlays visible on canvas but allow intentionally placed off-video overlays
    // We only clamp if overlay would be entirely out of bounds — otherwise keep as placed.
    const right = x + Math.max(width, 0);
    const bottom = y + Math.max(height, 0);

    // If overlay is completely off the left/right or top/bottom, nudge it into view slightly
    if (right < 0) x = 0;
    if (bottom < 0) y = 0;
    if (x > canvasWidth) x = Math.max(0, canvasWidth - Math.max(width, 0) - padding);
    if (y > canvasHeight) y = Math.max(0, canvasHeight - Math.max(height, 0) - padding);

    if (overlay.type === 'text') {
      const fontFamily = overlay.fontFamily || 'Arial';
      ctx.font = `${fontSize}px ${fontFamily}`;

      const text = overlay.content || overlay.text || '';
      // measureText is in canvas pixels so it matches our scaled font
      const textMetrics = ctx.measureText(text);
      const textWidth = Math.ceil(textMetrics.width);
      const bgW = textWidth + padding;
      const bgH = Math.ceil(fontSize) + padding;

      // Ensure background does not overflow canvas horizontally
      let bgX = x;
      if (bgX + bgW > canvasWidth) bgX = Math.max(0, canvasWidth - bgW - padding);

      // Ensure background does not overflow vertically
      let bgY = y;
      if (bgY + bgH > canvasHeight) bgY = Math.max(0, canvasHeight - bgH - padding);

      // Draw background
      ctx.fillStyle = overlay.backgroundColor || 'rgba(0,0,0,0.7)';
      ctx.fillRect(bgX, bgY, bgW, bgH);

      // Draw text
      ctx.fillStyle = overlay.textColor || overlay.color || 'white';
      ctx.textBaseline = 'top';
      ctx.fillText(text, bgX + padding / 2, bgY + padding / 2);

      console.log('Drew text overlay:', text, 'at', Math.round(bgX), Math.round(bgY), 'scaled from', overlay.x, overlay.y, 'by', scaleX.toFixed(2), Math.round(fontSize));
    } 
    else if (overlay.type === 'image' && overlay.content) {
      // Use cached image if present
      let img: HTMLImageElement;
      if (_imageCache[overlay.content]) {
        img = _imageCache[overlay.content];
      } else {
        img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = overlay.content;
        _imageCache[overlay.content] = img;
      }

      const drawW = width;
      const drawH = height;

      if (img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, x, y, drawW, drawH);
        // console.log('Drew image overlay at', x, y);
      } else {
        // Draw placeholder
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(x, y, drawW, drawH);
        ctx.fillStyle = '#6b7280';
        ctx.font = `${Math.max(12, fontSize * 0.5)}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Loading...', x + drawW / 2, y + drawH / 2);
      }
    }
    else if (overlay.type === 'button') {
      const text = overlay.content || overlay.text || 'Button';

      // Draw button background with rounded corners
      const corner = 8 * Math.min(scaleX, scaleY);
      ctx.fillStyle = overlay.buttonColor || overlay.backgroundColor || '#3b82f6';
      roundRect(ctx, x, y, width, height, corner);
      ctx.fill();

      // Draw button text
      ctx.fillStyle = overlay.textColor || 'white';
      ctx.font = `bold ${fontSize}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + width / 2, y + height / 2);

      // console.log('Drew button overlay:', text, 'at', x.toFixed(0), y.toFixed(0));
    }
    else if (overlay.type === 'quiz') {
      // Draw quiz container
      ctx.fillStyle = 'white';
      ctx.fillRect(x, y, width, height);

      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2 * Math.min(scaleX, scaleY);
      ctx.strokeRect(x, y, width, height);

      // Draw question
      ctx.fillStyle = '#1f2937';
      ctx.font = `bold ${fontSize}px Arial`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const question = overlay.question || overlay.content || 'Quiz Question';
      ctx.fillText(question, x + 10 * scaleX, y + 10 * scaleY, width - 20 * scaleX);

      // console.log('Drew quiz overlay at', x.toFixed(0), y.toFixed(0));
    }
    else if (overlay.type === 'timer') {
      const text = overlay.content || '00:00';

      // Draw timer background
      ctx.fillStyle = overlay.backgroundColor || '#667eea';
      ctx.fillRect(x, y, width, height);

      ctx.fillStyle = overlay.textColor || 'white';
      ctx.font = `bold ${fontSize}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + width / 2, y + height / 2);

      // console.log('Drew timer overlay at', x.toFixed(0), y.toFixed(0));
    }
    else if (overlay.type === 'hotspot') {
      const size = Math.min(width, height);

      // Draw hotspot circle
      ctx.fillStyle = 'rgba(59, 130, 246, 0.3)';
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2 * Math.min(scaleX, scaleY);
      ctx.beginPath();
      ctx.arc(x + size/2, y + size/2, size/2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Draw icon
      ctx.fillStyle = '#3b82f6';
      ctx.font = `bold ${fontSize}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ℹ️', x + size/2, y + size/2);

      // console.log('Drew hotspot overlay at', x.toFixed(0), y.toFixed(0));
    }

    ctx.restore();
  }

  // small helper for rounded rects
  function roundRect(ctx: CanvasRenderingContext2D, x:number, y:number, w:number, h:number, r:number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function downloadVideo(blob: Blob, mimeType: string) {
    console.log('downloadVideo called with blob size:', blob.size);

    const url = URL.createObjectURL(blob);
    console.log('Blob URL created:', url);

    const a = document.createElement('a');
    a.href = url;

    // Determine file extension based on mimeType
    const extension = mimeType.includes('mp4') ? 'mp4' : 'webm';
    a.download = `interactive-video-${Date.now()}.${extension}`;

    console.log('Triggering download:', a.download);

    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
      URL.revokeObjectURL(url);
      document.body.removeChild(a);
      alert('✅ Video downloaded successfully!');
    }, 100);
  }

  function exportProjectJSON() {
    const projectData = {
      videoUrl: $selectedVideo,
      overlays: $overlays,
      createdAt: new Date().toISOString(),
      version: '1.0'
    };

    const dataStr = JSON.stringify(projectData, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `project-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
      URL.revokeObjectURL(url);
      document.body.removeChild(a);
    }, 100);
  }

  function importProjectJSON() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';

    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const projectData = JSON.parse(text);

        if (!projectData.videoUrl || !projectData.overlays) {
          throw new Error('Invalid project file');
        }

        selectedVideo.set(projectData.videoUrl);
        overlays.set(projectData.overlays);

        alert('✅ Project loaded successfully!');
      } catch (error) {
        alert('❌ Failed to load project: ' + (error instanceof Error ? error.message : 'Unknown error'));
      }
    };

    input.click();
  }

  function cancelRecording() {
    recording = false;
    progress = 0;
    statusMessage = '';
    isStopping = false;
    stopRecording();
  }
</script>

<style>
  .export-container {
    background: white;
    padding: 1.5rem;
    border-radius: 0.5rem;
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    margin-top: 1rem;
  }

  .hidden-elements {
    position: absolute;
    left: -9999px;
    opacity: 0;
    pointer-events: none;
  }

  .export-btn {
    width: 100%;
    padding: 1rem;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    border: none;
    border-radius: 0.5rem;
    font-weight: 600;
    font-size: 1rem;
    cursor: pointer;
    transition: all 0.3s;
    margin-bottom: 1rem;
  }

  .export-btn:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
  }

  .export-btn:disabled {
    background: #9ca3af;
    cursor: not-allowed;
  }

  .cancel-btn {
    width: 100%;
    padding: 0.75rem;
    background: #ef4444;
    color: white;
    border: none;
    border-radius: 0.5rem;
    cursor: pointer;
    font-weight: 600;
    margin-bottom: 1rem;
  }

  .cancel-btn:hover {
    background: #dc2626;
  }

  .progress-bar {
    width: 100%;
    height: 24px;
    background: #e5e7eb;
    border-radius: 12px;
    overflow: hidden;
    margin: 1rem 0;
    position: relative;
  }

  .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
    transition: width 0.3s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    color: white;
    font-weight: 600;
    font-size: 0.875rem;
  }

  .status-message {
    text-align: center;
    color: #6b7280;
    font-size: 0.875rem;
    margin-bottom: 0.5rem;
  }

  .action-btns {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }

  .secondary-btn {
    padding: 0.75rem;
    background: #6366f1;
    color: white;
    border: none;
    border-radius: 0.5rem;
    cursor: pointer;
    font-weight: 500;
    transition: all 0.2s;
  }

  .secondary-btn:hover {
    background: #4f46e5;
    transform: translateY(-1px);
  }

  .info {
    background: #eff6ff;
    padding: 1rem;
    border-radius: 0.5rem;
    border-left: 4px solid #3b82f6;
    margin-bottom: 1rem;
    font-size: 0.875rem;
  }
</style>

<div class="export-container">
  <h3>📹 Export Your Interactive Video</h3>

  <div class="info">
    ℹ️ This will record your video with all overlays burned in. The video will play automatically during export.
  </div>

  {#if !recording}
    <button 
      class="export-btn" 
      on:click={startRecording}
      disabled={!$selectedVideo}
    >
      🎥 Start Recording Video
    </button>
  {:else}
    {#if statusMessage}
      <div class="status-message">{statusMessage}</div>
    {/if}

    <button class="cancel-btn" on:click={cancelRecording}>
      ⏹️ Cancel Recording
    </button>

    <div class="progress-bar">
      <div class="progress-fill" style="width: {progress}%">
        {progress}%
      </div>
    </div>
  {/if}

  <div class="action-btns">
    <button class="secondary-btn" on:click={exportProjectJSON}>
      💾 Save Project
    </button>
    <button class="secondary-btn" on:click={importProjectJSON}>
      📂 Load Project
    </button>
  </div>
</div>

<!-- Hidden elements for recording (used as fallback if videoElement not passed) -->
<div class="hidden-elements">
  <canvas bind:this={canvasElement}></canvas>
  {#if $selectedVideo && !videoElement}
    <video 
      bind:this={hiddenVideoElement} 
      src={$selectedVideo} 
      muted 
      crossorigin="anonymous"
      preload="auto"
    ></video>
  {/if}
</div>
