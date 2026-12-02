import template from '../toast.html' with { type: 'text' };
import styles from '../toast.css' with { type: 'text' };

export const solidToast = {
  templates: { 'solid-toast': template },
  styles: { 'solid-toast': styles },
  behaviors: {
    solidToast(element) {
      this.runtime.solidToastElements ??= new Set();
      this.runtime.solidToastElements.add(element);
      this.runtime.solidToastElement = element;
      const rememberFocus = (event) => {
        if (!element.contains(event.relatedTarget)) {
          this.runtime.solidToastReturn = event.relatedTarget;
        }
      };
      element.addEventListener('focusin', rememberFocus);
      return () => {
        clearTimeout(this.runtime.solidToastTimer);
        element.removeEventListener('focusin', rememberFocus);
        this.runtime.solidToastElements?.delete(element);
        if (this.runtime.solidToastElement === element) {
          this.runtime.solidToastElement =
            [...(this.runtime.solidToastElements || [])].at(-1) ?? null;
        }
      };
    }
  },
  commands: {
    solidDismissToast() {
      this.actions.solidHideToast();
    },
    // Runs the notice's action, such as Undo, once.
    solidToastAction() {
      const run = this.runtime.solidToastAction;
      this.actions.solidHideToast();
      return run?.();
    }
  },
  actions: {
    // action: { label, run } adds a button to the notice, e.g. Undo.
    // progress: true (indeterminate dots) or { value, max } (determinate bar).
    solidNotify(
      text,
      { persistent = false, title = '', action = null, progress = null } = {}
    ) {
      // Keep a failure available while background work reports success.
      if (this.runtime.solidToastPersistent && !persistent && !progress && text) {
        return;
      }
      this.runtime.solidToastPersistent = persistent;
      this.runtime.solidToastProgress = Boolean(progress);
      clearTimeout(this.runtime.solidToastTimer);
      if (!text) {
        this.actions.solidHideToast();
        return;
      }
      const determinate = Boolean(
        progress && typeof progress === 'object' &&
        Number.isFinite(progress.max) && progress.max > 0
      );
      this.data.solidNotice.title = title;
      this.data.solidNotice.text = text;
      this.runtime.solidToastAction = action?.run ?? null;
      this.data.solidNotice.actionLabel = action?.label ?? '';
      this.data.solidNotice.action = { hidden: action ? null : '' };
      this.data.solidNotice.progressBar = determinate
        ? {
            hidden: null,
            value: String(Math.min(progress.value ?? 0, progress.max)),
            max: String(progress.max)
          }
        : { hidden: '', value: '0', max: '1' };
      this.data.solidNotice.progressDots = {
        hidden: progress && !determinate ? null : ''
      };
      this.data.solidNotice.visibility = {
        hidden: null,
        inert: null,
        'data-solid-closing': null,
        'data-solid-toast-closing': null
      };
      if (!persistent && !progress) {
        this.runtime.solidToastTimer = setTimeout(
          () => this.actions.solidExpireToast(),
          8000
        );
      }
    },
    // Hides a progress notice if no completion or error notice replaced it.
    solidClearProgress() {
      if (this.runtime.solidToastProgress) {
        this.actions.solidHideToast();
      }
    },
    solidExpireToast() {
      const elements = this.runtime.solidToastElements?.size
        ? [...this.runtime.solidToastElements]
        : this.runtime.solidToastElement
          ? [this.runtime.solidToastElement]
          : [];
      if (elements.some((element) => element.matches(':hover, :focus-within'))) {
        this.runtime.solidToastTimer = setTimeout(
          () => this.actions.solidExpireToast(),
          1000
        );
        return;
      }
      this.actions.solidHideToast();
    },
    solidHideToast() {
      this.runtime.solidToastPersistent = false;
      this.runtime.solidToastProgress = false;
      clearTimeout(this.runtime.solidToastTimer);
      const elements = this.runtime.solidToastElements?.size
        ? [...this.runtime.solidToastElements]
        : this.runtime.solidToastElement
          ? [this.runtime.solidToastElement]
          : [];
      for (const element of elements) {
        if (element.contains(document.activeElement)) {
          this.runtime.solidToastReturn?.focus({ preventScroll: true });
        }
      }
      const visible = elements.some((element) => !element.hidden);
      if (
        !visible ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        this.actions.solidFinishToast();
        return;
      }
      this.data.solidNotice.visibility = {
        hidden: null,
        inert: '',
        'data-solid-closing': '',
        'data-solid-toast-closing': ''
      };
      this.runtime.solidToastTimer = setTimeout(
        () => this.actions.solidFinishToast(),
        300
      );
    },
    solidFinishToast() {
      this.data.solidNotice.visibility = {
        hidden: '',
        inert: null,
        'data-solid-closing': null,
        'data-solid-toast-closing': null
      };
      this.data.solidNotice.title = '';
      this.data.solidNotice.text = '';
      this.runtime.solidToastAction = null;
      this.data.solidNotice.actionLabel = '';
      this.data.solidNotice.action = { hidden: '' };
      this.data.solidNotice.progressBar = { hidden: '', value: '0', max: '1' };
      this.data.solidNotice.progressDots = { hidden: '' };
    }
  }
};
