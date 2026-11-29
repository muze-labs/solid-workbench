import styles from '../list-details.css' with { type: 'text' };
import search from '../search.css' with { type: 'text' };

export const solidListDetails = {
  styles: {
    'solid-list-details': styles,
    'solid-search': search
  },
  shortcuts: {
    'solidSections.arrowdown': function (event) {
      return this.actions.solidMoveSection(event, 1);
    },
    'solidSections.arrowup': function (event) {
      return this.actions.solidMoveSection(event, -1);
    },
    'solidSections.home': function (event) {
      return this.actions.solidMoveSection(event, 'first');
    },
    'solidSections.end': function (event) {
      return this.actions.solidMoveSection(event, 'last');
    },
    'solidSections.tab': function (event) {
      return this.actions.solidSectionControls(event);
    },
    'solidSections.Shift+tab': function (event) {
      return this.actions.solidReturnSection(event);
    }
  },
  actions: {
    solidMoveSection(event, direction) {
      if (!this.container.contains(event.target)) {
        return true;
      }
      const list = event.target.closest('[data-solid-sections]');
      const current = event.target.closest('button');
      if (!list || !current) {
        return true;
      }
      const buttons = [];
      for (const button of list.querySelectorAll('button')) {
        if (!button.matches(':disabled') && button.getClientRects().length) {
          buttons.push(button);
        }
      }
      const index = buttons.indexOf(current);
      if (index === -1 || !buttons.length) {
        return true;
      }
      if (direction === 'first' || direction === 'last') {
        const button = direction === 'first' ? buttons[0] : buttons.at(-1);
        button.focus();
        return;
      }
      let next = index + direction;
      if (next < 0) {
        next = buttons.length - 1;
      }
      else if (next === buttons.length) {
        next = 0;
      }
      buttons[next].focus();
    },
    solidFirstSectionControl(layout) {
      const details = layout.querySelector('.solid-detail, .ds-panels-details');
      const controls =
        details?.querySelectorAll(
          'input, select, textarea, button, a[href], [tabindex]'
        ) || [];
      for (const control of controls) {
        if (
          control.tabIndex >= 0 &&
          !control.matches(':disabled') &&
          !control.classList.contains('solid-list-back') &&
          !control.closest('[inert]') &&
          control.getClientRects().length
        ) {
          return control;
        }
      }
    },
    solidSectionControls(event) {
      if (
        !this.container.contains(event.target) ||
        !event.target.closest('[data-solid-sections] button')
      ) {
        return true;
      }
      const layout = event.target.closest('.solid-list-detail, .solid-list-details');
      const control = this.actions.solidFirstSectionControl(layout);
      if (!control) {
        return true;
      }
      control.closest('.solid-detail')?.scrollIntoView({
        block: 'nearest', inline: 'start', behavior: 'instant'
      });
      control.focus();
    },
    solidReturnSection(event) {
      if (!this.container.contains(event.target)) {
        return true;
      }
      const layout = event.target.closest('.solid-list-detail, .solid-list-details');
      if (!layout) {
        return true;
      }
      const detail = event.target.closest('.solid-detail, .ds-panels-details');
      const back = detail?.querySelector('.solid-list-back');
      const fromHeading = event.target.matches('h2[tabindex="-1"]') &&
        detail && !back?.getClientRects().length;
      if (!fromHeading &&
          event.target !== this.actions.solidFirstSectionControl(layout)) {
        return true;
      }
      const selected = [...layout.querySelectorAll(
        '[data-solid-sections] [aria-current="page"], [data-solid-sections] [aria-current="true"]'
      )].find((item) => item.getClientRects().length);
      if (!selected) {
        return true;
      }
      (selected.closest('.solid-master') || selected).scrollIntoView({
        block: 'nearest', inline: 'start', behavior: 'instant'
      });
      selected.focus({ preventScroll: true });
    }
  },
  commands: {
    solidShowList(button) {
      const layout = button.closest('.solid-list-detail, .solid-list-details');
      const master = layout.querySelector('.solid-master, .ds-panels-list');
      master.scrollIntoView({ block: 'nearest', inline: 'start' });
      const selected = [...master.querySelectorAll('[aria-current="page"], [aria-current="true"]')]
        .find((item) => item.getClientRects().length);
      const fallback = master.querySelector('[role="tab"][aria-selected="true"]') ||
        master.querySelector('input, button, a');
      (selected || fallback)?.focus({
        preventScroll: true
      });
    }
  }
};
