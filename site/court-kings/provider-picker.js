import { PROVIDER_PROMPT, signInChoices, signInNotice } from './provider-prompts.mjs';

class ProviderPicker extends HTMLElement {
  connectedCallback() {
    if (this.childElementCount) return;
    this.innerHTML = `<details style="margin:1rem 0;text-align:left">
      <summary style="cursor:pointer;font-weight:700;padding:.65rem 0">Copy the four-step AI setup prompt</summary>
      <p role="note" style="color:#ffda84;background:#221e16;padding:.8rem;border-radius:.6rem;font-weight:700"></p>
      <p data-choices style="font-size:1.05rem;font-weight:700;line-height:1.5"></p>
      <textarea aria-label="Research prompt" rows="6" readonly style="box-sizing:border-box;width:100%;padding:.8rem;color:white;background:#101418;border:1px solid #64748b;border-radius:.6rem"></textarea>
      <button type="button" style="padding:.65rem 1rem;margin:.5rem 0;border-radius:.6rem;background:#ffda84;color:#15181e;font-weight:700">Copy prompt</button>
      <span role="status"></span>
    </details>`;
    this.querySelector('p').textContent = signInNotice;
    this.querySelector('[data-choices]').textContent = signInChoices;
    const output = this.querySelector('textarea');
    output.value = PROVIDER_PROMPT;
    const status = this.querySelector('[role=status]');
    this.querySelector('button').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(output.value);
        status.textContent = 'Prompt copied';
      } catch {
        output.focus();
        output.select();
        status.textContent = 'Copy the selected text manually.';
      }
    });
  }
}
customElements.define('ck-provider-picker', ProviderPicker);
