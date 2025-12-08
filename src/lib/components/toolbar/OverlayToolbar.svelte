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

  let activeTab: 'text' | 'image' | 'button' = 'button';

  // Modern color palettes - smaller set
  const buttonColors = [
    '#3b82f6', '#8b5cf6', '#ec4899', '#10b981', 
    '#f59e0b', '#ef4444', '#000000', '#ffffff'
  ];

  const textColors = [
    '#ffffff', '#000000', '#374151', '#3b82f6', 
    '#ec4899', '#10b981', '#f59e0b', '#ef4444'
  ];

  const backgroundColors = [
    '#000000', '#ffffff', '#1f2937', '#3b82f6', 
    '#8b5cf6', '#10b981', '#f59e0b', '#f3f4f6'
  ];

  function addTextOverlay() {
    if (!textContent) return;

    const newOverlay: OverlayItem = {
      id: crypto.randomUUID(),
      type: 'text',
      content: textContent,
      x: 100,
      y: 100,
      textColor,
      backgroundColor,
      startTime,
      endTime
    };

    overlays.update(items => [...items, newOverlay]);
    
    // Clear form
    textContent = '';
    textColor = '#ffffff';
    backgroundColor = '#000000';
    startTime = 0;
    endTime = 10;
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
        x: 100,
        y: 100,
        width: 200,
        height: 150,
        startTime,
        endTime
      };

      overlays.update(items => [...items, newOverlay]);
      
      // Clear form
      imageFile = null;
      startTime = 0;
      endTime = 10;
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
      x: 100,
      y: 100,
      width: 150,
      height: 50,
      buttonColor,
      textColor: buttonTextColor,
      startTime,
      endTime
    };

    overlays.update(items => [...items, newOverlay]);
    
    // Clear form
    buttonText = 'Click Me';
    buttonUrl = 'https://example.com';
    buttonColor = '#3b82f6';
    buttonTextColor = '#ffffff';
    startTime = 0;
    endTime = 10;
  }

  function deleteOverlay(id: string) {
    overlays.update(items => items.filter(item => item.id !== id));
  }

  async function saveProject() {
    const projectData = {
      overlays: $overlays,
      timestamp: new Date().toISOString()
    };

    try {
      const res = await fetch('/api/save-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(projectData)
      });

      if (res.ok) {
        alert('✅ Project saved successfully!');
      } else {
        throw new Error('Save failed');
      }
    } catch (err) {
      console.error('Save error:', err);
      alert('❌ Failed to save project');
    }
  }
</script>

<style>
  .toolbar {
    padding: 0;
    background: #ffffff;
    border-radius: 12px;
    width: 380px;
    box-shadow: 0 4px 24px rgba(0, 0, 0, 0.08);
    overflow: hidden;
  }

  .toolbar-header {
    padding: 1.25rem 1.5rem;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
  }

  .toolbar-header h3 {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 700;
  }

  .toolbar-content {
    padding: 1.5rem;
  }

  .tabs {
    display: flex;
    gap: 0.375rem;
    margin-bottom: 1.5rem;
    padding: 0.25rem;
    background: #f3f4f6;
    border-radius: 8px;
  }

  .tab {
    flex: 1;
    padding: 0.625rem 0.75rem;
    background: transparent;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.8125rem;
    font-weight: 600;
    color: #6b7280;
    transition: all 0.2s;
  }

  .tab:hover {
    color: #374151;
  }

  .tab.active {
    background: white;
    color: #3b82f6;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .form-group {
    margin-bottom: 1.25rem;
  }

  label {
    display: block;
    margin-bottom: 0.5rem;
    font-weight: 600;
    font-size: 0.8125rem;
    color: #374151;
  }

  input[type="text"],
  input[type="url"],
  input[type="number"],
  input[type="file"] {
    width: 100%;
    padding: 0.625rem 0.875rem;
    border: 2px solid #e5e7eb;
    border-radius: 8px;
    font-size: 0.875rem;
    transition: all 0.2s;
    background: #fafafa;
  }

  input[type="text"]:focus,
  input[type="url"]:focus,
  input[type="number"]:focus {
    outline: none;
    border-color: #3b82f6;
    background: white;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.08);
  }

  .color-picker-group {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }

  .color-presets {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    gap: 0.375rem;
  }

  .color-preset {
    width: 100%;
    aspect-ratio: 1;
    border: 2px solid transparent;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s;
    position: relative;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .color-preset:hover {
    transform: scale(1.15);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    z-index: 1;
  }

  .color-preset.selected {
    border-color: #3b82f6;
    box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.2);
    transform: scale(1.05);
  }

  .color-preset.white {
    border: 2px solid #d1d5db;
  }

  .color-preset.white.selected {
    border-color: #3b82f6;
  }

  .custom-color-row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  .custom-color-row input[type="color"] {
    width: 40px;
    height: 40px;
    border: 2px solid #e5e7eb;
    border-radius: 8px;
    cursor: pointer;
    padding: 0;
  }

  .custom-color-row input[type="text"] {
    flex: 1;
    text-transform: uppercase;
    font-family: 'Courier New', monospace;
    font-size: 0.8125rem;
  }

  .add-button {
    padding: 0.875rem 1.25rem;
    background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
    color: white;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    font-weight: 600;
    width: 100%;
    transition: all 0.2s;
    font-size: 0.9375rem;
    box-shadow: 0 2px 8px rgba(59, 130, 246, 0.25);
  }

  .add-button:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(59, 130, 246, 0.35);
  }

  .add-button:disabled {
    background: #d1d5db;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .save-button {
    padding: 0.75rem 1.25rem;
    background: white;
    color: #3b82f6;
    border: 2px solid #3b82f6;
    border-radius: 8px;
    cursor: pointer;
    font-weight: 600;
    width: 100%;
    transition: all 0.2s;
    font-size: 0.875rem;
    margin-top: 1rem;
  }

  .save-button:hover {
    background: #3b82f6;
    color: white;
    transform: translateY(-1px);
  }

  .overlay-list {
    margin-top: 1.5rem;
    padding-top: 1.5rem;
    border-top: 2px solid #f3f4f6;
  }

  .overlay-list h4 {
    margin: 0 0 1rem 0;
    font-size: 0.875rem;
    font-weight: 700;
    color: #374151;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .overlay-item {
    padding: 0.875rem 1rem;
    background: #fafafa;
    border: 2px solid #f3f4f6;
    border-radius: 8px;
    margin-bottom: 0.5rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
    transition: all 0.2s;
  }

  .overlay-item:hover {
    background: white;
    border-color: #e5e7eb;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
  }

  .overlay-info {
    flex: 1;
  }

  .overlay-type {
    font-size: 0.6875rem;
    font-weight: 700;
    text-transform: uppercase;
    color: #3b82f6;
    letter-spacing: 0.5px;
  }

  .overlay-content {
    font-size: 0.875rem;
    font-weight: 500;
    color: #1f2937;
    margin: 0.125rem 0 0.25rem 0;
  }

  .overlay-time {
    font-size: 0.75rem;
    color: #9ca3af;
  }

  .delete-btn {
    padding: 0.5rem 0.75rem;
    background: #fee2e2;
    color: #dc2626;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.75rem;
    font-weight: 600;
    transition: all 0.2s;
  }

  .delete-btn:hover {
    background: #ef4444;
    color: white;
    transform: translateY(-1px);
  }

  .time-inputs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
  }

  .time-input-wrapper {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
  }

  .time-input-wrapper label {
    font-weight: 500;
    font-size: 0.6875rem;
    color: #6b7280;
  }

  .time-input-wrapper input {
    padding: 0.5rem 0.625rem;
    font-size: 0.8125rem;
  }

  .empty-state {
    text-align: center;
    padding: 2rem 1rem;
    color: #9ca3af;
  }

  .empty-state-icon {
    font-size: 2.5rem;
    margin-bottom: 0.5rem;
  }

  .empty-state-text {
    font-size: 0.875rem;
  }
</style>

<div class="toolbar">
  <div class="toolbar-header">
    <h3>✨ Interactive Elements</h3>
  </div>

  <div class="toolbar-content">
    <div class="tabs">
      <button class="tab" class:active={activeTab === 'button'} on:click={() => activeTab = 'button'}>
        Button
      </button>
      <button class="tab" class:active={activeTab === 'text'} on:click={() => activeTab = 'text'}>
        Text
      </button>
      <button class="tab" class:active={activeTab === 'image'} on:click={() => activeTab = 'image'}>
        Image
      </button>
    </div>

    {#if activeTab === 'text'}
      <div class="form-group">
        <label>Text Content</label>
        <input type="text" bind:value={textContent} placeholder="Enter your text..." />
      </div>
      
      <div class="form-group">
        <label>Text Color</label>
        <div class="color-picker-group">
          <div class="color-presets">
            {#each textColors as color}
              <button
                type="button"
                class="color-preset"
                class:selected={textColor === color}
                class:white={color === '#ffffff'}
                style="background: {color};"
                on:click={() => textColor = color}
              />
            {/each}
          </div>
          <div class="custom-color-row">
            <input type="color" bind:value={textColor} />
            <input type="text" bind:value={textColor} placeholder="#FFFFFF" />
          </div>
        </div>
      </div>
      
      <div class="form-group">
        <label>Background</label>
        <div class="color-picker-group">
          <div class="color-presets">
            {#each backgroundColors as color}
              <button
                type="button"
                class="color-preset"
                class:selected={backgroundColor === color}
                class:white={color === '#ffffff'}
                style="background: {color};"
                on:click={() => backgroundColor = color}
              />
            {/each}
          </div>
          <div class="custom-color-row">
            <input type="color" bind:value={backgroundColor} />
            <input type="text" bind:value={backgroundColor} placeholder="#000000" />
          </div>
        </div>
      </div>

    {:else if activeTab === 'image'}
      <div class="form-group">
        <label>Select Image</label>
        <input type="file" accept="image/*" on:change={(e) => imageFile = e.target.files?.[0] || null} />
      </div>

    {:else if activeTab === 'button'}
      <div class="form-group">
        <label>Button Text</label>
        <input type="text" bind:value={buttonText} placeholder="Click Me" />
      </div>
      
      <div class="form-group">
        <label>Destination URL</label>
        <input type="url" bind:value={buttonUrl} placeholder="https://example.com" />
      </div>
      
      <div class="form-group">
        <label>Button Color</label>
        <div class="color-picker-group">
          <div class="color-presets">
            {#each buttonColors as color}
              <button
                type="button"
                class="color-preset"
                class:selected={buttonColor === color}
                class:white={color === '#ffffff'}
                style="background: {color};"
                on:click={() => buttonColor = color}
              />
            {/each}
          </div>
          <div class="custom-color-row">
            <input type="color" bind:value={buttonColor} />
            <input type="text" bind:value={buttonColor} placeholder="#3B82F6" />
          </div>
        </div>
      </div>
      
      <div class="form-group">
        <label>Text Color</label>
        <div class="color-picker-group">
          <div class="color-presets">
            {#each textColors as color}
              <button
                type="button"
                class="color-preset"
                class:selected={buttonTextColor === color}
                class:white={color === '#ffffff'}
                style="background: {color};"
                on:click={() => buttonTextColor = color}
              />
            {/each}
          </div>
          <div class="custom-color-row">
            <input type="color" bind:value={buttonTextColor} />
            <input type="text" bind:value={buttonTextColor} placeholder="#FFFFFF" />
          </div>
        </div>
      </div>
    {/if}

    <!-- Timing -->
    <div class="form-group">
      <label>Timing</label>
      <div class="time-inputs">
        <div class="time-input-wrapper">
          <label>Start (sec)</label>
          <input type="number" bind:value={startTime} min="0" step="0.1" />
        </div>
        <div class="time-input-wrapper">
          <label>End (sec)</label>
          <input type="number" bind:value={endTime} min="0" step="0.1" />
        </div>
      </div>
    </div>

    {#if activeTab === 'text'}
      <button class="add-button" on:click={addTextOverlay} disabled={!textContent}>
        + Add Text
      </button>
    {:else if activeTab === 'image'}
      <button class="add-button" on:click={addImageOverlay} disabled={uploadingImage || !imageFile}>
        {uploadingImage ? '⏳ Uploading...' : '+ Add Image'}
      </button>
    {:else if activeTab === 'button'}
      <button class="add-button" on:click={addButtonOverlay} disabled={!buttonText}>
        + Add Button
      </button>
    {/if}

    <div class="overlay-list">
      <h4>Layers</h4>
      {#if $overlays.length === 0}
        <div class="empty-state">
          <div class="empty-state-icon">📭</div>
          <div class="empty-state-text">No layers yet</div>
        </div>
      {:else}
        {#each $overlays as overlay}
          <div class="overlay-item">
            <div class="overlay-info">
              <div class="overlay-type">{overlay.type}</div>
              <div class="overlay-content">{overlay.content || 'Element'}</div>
              <div class="overlay-time">{overlay.startTime}s – {overlay.endTime}s</div>
            </div>
            <button class="delete-btn" on:click={() => deleteOverlay(overlay.id)}>
              Delete
            </button>
          </div>
        {/each}
      {/if}
    </div>
  </div>
</div>