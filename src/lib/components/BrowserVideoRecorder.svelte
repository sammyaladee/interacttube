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

      const video = videoElement || hiddenVideoElement;

      // Get actual video dimensions (intrinsic size)
      const actualWidth = video.videoWidth || 1280;
      const actualHeight = video.videoHeight || 720;

      // CRITICAL FIX: Get the RENDERED video dimensions accounting for aspect ratio
      const videoRect = video.getBoundingClientRect();
      const containerWidth = videoRect.width;
      const containerHeight = videoRect.height;

      // Calculate the aspect ratios
      const videoAspectRatio = actualWidth / actualHeight;
      const containerAspectRatio = containerWidth / containerHeight;

      let displayWidth: number;
      let displayHeight: number;
      let offsetX = 0;
      let offsetY = 0;

      if (containerAspectRatio > videoAspectRatio) {
        displayHeight = containerHeight;
        displayWidth = displayHeight * videoAspectRatio;
        offsetX = (containerWidth - displayWidth) / 2;
      } else {
        displayWidth = containerWidth;
        displayHeight = displayWidth / videoAspectRatio;
        offsetY = (containerHeight - displayHeight) / 2;
      }

      console.log('=== Video Dimension Analysis ===');
      console.log('Container size:', containerWidth, 'x', containerHeight);
      console.log('Actual video size:', actualWidth, 'x', actualHeight);
      console.log('Rendered video size:', displayWidth, 'x', displayHeight);
      console.log('Letterbox offset:', offsetX, offsetY);

      // Calculate scale factors from RENDERED video dimensions to actual pixels
      const scaleX = actualWidth / displayWidth;
      const scaleY = actualHeight / displayHeight;
      console.log('Scale factors:', scaleX, scaleY);

      // Set canvas size to match actual video resolution
      canvas.width = actualWidth;
      canvas.height = actualHeight;

      // Reset video to start
      video.currentTime = 0;
      await new Promise(resolve => setTimeout(resolve, 100));
      await video.play();

      statusMessage = 'Recording...';

      // Capture canvas stream with fixed framerate
      const stream = canvas.captureStream(30);
      console.log('Canvas stream created');

      // Try to add audio from video
      try {
        const audioContext = new AudioContext();
        const source = audioContext.createMediaElementSource(video);
        const destination = audioContext.createMediaStreamDestination();
        source.connect(destination);
        source.connect(audioContext.destination);

        const audioTracks = destination.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          audioTracks.forEach(track => stream.addTrack(track));
          console.log('Audio captured');
        }
      } catch (e) {
        console.warn('Could not capture audio:', e);
      }

      const duration = video.duration;
      let animationId;
      let frameCount = 0;
      let lastLogTime = Date.now();

      // Render loop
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
          console.log('Rendering at ~' + frameCount + ' FPS, time:', currentTime.toFixed(2));
          frameCount = 0;
          lastLogTime = now;
        }

        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw video frame
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Draw overlays at current time
        $overlays.forEach(overlay => {
          if (currentTime >= overlay.startTime && currentTime <= overlay.endTime) {
            try {
              drawOverlay(ctx, overlay, canvas.width, canvas.height, scaleX, scaleY, offsetX, offsetY);
            } catch (e) {
              console.error('Error drawing overlay:', overlay.type, e);
            }
          }
        });

        // Update progress
        progress = Math.min(99, Math.round((currentTime / duration) * 100));

        // Check if video has ended
        if (video.ended || currentTime >= duration - 0.1) {
          progress = 100;
          console.log('Video ended, stopping recording...');
          stopRecording();
          return;
        }

        animationId = requestAnimationFrame(render);
      };

      video.onended = () => {
        if (recording && !isStopping) {
          console.log('Video ended event fired');
          progress = 100;
          stopRecording();
        }
      };

      console.log('Starting render loop...');
      animationId = requestAnimationFrame(render);

      // Wait for frames to render
      await new Promise(resolve => setTimeout(resolve, 300));

      // Set up MediaRecorder
      const codecs = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4'
      ];

      const supportedCodec = codecs.find(codec => MediaRecorder.isTypeSupported(codec));
      if (!supportedCodec) {
        throw new Error('No supported video codec found');
      }

      console.log('Using codec:', supportedCodec);

      const options = { 
        mimeType: supportedCodec, 
        videoBitsPerSecond: 2500000
      };

      mediaRecorder = new MediaRecorder(stream, options);

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunks.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        console.log('MediaRecorder stopped. Chunks:', recordedChunks.length);
        statusMessage = 'Processing...';

        const mimeType = mediaRecorder?.mimeType || 'video/webm';
        const blob = new Blob(recordedChunks, { type: mimeType });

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

      mediaRecorder.start(1000);
      console.log('MediaRecorder started');

    } catch (error) {
      console.error('Recording error:', error);
      alert('Failed to start recording: ' + (error instanceof Error ? error.message : 'Unknown error'));
      recording = false;
      statusMessage = '';
      progress = 0;
    }
  }

  function stopRecording() {
    if (isStopping) return;
    isStopping = true;

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.requestData();
      setTimeout(() => {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        }
      }, 100);
    } else {
      recording = false;
      isStopping = false;
      statusMessage = '';
      progress = 0;
    }

    if (videoElement) videoElement.pause();
    if (hiddenVideoElement) hiddenVideoElement.pause();
  }

  function drawOverlay(
    ctx: CanvasRenderingContext2D, 
    overlay: any, 
    canvasWidth: number, 
    canvasHeight: number, 
    scaleX: number, 
    scaleY: number,
    offsetX: number,
    offsetY: number
  ) {
    ctx.save();

    let x = ((overlay.x ?? 0) - offsetX) * scaleX;
    let y = ((overlay.y ?? 0) - offsetY) * scaleY;

    let width = (overlay.width ?? 200) * scaleX;
    let height = (overlay.height ?? 150) * scaleY;
    let fontSize = (overlay.fontSize ?? 24) * ((scaleX + scaleY) / 2);

    const padding = Math.max(8, Math.round(8 * ((scaleX + scaleY) / 2)));

    x = Math.max(0, Math.min(x, canvasWidth - width));
    y = Math.max(0, Math.min(y, canvasHeight - height));

    if (overlay.type === 'text') {
      const fontFamily = overlay.fontFamily || 'Arial';
      ctx.font = `${fontSize}px ${fontFamily}`;

      const text = overlay.content || overlay.text || '';
      const textMetrics = ctx.measureText(text);
      const textWidth = Math.ceil(textMetrics.width);
      const bgW = textWidth + padding;
      const bgH = Math.ceil(fontSize) + padding;

      let bgX = Math.max(0, Math.min(x, canvasWidth - bgW));
      let bgY = Math.max(0, Math.min(y, canvasHeight - bgH));

      ctx.fillStyle = overlay.backgroundColor || 'rgba(0,0,0,0.7)';
      ctx.fillRect(bgX, bgY, bgW, bgH);

      ctx.fillStyle = overlay.textColor || overlay.color || 'white';
      ctx.textBaseline = 'top';
      ctx.fillText(text, bgX + padding / 2, bgY + padding / 2);
    } 
    else if (overlay.type === 'image' && overlay.content) {
      let img: HTMLImageElement;
      if (_imageCache[overlay.content]) {
        img = _imageCache[overlay.content];
      } else {
        img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = overlay.content;
        _imageCache[overlay.content] = img;
      }

      if (img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, x, y, width, height);
      } else {
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(x, y, width, height);
        ctx.fillStyle = '#6b7280';
        ctx.font = `${Math.max(12, fontSize * 0.5)}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Loading...', x + width / 2, y + height / 2);
      }
    }
    else if (overlay.type === 'button') {
      const text = overlay.content || overlay.text || 'Button';
      const corner = 8 * Math.min(scaleX, scaleY);
      
      ctx.fillStyle = overlay.buttonColor || overlay.backgroundColor || '#3b82f6';
      roundRect(ctx, x, y, width, height, corner);
      ctx.fill();

      ctx.fillStyle = overlay.textColor || 'white';
      ctx.font = `bold ${fontSize}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + width / 2, y + height / 2);
    }
    else if (overlay.type === 'quiz') {
      ctx.fillStyle = 'white';
      ctx.fillRect(x, y, width, height);

      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2 * Math.min(scaleX, scaleY);
      ctx.strokeRect(x, y, width, height);

      ctx.fillStyle = '#1f2937';
      ctx.font = `bold ${fontSize}px Arial`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const question = overlay.question || overlay.content || 'Quiz Question';
      ctx.fillText(question, x + 10 * scaleX, y + 10 * scaleY, width - 20 * scaleX);
    }
    else if (overlay.type === 'timer') {
      const text = overlay.content || '00:00';
      
      ctx.fillStyle = overlay.backgroundColor || '#667eea';
      ctx.fillRect(x, y, width, height);

      ctx.fillStyle = overlay.textColor || 'white';
      ctx.font = `bold ${fontSize}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + width / 2, y + height / 2);
    }
    else if (overlay.type === 'hotspot') {
      const size = Math.min(width, height);

      ctx.fillStyle = 'rgba(59, 130, 246, 0.3)';
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2 * Math.min(scaleX, scaleY);
      ctx.beginPath();
      ctx.arc(x + size/2, y + size/2, size/2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3b82f6';
      ctx.font = `bold ${fontSize}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ℹ️', x + size/2, y + size/2);
    }

    ctx.restore();
  }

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
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;

    const extension = mimeType.includes('mp4') ? 'mp4' : 'webm';
    a.download = `interactive-video-${Date.now()}.${extension}`;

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
    position: relative;
    background: linear-gradient(135deg, rgba(17, 24, 39, 0.95) 0%, rgba(31, 41, 55, 0.95) 100%);
    backdrop-filter: blur(20px);
    padding: 2rem;
    border-radius: 24px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    margin-top: 1rem;
    overflow: hidden;
  }

  .export-container::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 100%;
    background: radial-gradient(circle at top right, rgba(139, 92, 246, 0.15), transparent 50%),
                radial-gradient(circle at bottom left, rgba(59, 130, 246, 0.15), transparent 50%);
    pointer-events: none;
  }

  .content-wrapper {
    position: relative;
    z-index: 1;
  }

  .header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 1.5rem;
  }

  .icon-wrapper {
    width: 48px;
    height: 48px;
    background: linear-gradient(135deg, #8b5cf6 0%, #3b82f6 100%);
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.5rem;
    box-shadow: 0 4px 12px rgba(139, 92, 246, 0.4);
  }

  h3 {
    font-size: 1.5rem;
    font-weight: 700;
    background: linear-gradient(135deg, #ffffff 0%, #e0e7ff 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    margin: 0;
  }

  .hidden-elements {
    position: absolute;
    left: -9999px;
    opacity: 0;
    pointer-events: none;
  }

  .export-btn {
    width: 100%;
    padding: 1.25rem;
    background: linear-gradient(135deg, #8b5cf6 0%, #3b82f6 100%);
    color: white;
    border: none;
    border-radius: 16px;
    font-weight: 700;
    font-size: 1.125rem;
    cursor: pointer;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    margin-bottom: 1.5rem;
    box-shadow: 0 4px 24px rgba(139, 92, 246, 0.3);
    position: relative;
    overflow: hidden;
  }

  .export-btn::before {
    content: '';
    position: absolute;
    top: 0;
    left: -100%;
    width: 100%;
    height: 100%;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.2), transparent);
    transition: left 0.5s;
  }

  .export-btn:hover:not(:disabled)::before {
    left: 100%;
  }

  .export-btn:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 8px 32px rgba(139, 92, 246, 0.5);
  }

  .export-btn:active:not(:disabled) {
    transform: translateY(0);
  }

  .export-btn:disabled {
    background: linear-gradient(135deg, #4b5563 0%, #6b7280 100%);
    cursor: not-allowed;
    box-shadow: none;
  }

  .cancel-btn {
    width: 100%;
    padding: 1rem;
    background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%);
    color: white;
    border: none;
    border-radius: 16px;
    cursor: pointer;
    font-weight: 700;
    font-size: 1rem;
    margin-bottom: 1.5rem;
    box-shadow: 0 4px 16px rgba(220, 38, 38, 0.3);
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  }

  .cancel-btn:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 24px rgba(220, 38, 38, 0.5);
  }

  .progress-container {
    margin-bottom: 1.5rem;
  }

  .progress-bar {
    width: 100%;
    height: 48px;
    background: rgba(31, 41, 55, 0.8);
    border-radius: 24px;
    overflow: hidden;
    position: relative;
    border: 1px solid rgba(255, 255, 255, 0.1);
    box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.3);
  }

  .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, #8b5cf6 0%, #3b82f6 50%, #06b6d4 100%);
    background-size: 200% 100%;
    animation: shimmer 2s linear infinite;
    transition: width 0.3s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    color: white;
    font-weight: 700;
    font-size: 1rem;
    box-shadow: 0 0 20px rgba(139, 92, 246, 0.6);
    position: relative;
  }

  .progress-fill::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 50%;
    background: linear-gradient(to bottom, rgba(255, 255, 255, 0.3), transparent);
    border-radius: 24px 24px 0 0;
  }

  @keyframes shimmer {
    0% {
      background-position: 200% 0;
    }
    100% {
      background-position: -200% 0;
    }
  }

  .status-message {
    text-align: center;
    color: #e0e7ff;
    font-size: 0.875rem;
    margin-bottom: 1rem;
    font-weight: 500;
    animation: pulse 2s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% {
      opacity: 1;
    }
    50% {
      opacity: 0.6;
    }
  }

  .secondary-btn.full-width {
    width: 100%;
    padding: 1rem;
    background: rgba(99, 102, 241, 0.2);
    color: #e0e7ff;
    border: 1px solid rgba(99, 102, 241, 0.4);
    border-radius: 16px;
    cursor: pointer;
    font-weight: 600;
    font-size: 0.9375rem;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    backdrop-filter: blur(10px);
  }

  .secondary-btn.full-width:hover {
    background: rgba(99, 102, 241, 0.3);
    border-color: rgba(99, 102, 241, 0.6);
    transform: translateY(-2px);
    box-shadow: 0 4px 16px rgba(99, 102, 241, 0.3);
  }

  .info {
    background: rgba(59, 130, 246, 0.1);
    padding: 1rem 1.25rem;
    border-radius: 16px;
    border: 1px solid rgba(59, 130, 246, 0.3);
    margin-bottom: 1.5rem;
    font-size: 0.875rem;
    color: #bfdbfe;
    line-height: 1.6;
    backdrop-filter: blur(10px);
  }

  @media (max-width: 640px) {
    .export-container {
      padding: 1.5rem;
      border-radius: 20px;
    }

    h3 {
      font-size: 1.25rem;
    }
  }
</style>

<div class="export-container">
  <div class="content-wrapper">
    <div class="header">
      <div class="icon-wrapper">🎬</div>
      <h3>Export Video</h3>
    </div>

    <div class="info">
      Your video will be recorded with all overlays embedded. The video plays automatically during export.
    </div>

    {#if !recording}
      <button 
        class="export-btn" 
        on:click={startRecording}
        disabled={!$selectedVideo}
      >
        🎥 Start Recording
      </button>
    {:else}
      {#if statusMessage}
        <div class="status-message">{statusMessage}</div>
      {/if}

      <button class="cancel-btn" on:click={cancelRecording}>
        ⏹️ Cancel Recording
      </button>

      <div class="progress-container">
        <div class="progress-bar">
          <div class="progress-fill" style="width: {progress}%">
            {progress}%
          </div>
        </div>
      </div>
    {/if}

    <button class="secondary-btn full-width" on:click={exportProjectJSON}>
      💾 Save Project
    </button>
  </div>
</div>

<!-- Hidden elements for recording -->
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