import template from '../confirm.html' with { type: 'text' };
import styles from '../confirm.css' with { type: 'text' };

export const solidConfirm = {
  templates: { 'solid-confirm': template },
  styles: { 'solid-confirm': styles },
  behaviors: {
    solidConfirm(dialog) {
      this.runtime.solidConfirmDialog = dialog;
      const cancel = (event) => {
        if (event.defaultPrevented) {
          return;
        }
        event.preventDefault();
        this.actions.solidResolveConfirm(false);
      };
      const close = () => {
        const finish = this.runtime.solidConfirmResolve;
        if (finish) {
          this.runtime.solidConfirmResolve = null;
          finish(false);
        }
      };
      dialog.addEventListener('cancel', cancel);
      dialog.addEventListener('close', close);
      return () => {
        dialog.removeEventListener('cancel', cancel);
        dialog.removeEventListener('close', close);
        for (const animation of dialog.getAnimations()) {
          animation.cancel();
        }
        close();
      };
    }
  },
  commands: {
    solidAcceptConfirm() {
      return this.actions.solidResolveConfirm(true);
    },
    solidCancelConfirm() {
      return this.actions.solidResolveConfirm(false);
    }
  },
  actions: {
    async solidConfirm({
      context = '',
      title = 'confirm',
      message = '',
      detail = '',
      confirmLabel = 'Confirm',
      cancelLabel = 'Cancel',
      danger = false,
      focus = danger ? 'cancel' : 'accept'
    } = {}) {
      const dialog = this.runtime.solidConfirmDialog ??
        this.container?.querySelector?.('.solid-confirm-dialog');
      if (!dialog) {
        throw new Error('solid-design: Confirmation dialog is not available.');
      }
      if (this.runtime.solidConfirmResolve) {
        const previous = this.runtime.solidConfirmResolve;
        this.runtime.solidConfirmResolve = null;
        previous(false);
      }
      this.data.solidConfirm = {
        context,
        title,
        message,
        detail,
        detailState: { hidden: detail ? null : '' },
        confirmLabel,
        cancelLabel,
        accept: {
          class: danger
            ? 'solid-button solid-confirm-accept solid-confirm-danger'
            : 'solid-button solid-button-primary solid-confirm-accept'
        }
      };
      if (this.binding?.whenIdle) {
        await this.binding.whenIdle();
      }
      const decision = new Promise((resolve) => {
        this.runtime.solidConfirmResolve = resolve;
      });
      const opening = this.actions.solidOpenDialog(dialog);
      const target = dialog.querySelector(
        focus === 'cancel' ? '.solid-confirm-cancel' : '.solid-confirm-accept'
      );
      target?.focus({ preventScroll: true });
      await opening;
      return decision;
    },
    async solidResolveConfirm(accepted) {
      const finish = this.runtime.solidConfirmResolve;
      this.runtime.solidConfirmResolve = null;
      const dialog = this.runtime.solidConfirmDialog ??
        this.container?.querySelector?.('.solid-confirm-dialog');
      if (dialog?.open) {
        await this.actions.solidCloseDialog(dialog);
      }
      finish?.(Boolean(accepted));
    }
  }
};
