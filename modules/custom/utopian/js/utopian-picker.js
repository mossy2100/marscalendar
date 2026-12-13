/**
 * @file
 * A date and time picker for the Utopian Calendar, styled as a flatpickr calendar.
 *
 * It builds the same markup as flatpickr, with flatpickr's CSS classes, so it looks the same as any flatpickr calendar
 * on the page. The grid is simpler than a Gregorian one: every month starts on Lunasol and has 4 weeks, the last sol of
 * a 27-sol month is blank, and Tucana 28 only appears in a long mir.
 *
 * Exposes Drupal.UtopianPicker.
 */

((Drupal) => {
  const U = Drupal.utopian;
  const SOLS_PER_WEEK = 7;
  const SQUARES = SOLS_PER_WEEK * 4;
  const MS_PER_SOL = U.MS_PER_ZODE * 10;

  // flatpickr's default month arrows.
  const PREV_ARROW =
    '<svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 17 17"><g></g><path d="M5.207 8.471l7.146 7.147-0.707 0.707-7.853-7.854 7.854-7.853 0.707 0.707-7.147 7.146z"></path></svg>';
  const NEXT_ARROW =
    '<svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 17 17"><g></g><path d="M13.207 8.472l-7.854 7.854-0.707-0.707 7.146-7.146-7.146-7.148 0.707-0.707 7.854 7.854z"></path></svg>';

  /**
   * Create an element with a class name.
   *
   * @param {string} tag
   *   The tag name, e.g. 'div'.
   * @param {string} className
   *   The class name, or '' for none.
   * @return {HTMLElement}
   *   The new element.
   */
  const el = (tag, className = '') => {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  };

  /**
   * Compare two Utopian dates (mir, month and sol of the month), ignoring the time.
   *
   * @param {object} a
   *   The first date.
   * @param {object} b
   *   The second date.
   * @return {number}
   *   Negative if a is earlier, positive if a is later, 0 if the same date.
   */
  const compareDates = (a, b) =>
    a.mir - b.mir || a.month - b.month || a.solOfMonth - b.solOfMonth;

  /**
   * Compare two Utopian datetimes.
   *
   * @param {object} a
   *   The first datetime.
   * @param {object} b
   *   The second datetime.
   * @return {number}
   *   Negative if a is earlier, positive if a is later, 0 if they're the same.
   */
  const compare = (a, b) => compareDates(a, b) || a.mils - b.mils;

  /**
   * Format a Utopian datetime for the input, without a time zone offset.
   *
   * @param {object} dt
   *   The datetime, with mir, month, solOfMonth and mils.
   * @return {string}
   *   The formatted datetime, e.g. M 222/02/13 674.76.
   */
  const formatValue = (dt) => U.formatUtopian({ ...dt, timeZone: 0 }, false);

  /**
   * Build a flatpickr number input: a text box with up and down arrows.
   *
   * @param {string} className
   *   flatpickr's class for the input, e.g. 'cur-year' or 'flatpickr-hour'.
   * @param {string} label
   *   The accessible name of the input.
   * @return {{wrapper: HTMLElement, input: HTMLInputElement, up: HTMLElement, down: HTMLElement}}
   *   The wrapper element, the text box, and the up and down arrows.
   */
  const numInput = (className, label) => {
    const wrapper = el('div', 'numInputWrapper');
    const input = el('input', `numInput ${className}`);
    input.type = 'number';
    input.step = '1';
    input.setAttribute('aria-label', label);
    const up = el('span', 'arrowUp');
    const down = el('span', 'arrowDown');
    wrapper.append(input, up, down);
    return { wrapper, input, up, down };
  };

  /**
   * A Utopian date and time picker attached to a text input.
   */
  class UtopianPicker {
    /**
     * @param {HTMLInputElement} input
     *   The text input holding the datetime, in the form M {mir}/{month}/{sol} {mil}.{tal}, e.g. M 222/02/13 674.76.
     * @param {object} options
     *   The picker options.
     * @param {function(object)} options.onChange
     *   Called with the new datetime (mir, month, solOfMonth and mils) when the user changes it.
     * @param {function(number)} [options.onTimeZone]
     *   Called with the time zone (-5..5, in zodes from MTC) when the user types a datetime with an offset, before
     *   onChange, so the owner can switch to that time zone first.
     */
    constructor(input, { onChange, onTimeZone = () => {} }) {
      this.input = input;
      this.onChange = onChange;
      this.onTimeZone = onTimeZone;
      this.value = { mir: 0, month: 1, solOfMonth: 1, mils: 0 };
      this.view = { mir: 0, month: 1 };
      this.min = null;
      this.max = null;
      this.today = null;
      this.isOpen = false;

      this.build();
      this.bindEvents();
    }

    /**
     * Build the calendar's markup, using flatpickr's classes.
     */
    build() {
      const calendar = el(
        'div',
        'flatpickr-calendar animate hasTime utopian-picker',
      );
      calendar.tabIndex = -1;
      calendar.setAttribute('role', 'dialog');
      calendar.setAttribute(
        'aria-label',
        Drupal.t('Choose a Utopian date and time'),
      );

      // Month navigation, month menu and mir box.
      const months = el('div', 'flatpickr-months');
      this.prev = el('span', 'flatpickr-prev-month');
      this.prev.innerHTML = PREV_ARROW;
      this.prev.setAttribute('role', 'button');
      this.prev.setAttribute('aria-label', Drupal.t('Previous month'));
      this.next = el('span', 'flatpickr-next-month');
      this.next.innerHTML = NEXT_ARROW;
      this.next.setAttribute('role', 'button');
      this.next.setAttribute('aria-label', Drupal.t('Next month'));

      const month = el('div', 'flatpickr-month');
      const current = el('div', 'flatpickr-current-month');
      this.monthSelect = el('select', 'flatpickr-monthDropdown-months');
      this.monthSelect.setAttribute('aria-label', Drupal.t('Month'));
      for (let m = 1; m <= U.MONTHS_PER_MIR; m++) {
        this.monthSelect.add(
          new Option(U.utopianMonthName(m), String(m), false, false),
        );
        this.monthSelect.options[m - 1].className =
          'flatpickr-monthDropdown-month';
      }
      this.mir = numInput('cur-year', Drupal.t('Mir'));
      current.append(this.monthSelect, this.mir.wrapper);
      month.append(current);
      months.append(this.prev, month, this.next);

      // Sol names and the grid of sols.
      const inner = el('div', 'flatpickr-innerContainer');
      const rContainer = el('div', 'flatpickr-rContainer');
      const weekdays = el('div', 'flatpickr-weekdays');
      const weekdayContainer = el('div', 'flatpickr-weekdaycontainer');
      for (let s = 1; s <= SOLS_PER_WEEK; s++) {
        const name = U.utopianSolName(s);
        const weekday = el('span', 'flatpickr-weekday');
        weekday.textContent = name.slice(0, 3);
        weekday.title = name;
        weekdayContainer.append(weekday);
      }
      weekdays.append(weekdayContainer);

      const days = el('div', 'flatpickr-days');
      this.dayContainer = el('div', 'dayContainer');
      this.dayContainer.setAttribute('role', 'grid');
      this.days = [];
      for (let sol = 1; sol <= SQUARES; sol++) {
        const day = el('span', 'flatpickr-day');
        day.dataset.sol = String(sol);
        day.setAttribute('role', 'gridcell');
        this.days.push(day);
        this.dayContainer.append(day);
      }
      days.append(this.dayContainer);
      rContainer.append(weekdays, days);
      inner.append(rContainer);

      // Time of sol: mils and tals, laid out like flatpickr's hours and minutes.
      const time = el('div', 'flatpickr-time time24hr');
      this.mils = numInput('flatpickr-hour', Drupal.t('Mils'));
      this.tals = numInput('flatpickr-minute', Drupal.t('Tals'));
      const separator = el('span', 'flatpickr-time-separator');
      separator.textContent = '.';
      time.append(this.mils.wrapper, separator, this.tals.wrapper);

      calendar.append(months, inner, time);
      this.calendar = calendar;
      document.body.append(calendar);
    }

    /**
     * Attach the event handlers.
     */
    bindEvents() {
      // The input.
      this.input.addEventListener('focus', () => this.open());
      this.input.addEventListener('click', () => this.open());
      this.input.addEventListener('change', () => this.applyTyped());
      this.input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          this.applyTyped();
          this.close();
        } else if (event.key === 'Escape') {
          this.close();
        } else if (event.key === 'ArrowDown' && this.isOpen) {
          event.preventDefault();
          this.focusDay();
        }
      });

      // Close when clicking outside the input and the calendar.
      document.addEventListener('mousedown', (event) => {
        if (
          this.isOpen &&
          !this.calendar.contains(event.target) &&
          event.target !== this.input
        ) {
          this.close();
        }
      });
      window.addEventListener('resize', () => this.isOpen && this.position());

      // Month navigation.
      this.prev.addEventListener('click', () => this.changeMonth(-1));
      this.next.addEventListener('click', () => this.changeMonth(1));
      this.monthSelect.addEventListener('change', () => {
        this.view.month = parseInt(this.monthSelect.value, 10);
        this.render();
      });
      const setMir = () => {
        const mir = parseInt(this.mir.input.value, 10);
        if (!Number.isNaN(mir)) {
          this.view.mir = this.clampMir(mir);
          this.render();
        }
      };
      this.mir.input.addEventListener('change', setMir);
      this.mir.input.addEventListener(
        'keyup',
        (event) => event.key === 'Enter' && setMir(),
      );
      this.mir.up.addEventListener('click', () => this.changeMir(1));
      this.mir.down.addEventListener('click', () => this.changeMir(-1));

      // Choosing a sol.
      this.dayContainer.addEventListener('click', (event) => {
        const day = event.target.closest('.flatpickr-day');
        if (
          day &&
          !day.classList.contains('flatpickr-disabled') &&
          !day.classList.contains('hidden')
        ) {
          this.selectSol(parseInt(day.dataset.sol, 10));
        }
      });
      this.dayContainer.addEventListener('keydown', (event) =>
        this.onGridKey(event),
      );

      // Time of sol.
      const setTime = () => {
        const mils = Math.min(
          Math.max(parseInt(this.mils.input.value, 10) || 0, 0),
          999,
        );
        const tals = Math.min(
          Math.max(parseInt(this.tals.input.value, 10) || 0, 0),
          99,
        );
        this.commit({ ...this.value, mils: mils + tals / 100 });
      };
      this.mils.input.addEventListener('change', setTime);
      this.tals.input.addEventListener('change', setTime);
      this.mils.up.addEventListener('click', () => this.stepTime(1000));
      this.mils.down.addEventListener('click', () => this.stepTime(-1000));
      this.tals.up.addEventListener('click', () => this.stepTime(10));
      this.tals.down.addEventListener('click', () => this.stepTime(-10));

      this.calendar.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          this.close();
          this.input.focus();
        }
      });
    }

    /**
     * Set the datetime shown, without calling onChange.
     *
     * @param {object} dt
     *   The datetime: mir, month, solOfMonth and mils.
     */
    setValue(dt) {
      this.value = {
        mir: dt.mir,
        month: dt.month,
        solOfMonth: dt.solOfMonth,
        mils: dt.mils,
      };
      this.view = { mir: dt.mir, month: dt.month };
      this.input.value = formatValue(this.value);
      this.render();
    }

    /**
     * Set the earliest and latest datetimes that can be chosen.
     *
     * @param {object|null} min
     *   The earliest datetime that can be chosen, or null for no limit.
     * @param {object|null} max
     *   The latest datetime that can be chosen, or null for no limit.
     */
    setLimits(min, max) {
      this.min = min;
      this.max = max;
      this.mir.input.min = min ? String(min.mir) : '';
      this.mir.input.max = max ? String(max.mir) : '';
      this.render();
    }

    /**
     * Set the date to highlight as today.
     *
     * @param {object} dt
     *   Today's date, with mir, month and solOfMonth.
     */
    setToday(dt) {
      this.today = dt;
      this.render();
    }

    /**
     * Open the calendar below (or, if there's no room, above) the input.
     */
    open() {
      if (this.isOpen) {
        return;
      }
      this.view = { mir: this.value.mir, month: this.value.month };
      this.render();
      this.calendar.classList.add('open');
      this.isOpen = true;
      this.position();
    }

    /**
     * Close the calendar.
     */
    close() {
      this.calendar.classList.remove('open');
      this.isOpen = false;
    }

    /**
     * Position the calendar next to the input.
     */
    position() {
      const rect = this.input.getBoundingClientRect();
      const height = this.calendar.offsetHeight;
      const width = this.calendar.offsetWidth;
      const below = window.innerHeight - rect.bottom;
      const showAbove = below < height + 4 && rect.top > height + 4;
      const top = showAbove ? rect.top - height - 2 : rect.bottom + 2;
      const left = Math.max(
        4,
        Math.min(rect.left, document.documentElement.clientWidth - width - 4),
      );
      this.calendar.style.top = `${top + window.scrollY}px`;
      this.calendar.style.left = `${left + window.scrollX}px`;
      this.calendar.classList.toggle('arrowTop', !showAbove);
      this.calendar.classList.toggle('arrowBottom', showAbove);
      this.calendar.classList.add('arrowLeft');
    }

    /**
     * Keep a mir within the limits.
     *
     * @param {number} mir
     *   The mir.
     * @return {number}
     *   The mir, moved to the nearest limit if it was outside them.
     */
    clampMir(mir) {
      let result = mir;
      if (this.min && result < this.min.mir) {
        result = this.min.mir;
      }
      if (this.max && result > this.max.mir) {
        result = this.max.mir;
      }
      return result;
    }

    /**
     * Keep a datetime within the limits.
     *
     * @param {object} dt
     *   The datetime.
     * @return {object}
     *   The datetime, or a copy of the nearest limit if it was outside them.
     */
    clamp(dt) {
      if (this.min && compare(dt, this.min) < 0) {
        return { ...this.min };
      }
      if (this.max && compare(dt, this.max) > 0) {
        return { ...this.max };
      }
      return dt;
    }

    /**
     * Check if a date is outside the limits.
     *
     * @param {object} date
     *   The date, with mir, month and solOfMonth.
     * @return {boolean}
     *   True if the date is before the earliest or after the latest allowed date.
     */
    isDisabled(date) {
      return Boolean(
        (this.min && compareDates(date, this.min) < 0) ||
        (this.max && compareDates(date, this.max) > 0),
      );
    }

    /**
     * Show the previous or next month.
     *
     * @param {number} delta
     *   -1 or 1.
     */
    changeMonth(delta) {
      let { mir, month } = this.view;
      month += delta;
      if (month < 1) {
        month = U.MONTHS_PER_MIR;
        mir -= 1;
      } else if (month > U.MONTHS_PER_MIR) {
        month = 1;
        mir += 1;
      }
      if (
        this.isDisabled({
          mir,
          month,
          solOfMonth: delta < 0 ? U.solsInMonth(mir, month) : 1,
        })
      ) {
        return;
      }
      this.view = { mir, month };
      this.render();
    }

    /**
     * Show the same month in the previous or next mir.
     *
     * @param {number} delta
     *   -1 or 1.
     */
    changeMir(delta) {
      this.view.mir = this.clampMir(this.view.mir + delta);
      this.render();
    }

    /**
     * Choose a sol in the month being shown, keeping the time of sol.
     *
     * @param {number} sol
     *   The sol of the month (1..28).
     */
    selectSol(sol) {
      this.commit({
        ...this.value,
        mir: this.view.mir,
        month: this.view.month,
        solOfMonth: sol,
      });
      this.focusDay();
    }

    /**
     * Step the time of sol by a number of microsols, wrapping within the sol.
     *
     * @param {number} microsols
     *   The number of microsols to step by. Negative steps back.
     */
    stepTime(microsols) {
      const total = Math.round(this.value.mils * 1000) + microsols;
      const wrapped = ((total % 1000000) + 1000000) % 1000000;
      this.commit({ ...this.value, mils: wrapped / 1000 });
    }

    /**
     * Apply a new datetime chosen by the user, and report it.
     *
     * @param {object} dt
     *   The datetime, with mir, month, solOfMonth and mils.
     */
    commit(dt) {
      this.setValue(this.clamp(dt));
      this.onChange({ ...this.value });
    }

    /**
     * Apply the datetime typed into the input, or restore the previous one if it isn't valid.
     *
     * A typed time zone offset is passed to onTimeZone first, so the datetime is read in that time zone.
     */
    applyTyped() {
      const parsed = U.parseUtopian(this.input.value);
      if (parsed) {
        const { timeZone, ...dt } = parsed;
        if (timeZone !== undefined) {
          this.onTimeZone(timeZone);
        }
        this.commit(dt);
      } else {
        this.input.value = formatValue(this.value);
      }
    }

    /**
     * Move the keyboard focus to a sol, or to the selected or first available sol.
     *
     * @param {number} [sol]
     *   The sol of the month (1..28). If omitted, the selected sol, or the first available sol if none is selected.
     */
    focusDay(sol) {
      const target = sol
        ? this.days[sol - 1]
        : this.dayContainer.querySelector(
            '.flatpickr-day.selected:not(.hidden)',
          ) ||
          this.dayContainer.querySelector(
            '.flatpickr-day:not(.hidden):not(.flatpickr-disabled)',
          );
      if (target) {
        this.days.forEach((day) => {
          day.tabIndex = -1;
        });
        target.tabIndex = 0;
        target.focus();
      }
    }

    /**
     * Move around the grid with the keyboard.
     *
     * Arrow keys move by a sol or a week, Page Up and Page Down by a month, and with Shift by a mir. Enter or Space
     * chooses the focused sol.
     *
     * @param {KeyboardEvent} event
     *   The keydown event.
     */
    onGridKey(event) {
      const day = event.target.closest('.flatpickr-day');
      if (!day) {
        return;
      }
      const sol = parseInt(day.dataset.sol, 10);
      const steps = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: -SOLS_PER_WEEK,
        ArrowDown: SOLS_PER_WEEK,
      };

      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!day.classList.contains('flatpickr-disabled')) {
          this.selectSol(sol);
        }
      } else if (event.key in steps) {
        event.preventDefault();
        // Step by sols through real dates, so the focus can cross into the next or previous month.
        const start = U.utopianToTimestamp({
          mir: this.view.mir,
          month: this.view.month,
          solOfMonth: sol,
          mils: 500,
        });
        const target = U.timestampToUtopian(
          start + steps[event.key] * MS_PER_SOL,
        );
        if (!this.isDisabled(target)) {
          this.view = { mir: target.mir, month: target.month };
          this.render();
          this.focusDay(target.solOfMonth);
        }
      } else if (event.key === 'PageUp' || event.key === 'PageDown') {
        event.preventDefault();
        const delta = event.key === 'PageUp' ? -1 : 1;
        if (event.shiftKey) {
          this.changeMir(delta);
        } else {
          this.changeMonth(delta);
        }
        this.focusDay(
          Math.min(sol, U.solsInMonth(this.view.mir, this.view.month)),
        );
      }
    }

    /**
     * Size the month menu to the selected month's name.
     *
     * Some month names, like Camelopardalis, are much longer than any Gregorian one. Sized to the longest name, the menu
     * would push the mir box out of view.
     */
    sizeMonthSelect() {
      const style = window.getComputedStyle(this.monthSelect);
      const context = (this.canvas ||=
        document.createElement('canvas')).getContext('2d');
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const { text } = this.monthSelect.options[this.monthSelect.selectedIndex];
      const padding =
        parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      // Room for the menu's arrow.
      this.monthSelect.style.width = `${Math.ceil(context.measureText(text).width + padding + 26)}px`;
    }

    /**
     * Redraw the calendar for the month being shown.
     */
    render() {
      const { mir, month } = this.view;
      this.monthSelect.value = String(month);
      Array.from(this.monthSelect.options).forEach((option) => {
        const m = parseInt(option.value, 10);
        option.disabled =
          this.isDisabled({
            mir,
            month: m,
            solOfMonth: U.solsInMonth(mir, m),
          }) && this.isDisabled({ mir, month: m, solOfMonth: 1 });
      });
      this.mir.input.value = String(mir);
      this.sizeMonthSelect();

      const solsInMonth = U.solsInMonth(mir, month);
      const prevMonth =
        month === 1
          ? { mir: mir - 1, month: U.MONTHS_PER_MIR }
          : { mir, month: month - 1 };
      const nextMonth =
        month === U.MONTHS_PER_MIR
          ? { mir: mir + 1, month: 1 }
          : { mir, month: month + 1 };
      this.prev.classList.toggle(
        'flatpickr-disabled',
        this.isDisabled({
          ...prevMonth,
          solOfMonth: U.solsInMonth(prevMonth.mir, prevMonth.month),
        }),
      );
      this.next.classList.toggle(
        'flatpickr-disabled',
        this.isDisabled({ ...nextMonth, solOfMonth: 1 }),
      );

      const monthName = U.utopianMonthName(month);
      this.days.forEach((day, index) => {
        const sol = index + 1;
        const date = { mir, month, solOfMonth: sol };
        const exists = sol <= solsInMonth;
        day.textContent = exists ? String(sol) : '';
        day.classList.toggle('hidden', !exists);
        day.classList.toggle(
          'selected',
          exists && compareDates(date, this.value) === 0,
        );
        day.classList.toggle(
          'today',
          exists && Boolean(this.today) && compareDates(date, this.today) === 0,
        );
        day.classList.toggle(
          'flatpickr-disabled',
          exists && this.isDisabled(date),
        );
        if (exists) {
          day.setAttribute(
            'aria-label',
            `${U.utopianSolName(((sol - 1) % SOLS_PER_WEEK) + 1)}, ${monthName} ${sol}, M ${mir}`,
          );
          day.setAttribute(
            'aria-selected',
            String(day.classList.contains('selected')),
          );
        } else {
          day.removeAttribute('aria-label');
          day.removeAttribute('aria-selected');
        }
        if (day.classList.contains('today')) {
          day.setAttribute('aria-current', 'date');
        } else {
          day.removeAttribute('aria-current');
        }
        day.tabIndex = -1;
      });
      const focusable =
        this.dayContainer.querySelector(
          '.flatpickr-day.selected:not(.hidden)',
        ) ||
        this.dayContainer.querySelector(
          '.flatpickr-day:not(.hidden):not(.flatpickr-disabled)',
        );
      if (focusable) {
        focusable.tabIndex = 0;
      }

      // Truncate to the tal, as formatMarsTime() does.
      const tals = Math.floor(Math.round(this.value.mils * 1000) / 10);
      this.mils.input.value = U.padDigits(Math.floor(tals / 100), 3);
      this.tals.input.value = U.padDigits(tals % 100, 2);
    }
  }

  Drupal.UtopianPicker = UtopianPicker;
})(Drupal);
