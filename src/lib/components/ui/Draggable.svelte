<script lang="ts">
  import { createEventDispatcher, onMount, onDestroy } from 'svelte';

  export let x = 0;
  export let y = 0;
  export let width = 200;
  export let height = 200;
  export let minWidth = 50;
  export let minHeight = 50;
  export let editMode = true;

  const dispatch = createEventDispatcher();

  let dragging = false;
  let resizing = false;
  let resizeDirection = '';
  let offsetX = 0;
  let offsetY = 0;
  let startX = 0;
  let startY = 0;
  let startWidth = 0;
  let startHeight = 0;
  let startPosX = 0;
  let startPosY = 0;

  function handleMouseDown(e: MouseEvent) {
    if (!editMode) return;
    dragging = true;
    offsetX = e.clientX - x;
    offsetY = e.clientY - y;
  }

  function handleResizeStart(e: MouseEvent, direction: string) {
    if (!editMode) return;
    e.stopPropagation();
    resizing = true;
    resizeDirection = direction;
    startX = e.clientX;
    startY = e.clientY;
    startWidth = width;
    startHeight = height;
    startPosX = x;
    startPosY = y;
  }

  function handleMouseMove(e: MouseEvent) {
    if (dragging && !resizing) {
      x = e.clientX - offsetX;
      y = e.clientY - offsetY;
      dispatch('move', { x, y });
    } else if (resizing) {
      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;

      let newWidth = startWidth;
      let newHeight = startHeight;
      let newX = startPosX;
      let newY = startPosY;

      // Handle horizontal resizing
      if (resizeDirection.includes('e')) {
        // East (right) - only change width
        newWidth = Math.max(minWidth, startWidth + deltaX);
      }
      if (resizeDirection.includes('w')) {
        // West (left) - change width and x position
        const potentialWidth = startWidth - deltaX;
        if (potentialWidth >= minWidth) {
          newWidth = potentialWidth;
          newX = startPosX + deltaX;
        } else {
          newWidth = minWidth;
          newX = startPosX + (startWidth - minWidth);
        }
      }

      // Handle vertical resizing
      if (resizeDirection.includes('s')) {
        // South (bottom) - only change height
        newHeight = Math.max(minHeight, startHeight + deltaY);
      }
      if (resizeDirection.includes('n')) {
        // North (top) - change height and y position
        const potentialHeight = startHeight - deltaY;
        if (potentialHeight >= minHeight) {
          newHeight = potentialHeight;
          newY = startPosY + deltaY;
        } else {
          newHeight = minHeight;
          newY = startPosY + (startHeight - minHeight);
        }
      }

      width = newWidth;
      height = newHeight;
      x = newX;
      y = newY;

      dispatch('resize', { x, y, width, height });
    }
  }

  function handleMouseUp() {
    dragging = false;
    resizing = false;
    resizeDirection = '';
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (!editMode) return;
    
    const step = e.shiftKey ? 10 : 1;
    switch(e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        x -= step;
        dispatch('move', { x, y });
        break;
      case 'ArrowRight':
        e.preventDefault();
        x += step;
        dispatch('move', { x, y });
        break;
      case 'ArrowUp':
        e.preventDefault();
        y -= step;
        dispatch('move', { x, y });
        break;
      case 'ArrowDown':
        e.preventDefault();
        y += step;
        dispatch('move', { x, y });
        break;
    }
  }

  onMount(() => {
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  });

  onDestroy(() => {
    window.removeEventListener('mousemove', handleMouseMove);
    window.removeEventListener('mouseup', handleMouseUp);
  });
</script>

<style>
  .draggable-container {
    position: absolute;
    border: 2px solid transparent;
    transition: border-color 0.2s;
    box-sizing: border-box;
  }

  .draggable-container.edit-mode:hover,
  .draggable-container.edit-mode:focus {
    border-color: #3b82f6;
    outline: none;
  }

  .draggable-container.preview-mode {
    border: none;
  }

  .content {
    width: 100%;
    height: 100%;
    user-select: none;
    box-sizing: border-box;
  }

  .content.edit-mode {
    cursor: grab;
  }

  .content.edit-mode:active {
    cursor: grabbing;
  }

  .content.preview-mode {
    cursor: default;
    user-select: auto;
    pointer-events: auto;
  }

  .resize-handle {
    position: absolute;
    background: #3b82f6;
    border: 2px solid white;
    box-shadow: 0 0 3px rgba(0, 0, 0, 0.3);
    opacity: 0;
    transition: opacity 0.2s;
    pointer-events: auto;
    z-index: 10;
  }

  .draggable-container.edit-mode:hover .resize-handle,
  .draggable-container.edit-mode:focus .resize-handle {
    opacity: 1;
  }

  .preview-mode .resize-handle {
    display: none;
  }

  /* Corner handles */
  .resize-handle.corner {
    width: 12px;
    height: 12px;
    border-radius: 50%;
  }

  .nw { top: -6px; left: -6px; cursor: nw-resize; }
  .ne { top: -6px; right: -6px; cursor: ne-resize; }
  .sw { bottom: -6px; left: -6px; cursor: sw-resize; }
  .se { bottom: -6px; right: -6px; cursor: se-resize; }

  /* Edge handles */
  .resize-handle.edge {
    background: #3b82f6;
  }

  .n {
    top: -4px;
    left: 50%;
    transform: translateX(-50%);
    width: 40px;
    height: 8px;
    border-radius: 4px;
    cursor: n-resize;
  }

  .s {
    bottom: -4px;
    left: 50%;
    transform: translateX(-50%);
    width: 40px;
    height: 8px;
    border-radius: 4px;
    cursor: s-resize;
  }

  .e {
    right: -4px;
    top: 50%;
    transform: translateY(-50%);
    width: 8px;
    height: 40px;
    border-radius: 4px;
    cursor: e-resize;
  }

  .w {
    left: -4px;
    top: 50%;
    transform: translateY(-50%);
    width: 8px;
    height: 40px;
    border-radius: 4px;
    cursor: w-resize;
  }

  .resize-handle:hover {
    background: #2563eb;
  }
</style>

<div
  class="draggable-container"
  class:edit-mode={editMode}
  class:preview-mode={!editMode}
  role="button"
  tabindex={editMode ? 0 : -1}
  on:keydown={handleKeyDown}
  style="left:{x}px; top:{y}px; width:{width}px; height:{height}px;"
>
  <div
    class="content"
    class:edit-mode={editMode}
    class:preview-mode={!editMode}
    on:mousedown={handleMouseDown}
  >
    <slot></slot>
  </div>

  {#if editMode}
    <!-- Corner resize handles -->
    <div
      class="resize-handle corner nw"
      on:mousedown={(e) => handleResizeStart(e, 'nw')}
    ></div>
    <div
      class="resize-handle corner ne"
      on:mousedown={(e) => handleResizeStart(e, 'ne')}
    ></div>
    <div
      class="resize-handle corner sw"
      on:mousedown={(e) => handleResizeStart(e, 'sw')}
    ></div>
    <div
      class="resize-handle corner se"
      on:mousedown={(e) => handleResizeStart(e, 'se')}
    ></div>

    <!-- Edge resize handles -->
    <div
      class="resize-handle edge n"
      on:mousedown={(e) => handleResizeStart(e, 'n')}
    ></div>
    <div
      class="resize-handle edge s"
      on:mousedown={(e) => handleResizeStart(e, 's')}
    ></div>
    <div
      class="resize-handle edge e"
      on:mousedown={(e) => handleResizeStart(e, 'e')}
    ></div>
    <div
      class="resize-handle edge w"
      on:mousedown={(e) => handleResizeStart(e, 'w')}
    ></div>
  {/if}
</div>