<script lang="ts">
  import { overlays } from '../overlay/OverlayStore';
  import type { OverlayItem } from '$lib/types/overlay';

  // Text overlay
  let textContent = '';
  let textColor = '#ffffff';
  let backgroundColor = '#000000';
  let startTime = 0;
  let endTime = 10;

  // Image overlay
  let imageFile: File | null = null;
  let uploadingImage = false;

  // Button overlay
  let buttonText = 'Click Me';
  let buttonUrl = 'https://example.com';
  let buttonColor = '#3b82f6';
  let buttonTextColor = '#ffffff';

  // Hotspot overlay
  let hotspotPopupContent = 'More information here...';
  let hotspotUrl = '';
  let hotspotSize = 60;

  // Quiz overlay
  let quizQuestion = 'What is 2 + 2?';
  let quizAnswers = ['3', '4', '5', '6'];
  let quizCorrectAnswer = 1; // Index of correct answer

  // Timer overlay
  let timerContent = '05:00';

  // Poll overlay
  let pollQuestion = 'Which feature do you prefer?';
  let pollOptions = ['Feature A', 'Feature B', 'Feature C'];

  let activeTab: 'text' | 'image' | 'button' | 'hotspot' | 'quiz' | 'timer' | 'poll' = 'text';

  function addTextOverlay() {
    if (!textContent) return;

    const newOverlay: OverlayItem = {
      id: crypto.randomUUID(),
      type: 'text',
      content: textContent,
      x: 50,
      y: 50,
      textColor,
      backgroundColor,
      startTime,
      endTime
    };

    overlays.update(items => [...items, newOverlay]);
    textContent = '';
  }

  async function addImageOverlay() {
    if (!imageFile) return;

    uploadingImage = true;

    try {
      const formData = new FormData();
      formData.append('file', imageFile);

      const res = await fetch('/api/uploads', {
        method: 'POST',
        body: formData
      });

      if (!res.ok) throw new Error('Upload failed');

      const data = await res.json();

      const newOverlay: OverlayItem = {
        id: crypto.randomUUID(),
        type: 'image',
        content: data.url,
        x: 50,
        y: 50,
        width: 200,
        height: 150,
        startTime,
        endTime
      };

      overlays.update(items => [...items, newOverlay]);
      imageFile = null;
    } catch (err) {
      console.error('Image upload failed:', err);
      alert('Failed to upload image');
    } finally {
      uploadingImage = false;
    }
  }

  function addButtonOverlay() {
    if (!buttonText) return;

    const newOverlay: OverlayItem = {
      id: crypto.randomUUID(),
      type: 'button',
      content: buttonText,
      url: buttonUrl,
      x: 50,
      y: 50,
      width: 150,
      height: 50,
      buttonColor,
      textColor: buttonTextColor,
      startTime,
      endTime
    };

    overlays.update(items => [...items, newOverlay]);
  }

  function addHotspotOverlay() {
    const newOverlay: OverlayItem = {
      id: crypto.randomUUID(),
      type: 'hotspot',
      content: '',
      x: 50,
      y: 50,
      width: hotspotSize,
      height: hotspotSize,
      shape: 'circle',
      popupContent: hotspotPopupContent,
      url: hotspotUrl || undefined,
      pauseOnClick: true,
      startTime,
      endTime
    };

    overlays.update(items => [...items, newOverlay]);
  }

  function addQuizOverlay() {
    if (!quizQuestion || quizAnswers.length < 2) return;

    const newOverlay: OverlayItem = {
      id: crypto.randomUUID(),
      type: 'quiz',
      content: '',
      question: quizQuestion,
      answers: quizAnswers,
      correctAnswer: quizCorrectAnswer,
      correctFeedback: '✓ Correct!',
      incorrectFeedback: '✗ Try again!',
      x: 50,
      y: 50,
      startTime,
      endTime
    };

    overlays.update(items => [...items, newOverlay]);
  }

  function addTimerOverlay() {
    const newOverlay: OverlayItem = {
      id: crypto.randomUUID(),
      type: 'timer',
      content: timerContent,
      x: 50,
      y: 50,
      startTime,
      endTime
    };

    overlays.update(items => [...items, newOverlay]);
  }

  function addPollOverlay() {
    if (!pollQuestion || pollOptions.length < 2) return;

    const newOverlay: OverlayItem = {
      id: crypto.randomUUID(),
      type: 'poll',
      content: '',
      question: pollQuestion,
      options: pollOptions,
      x: 50,
      y: 50,
      startTime,
      endTime
    };

    overlays.update(items => [...items, newOverlay]);
  }

  function deleteOverlay(id: string) {
    overlays.update(items => items.filter(item => item.id !== id));
  }
</script>

<style>
  .toolbar {
    padding: 1.5rem;
    background: #f9fafb;
    border-radius: 0.5rem;
    max-width: 400px;
  }

  .tabs {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1rem;
    flex-wrap: wrap;
  }

  .tab {
    padding: 0.5rem 1rem;
    background: #e5e7eb;
    border: none;
    border-radius: 0.25rem;
    cursor: pointer;
    font-size: 0.875rem;
    transition: all 0.2s;
  }

  .tab.active {
    background: #3b82f6;
    color: white;
  }

  .form-group {
    margin-bottom: 1rem;
  }

  label {
    display: block;
    margin-bottom: 0.25rem;
    font-weight: 500;
    font-size: 0.875rem;
  }

  input, textarea, select {
    width: 100%;
    padding: 0.5rem;
    border: 1px solid #d1d5db;
    border-radius: 0.25rem;
    font-size: 0.875rem;
  }

  button {
    padding: 0.75rem 1.5rem;
    background: #3b82f6;
    color: white;
    border: none;
    border-radius: 0.25rem;
    cursor: pointer;
    font-weight: 500;
    width: 100%;
  }

  button:hover {
    background: #2563eb;
  }

  button:disabled {
    background: #9ca3af;
    cursor: not-allowed;
  }

  .overlay-list {
    margin-top: 2rem;
  }

  .overlay-item {
    padding: 0.75rem;
    background: white;
    border: 1px solid #e5e7eb;
    border-radius: 0.25rem;
    margin-bottom: 0.5rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .delete-btn {
    padding: 0.25rem 0.75rem;
    background: #ef4444;
    color: white;
    border: none;
    border-radius: 0.25rem;
    cursor: pointer;
    font-size: 0.75rem;
    width: auto;
  }

  .answer-inputs {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
</style>

<div class="toolbar">
  <h3>Add Interactive Elements</h3>

  <div class="tabs">
    <button class="tab" class:active={activeTab === 'text'} on:click={() => activeTab = 'text'}>
      Text
    </button>
    <button class="tab" class:active={activeTab === 'image'} on:click={() => activeTab = 'image'}>
      Image
    </button>
    <button class="tab" class:active={activeTab === 'button'} on:click={() => activeTab = 'button'}>
      Button
    </button>
    <button class="tab" class:active={activeTab === 'hotspot'} on:click={() => activeTab = 'hotspot'}>
      Hotspot
    </button>
    <button class="tab" class:active={activeTab === 'quiz'} on:click={() => activeTab = 'quiz'}>
      Quiz
    </button>
    <button class="tab" class:active={activeTab === 'timer'} on:click={() => activeTab = 'timer'}>
      Timer
    </button>
    <button class="tab" class:active={activeTab === 'poll'} on:click={() => activeTab = 'poll'}>
      Poll
    </button>
  </div>

  {#if activeTab === 'text'}
    <div class="form-group">
      <label>Text Content:</label>
      <input type="text" bind:value={textContent} placeholder="Enter text..." />
    </div>
    <div class="form-group">
      <label>Text Color:</label>
      <input type="color" bind:value={textColor} />
    </div>
    <div class="form-group">
      <label>Background Color:</label>
      <input type="color" bind:value={backgroundColor} />
    </div>

  {:else if activeTab === 'image'}
    <div class="form-group">
      <label>Select Image:</label>
      <input type="file" accept="image/*" on:change={(e) => imageFile = e.target.files?.[0] || null} />
    </div>

  {:else if activeTab === 'button'}
    <div class="form-group">
      <label>Button Text:</label>
      <input type="text" bind:value={buttonText} placeholder="Click Me" />
    </div>
    <div class="form-group">
      <label>Button URL:</label>
      <input type="url" bind:value={buttonUrl} placeholder="https://example.com" />
    </div>
    <div class="form-group">
      <label>Button Color:</label>
      <input type="color" bind:value={buttonColor} />
    </div>
    <div class="form-group">
      <label>Text Color:</label>
      <input type="color" bind:value={buttonTextColor} />
    </div>

  {:else if activeTab === 'hotspot'}
    <div class="form-group">
      <label>Popup Content:</label>
      <textarea bind:value={hotspotPopupContent} rows="3" placeholder="Information to show..."></textarea>
    </div>
    <div class="form-group">
      <label>Optional URL:</label>
      <input type="url" bind:value={hotspotUrl} placeholder="https://..." />
    </div>
    <div class="form-group">
      <label>Hotspot Size:</label>
      <input type="number" bind:value={hotspotSize} min="30" max="200" />
    </div>

  {:else if activeTab === 'quiz'}
    <div class="form-group">
      <label>Question:</label>
      <input type="text" bind:value={quizQuestion} placeholder="What is your question?" />
    </div>
    <div class="form-group">
      <label>Answers:</label>
      <div class="answer-inputs">
        <input type="text" bind:value={quizAnswers[0]} placeholder="Answer 1" />
        <input type="text" bind:value={quizAnswers[1]} placeholder="Answer 2" />
        <input type="text" bind:value={quizAnswers[2]} placeholder="Answer 3" />
        <input type="text" bind:value={quizAnswers[3]} placeholder="Answer 4" />
      </div>
    </div>
    <div class="form-group">
      <label>Correct Answer (1-4):</label>
      <select bind:value={quizCorrectAnswer}>
        <option value={0}>Answer 1</option>
        <option value={1}>Answer 2</option>
        <option value={2}>Answer 3</option>
        <option value={3}>Answer 4</option>
      </select>
    </div>

  {:else if activeTab === 'timer'}
    <div class="form-group">
      <label>Timer Display (e.g., 05:30):</label>
      <input type="text" bind:value={timerContent} placeholder="05:00" />
    </div>

  {:else if activeTab === 'poll'}
    <div class="form-group">
      <label>Poll Question:</label>
      <input type="text" bind:value={pollQuestion} placeholder="What do you think?" />
    </div>
    <div class="form-group">
      <label>Options:</label>
      <div class="answer-inputs">
        <input type="text" bind:value={pollOptions[0]} placeholder="Option 1" />
        <input type="text" bind:value={pollOptions[1]} placeholder="Option 2" />
        <input type="text" bind:value={pollOptions[2]} placeholder="Option 3" />
      </div>
    </div>
  {/if}

  <!-- Common time controls -->
  <div class="form-group">
    <label>Start Time (s):</label>
    <input type="number" bind:value={startTime} min="0" step="0.1" />
  </div>
  <div class="form-group">
    <label>End Time (s):</label>
    <input type="number" bind:value={endTime} min="0" step="0.1" />
  </div>

  {#if activeTab === 'text'}
    <button on:click={addTextOverlay} disabled={!textContent}>Add Text</button>
  {:else if activeTab === 'image'}
    <button on:click={addImageOverlay} disabled={uploadingImage || !imageFile}>
      {uploadingImage ? 'Uploading...' : 'Add Image'}
    </button>
  {:else if activeTab === 'button'}
    <button on:click={addButtonOverlay} disabled={!buttonText}>Add Button</button>
  {:else if activeTab === 'hotspot'}
    <button on:click={addHotspotOverlay}>Add Hotspot</button>
  {:else if activeTab === 'quiz'}
    <button on:click={addQuizOverlay} disabled={!quizQuestion}>Add Quiz</button>
  {:else if activeTab === 'timer'}
    <button on:click={addTimerOverlay}>Add Timer</button>
  {:else if activeTab === 'poll'}
    <button on:click={addPollOverlay} disabled={!pollQuestion}>Add Poll</button>
  {/if}

  <div class="overlay-list">
    <h4>Existing Overlays</h4>
    {#each $overlays as overlay}
      <div class="overlay-item">
        <span>
          <strong>{overlay.type.toUpperCase()}:</strong> 
          {overlay.content || overlay.question || 'Interactive Element'} 
          ({overlay.startTime}s – {overlay.endTime}s)
        </span>
        <button class="delete-btn" on:click={() => deleteOverlay(overlay.id)}>
          Delete
        </button>
      </div>
    {/each}
  </div>
</div>