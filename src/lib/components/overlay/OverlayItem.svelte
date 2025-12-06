<script lang="ts">
  import Draggable from '../ui/Draggable.svelte';
  import type { OverlayItem } from '$lib/types/overlay';

  export let item: OverlayItem;
  export let editMode = false; // false = preview/interactive mode, true = edit mode

  let showHotspotPopup = false;
  let quizAnswered = false;
  let selectedAnswer: number | null = null;
  let isCorrect = false;

  // Initialize default dimensions if not set
  $: if (!item.width) item.width = 200;
  $: if (!item.height) item.height = 200;

  function updateTransform(event) {
    item.x = event.detail.x;
    item.y = event.detail.y;
    if (event.detail.width !== undefined) {
      item.width = event.detail.width;
    }
    if (event.detail.height !== undefined) {
      item.height = event.detail.height;
    }
  }

  function handleButtonClick() {
    if (item.url) {
      window.open(item.url, '_blank');
    }
  }

  function handleHotspotClick() {
    showHotspotPopup = !showHotspotPopup;
    if (item.pauseOnClick) {
      const event = new CustomEvent('pauseVideo');
      window.dispatchEvent(event);
    }
  }

  function handleQuizAnswer(index: number) {
    selectedAnswer = index;
    isCorrect = index === item.correctAnswer;
    quizAnswered = true;

    setTimeout(() => {
      quizAnswered = false;
      selectedAnswer = null;
    }, 2000);
  }

  // Get minimum dimensions based on overlay type
  function getMinDimensions(type: string) {
    switch(type) {
      case 'text':
        return { minWidth: 50, minHeight: 30 };
      case 'image':
        return { minWidth: 50, minHeight: 50 };
      case 'button':
        return { minWidth: 80, minHeight: 40 };
      case 'hotspot':
        return { minWidth: 40, minHeight: 40 };
      case 'quiz':
      case 'poll':
        return { minWidth: 250, minHeight: 150 };
      case 'timer':
        return { minWidth: 100, minHeight: 60 };
      default:
        return { minWidth: 50, minHeight: 50 };
    }
  }

  $: minDims = getMinDimensions(item.type);
</script>

<style>
  .overlay-content {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .button-overlay {
    padding: 0.75rem 1.5rem;
    border-radius: 0.5rem;
    cursor: pointer;
    font-weight: 600;
    border: none;
    transition: all 0.3s ease;
    box-shadow: 0 2px 4px rgba(0,0,0,0.2);
    width: 100%;
    height: 100%;
  }

  .button-overlay:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 8px rgba(0,0,0,0.3);
  }

  .hotspot {
    cursor: pointer;
    background: rgba(59, 130, 246, 0.3);
    border: 2px solid #3b82f6;
    border-radius: 50%;
    transition: all 0.3s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.5rem;
    width: 100%;
    height: 100%;
  }

  .hotspot:hover {
    background: rgba(59, 130, 246, 0.5);
    transform: scale(1.05);
  }

  .hotspot-popup {
    position: absolute;
    top: 100%;
    left: 50%;
    transform: translateX(-50%);
    margin-top: 0.5rem;
    background: white;
    padding: 1rem;
    border-radius: 0.5rem;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    min-width: 200px;
    z-index: 1000;
    color: #000;
  }

  .quiz-container {
    background: white;
    padding: 1.5rem;
    border-radius: 0.75rem;
    box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    width: 100%;
    height: 100%;
    overflow-y: auto;
  }

  .quiz-question {
    font-weight: 600;
    margin-bottom: 1rem;
    color: #1f2937;
    font-size: 1rem;
  }

  .quiz-answer {
    padding: 0.75rem;
    margin: 0.5rem 0;
    background: #f3f4f6;
    border: 2px solid #e5e7eb;
    border-radius: 0.5rem;
    cursor: pointer;
    transition: all 0.2s;
    color: #1f2937;
  }

  .quiz-answer:hover {
    background: #e5e7eb;
    border-color: #3b82f6;
  }

  .quiz-answer.correct {
    background: #d1fae5;
    border-color: #10b981;
  }

  .quiz-answer.incorrect {
    background: #fee2e2;
    border-color: #ef4444;
  }

  .quiz-feedback {
    margin-top: 1rem;
    padding: 0.75rem;
    border-radius: 0.5rem;
    font-weight: 600;
  }

  .quiz-feedback.correct {
    background: #d1fae5;
    color: #065f46;
  }

  .quiz-feedback.incorrect {
    background: #fee2e2;
    color: #991b1b;
  }

  .timer {
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 1rem 1.5rem;
    border-radius: 0.75rem;
    font-size: 1.5rem;
    font-weight: 700;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    text-align: center;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .poll-container {
    background: white;
    padding: 1.5rem;
    border-radius: 0.75rem;
    box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    width: 100%;
    height: 100%;
    overflow-y: auto;
  }

  .poll-option {
    padding: 0.75rem;
    margin: 0.5rem 0;
    background: #f3f4f6;
    border: 2px solid #e5e7eb;
    border-radius: 0.5rem;
    cursor: pointer;
    transition: all 0.2s;
    color: #1f2937;
  }

  .poll-option:hover {
    background: #e5e7eb;
    border-color: #3b82f6;
  }

  .text-content {
    padding: 0.5rem;
    border-radius: 0.25rem;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    word-wrap: break-word;
    overflow: auto;
  }

  .image-content {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
</style>

<Draggable
  bind:x={item.x}
  bind:y={item.y}
  bind:width={item.width}
  bind:height={item.height}
  minWidth={minDims.minWidth}
  minHeight={minDims.minHeight}
  editMode={editMode}
  on:move={updateTransform}
  on:resize={updateTransform}
>
  <div class="overlay-content">
    {#if item.type === 'text'}
      <div
        class="text-content"
        style="color:{item.textColor}; background-color:{item.backgroundColor};"
      >
        {item.content}
      </div>

    {:else if item.type === 'image'}
      <img 
        src={item.content} 
        alt="overlay" 
        class="image-content"
      />

    {:else if item.type === 'button'}
      <button
        class="button-overlay"
        style="background-color: {item.buttonColor || '#3b82f6'}; color: {item.textColor || '#ffffff'};"
        on:click={handleButtonClick}
      >
        {item.content}
      </button>

    {:else if item.type === 'hotspot'}
      <div style="position: relative; width: 100%; height: 100%;">
        <div
          class="hotspot"
          on:click={handleHotspotClick}
        >
          ℹ️
        </div>
        
        {#if showHotspotPopup}
          <div class="hotspot-popup">
            <p>{item.popupContent || 'Click for more info'}</p>
            {#if item.url}
              <button
                style="margin-top: 0.5rem; padding: 0.5rem 1rem; background: #3b82f6; color: white; border: none; border-radius: 0.25rem; cursor: pointer;"
                on:click={() => window.open(item.url, '_blank')}
              >
                Learn More
              </button>
            {/if}
          </div>
        {/if}
      </div>

    {:else if item.type === 'quiz'}
      <div class="quiz-container">
        <div class="quiz-question">{item.question}</div>
        
        {#each item.answers || [] as answer, index}
          <div
            class="quiz-answer"
            class:correct={quizAnswered && index === item.correctAnswer}
            class:incorrect={quizAnswered && index === selectedAnswer && index !== item.correctAnswer}
            on:click={() => !quizAnswered && handleQuizAnswer(index)}
          >
            {answer}
          </div>
        {/each}

        {#if quizAnswered}
          <div class="quiz-feedback" class:correct={isCorrect} class:incorrect={!isCorrect}>
            {isCorrect ? (item.correctFeedback || '✓ Correct!') : (item.incorrectFeedback || '✗ Try again!')}
          </div>
        {/if}
      </div>

    {:else if item.type === 'timer'}
      <div class="timer">
        {item.content}
      </div>

    {:else if item.type === 'poll'}
      <div class="poll-container">
        <div class="quiz-question">{item.question}</div>
        
        {#each item.options || [] as option, index}
          <div class="poll-option" on:click={() => {}}>
            {option}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</Draggable>