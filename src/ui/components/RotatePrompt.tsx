/** Shown only in portrait orientation (pure CSS media query, see global.css). */
export function RotatePrompt() {
  return (
    <div class="rotate-prompt" role="status">
      <div class="rotate-prompt__icon" aria-hidden="true" />
      <p>Please rotate your device to landscape</p>
    </div>
  );
}
