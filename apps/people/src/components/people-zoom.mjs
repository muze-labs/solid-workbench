// Adapted from Solid Design's semantic-zoom.mjs. SimplyFlow owns the bar,
// grid and group headings. Only the visible list drives the shared model.
export const swbPeopleZoom = {
  commands: {
    solidPeopleIndex(button) {
      const pane = button.closest('.swb-recipient-picker, .swb-people-list');
      const root = pane.querySelector('.solid-semantic-zoom');
      return this.runtime.peopleZoom.get(root)?.toggle();
    },
    swb_zoomJump(button, letter) {
      const root = button.closest('.solid-semantic-zoom');
      this.runtime.peopleZoom.get(root).jump(letter);
    },
    swb_zoomBack(button) {
      const root = button.closest('.solid-semantic-zoom');
      this.runtime.peopleZoom.get(root).back();
    }
  },
  behaviors: {
    swb_peopleZoom(root) {
      const doc = root.ownerDocument;
      const box = root.closest(
        '.solid-people-picker-scroll, .solid-people-page-scroll'
      );
      if (!box) {
        return;
      }
      const list = root.querySelector('.solid-zoom-list');
      const bar = root.querySelector('.solid-zoom-bar');
      const toggle = bar.querySelector('.solid-zoom-open');
      const panel = bar.querySelector('.solid-zoom-panel');
      const history = [];
      const data = this.data;
      const binding = this.binding;
      let groups = [];
      let current;
      let open = false;
      let offset = 0;

      function edge() {
        const top = parseFloat(getComputedStyle(bar).top) || 0;
        return box.getBoundingClientRect().top + top + bar.offsetHeight;
      }
      function updateControls() {
        const letter = current.dataset.zoomKey;
        const previous = history.at(-1);
        data.swb_zoomLetter = letter;
        data.swb_zoomToggle = {
          'aria-expanded': String(open),
          'aria-label': letter + ' · Choose a letter'
        };
        data.swb_zoomReturn = {
          disabled: previous && !open ? null : '',
          'aria-label': previous ? 'Back to ' + previous.letter : 'Back'
        };
        data.swb_zoomPanel = { hidden: open ? null : '' };
      }
      function track(force = false) {
        if (!groups.length || !list.clientHeight) {
          return;
        }
        const position = edge() - list.getBoundingClientRect().top;
        const next = groups.findLast((group) =>
          group.offsetTop <= position + 1
        ) || groups[0];
        offset = position - next.offsetTop;
        if (next !== current || force) {
          current = next;
          updateControls();
        }
      }
      function close(focus = true) {
        open = false;
        list.inert = false;
        doc.removeEventListener('pointerdown', outside, true);
        if (current) {
          updateControls();
        }
        if (focus) {
          binding.whenIdle().then(() => {
            if (!open && root.isConnected) {
              toggle.focus({ preventScroll: true });
            }
          });
        }
      }
      function outside(event) {
        if (!bar.contains(event.target)) {
          close(false);
        }
      }
      function refresh() {
        const next = [...list.querySelectorAll(':scope > [data-zoom-key]')];
        if (next.length !== groups.length ||
            next.some((group, index) => group !== groups[index]) ||
            history.some((item) => !list.contains(item.anchor))) {
          history.length = 0;
          if (open) {
            close(false);
          }
          current = undefined;
          if (list.clientHeight && box.scrollTop > 0) {
            box.scrollTop = 0;
          }
        }
        groups = next;
        track(true);
      }
      function moveTo(node, distance = 0) {
        box.scrollBy({
          top: node.getBoundingClientRect().top - edge() + distance,
          behavior: 'instant'
        });
        track(true);
      }
      const controller = {
        toggle: async () => {
          if (open) {
            close();
            return;
          }
          refresh();
          if (!current || !list.clientHeight) {
            return;
          }
          if (bar.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom) {
            bar.scrollIntoView({ block: 'start', behavior: 'instant' });
          }
          const available = new Set(groups.map((group) => group.dataset.zoomKey));
          const letters = new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#', ...available]);
          data.solidPeopleIndexTiles = Array.from(letters, (letter) => ({
            letter,
            tile: {
              'aria-label': available.has(letter)
                ? 'Jump to ' + letter : 'No contacts under ' + letter,
              'aria-current': letter === current.dataset.zoomKey ? 'true' : null,
              disabled: available.has(letter) ? null : ''
            }
          }));
          open = true;
          list.inert = true;
          updateControls();
          doc.addEventListener('pointerdown', outside, true);
          await this.binding.whenIdle();
          if (open) {
            const selected = panel.querySelector('[aria-current]');
            selected?.focus({ preventScroll: true });
            panel.scrollTop = selected ? selected.offsetTop - panel.clientHeight / 2 : 0;
          }
        },
        jump(letter) {
          const group = groups.find((item) => item.dataset.zoomKey === letter);
          if (!open || !group) {
            return;
          }
          if (group !== current || Math.abs(offset) > 1) {
            const top = edge();
            const anchor = [...current.querySelectorAll('li')].find((item) =>
              item.getBoundingClientRect().bottom > top
            ) || current;
            history.push({
              anchor,
              letter: current.dataset.zoomKey,
              offset: top - anchor.getBoundingClientRect().top
            });
            moveTo(group);
          }
          close();
        },
        back() {
          const saved = history.pop();
          if (saved && list.contains(saved.anchor)) {
            moveTo(saved.anchor, saved.offset);
          }
          if (!history.length) {
            toggle.focus({ preventScroll: true });
          }
        }
      };
      this.runtime.peopleZoom ??= new WeakMap();
      this.runtime.peopleZoom.set(root, controller);

      function navigate(event) {
        if (!open) {
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
          return;
        }
        const keys = [...panel.querySelectorAll('button:enabled')];
        const index = keys.indexOf(event.target);
        if (index < 0) {
          return;
        }
        const step = {
          ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1
        }[event.key];
        let target;
        if (event.key === 'Home' || event.key === 'End') {
          target = event.key === 'Home' ? keys[0] : keys.at(-1);
        }
        else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          const row = event.target.offsetTop;
          const distance = (item) => Math.abs(item.offsetLeft - event.target.offsetLeft);
          target = keys.filter((item) => (item.offsetTop - row) * step > 0)
            .sort((a, b) => step * (a.offsetTop - b.offsetTop) ||
              distance(a) - distance(b))[0];
        }
        else if (step) {
          target = keys[index + step];
        }
        else {
          return;
        }
        event.preventDefault();
        target?.focus();
      }

      const events = new AbortController();
      const options = { signal: events.signal };
      root.addEventListener('keydown', navigate, options);
      root.addEventListener('focusout', (event) => {
        if (open && event.relatedTarget && !root.contains(event.relatedTarget)) {
          close(false);
        }
      }, options);
      box.addEventListener('scroll', () => track(), options);
      doc.addEventListener('solid-design-change', () => {
        if (current && list.clientHeight && offset >= -1) {
          moveTo(current, Math.min(offset, current.offsetHeight - 1));
        }
      }, options);
      const changes = new MutationObserver(refresh);
      changes.observe(list, {
        subtree: true, childList: true, attributeFilter: ['data-zoom-key']
      });
      const size = new ResizeObserver(() => {
        if (bar.offsetHeight) {
          root.style.setProperty('--solid-zoom-bar-height', bar.offsetHeight + 'px');
        }
        if (!list.clientHeight && open) {
          close(false);
        }
        track(true);
      });
      size.observe(list);
      size.observe(bar);
      refresh();
      return () => {
        events.abort();
        changes.disconnect();
        size.disconnect();
        doc.removeEventListener('pointerdown', outside, true);
        this.runtime.peopleZoom.delete(root);
      };
    }
  }
};
