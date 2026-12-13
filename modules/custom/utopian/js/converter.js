/**
 * @file
 * Datetime converter between the Gregorian and Utopian calendars.
 *
 * The Gregorian side uses flatpickr, and the Utopian side uses Drupal.UtopianPicker, which looks the same. Both sides
 * show one moment, held as a Unix timestamp, and changing a time zone redisplays that moment.
 */

((Drupal, once, flatpickr) => {
  const U = Drupal.utopian;
  const { fieldFinder, setOrdinal } = Drupal.utopianDom;

  /**
   * The earliest moment the converter accepts: the start of the Gregorian calendar, 15 October 1582, at midnight UTC.
   *
   * This is M -15/24/01 275.23 in MTC.
   */
  const MIN_TIMESTAMP = Date.UTC(1582, 9, 15);

  /**
   * The latest moment the converter accepts, near the end of the range of a JavaScript Date.
   */
  const MAX_TIMESTAMP = Date.UTC(275759, 11, 31, 23, 59, 59);

  /**
   * Format a Gregorian wall-clock datetime as YYYY-MM-DD hh:mm:ss.
   *
   * Used instead of flatpickr's own formatter, which can't show years after 9999.
   *
   * @param {Date} date
   *   The wall-clock datetime.
   * @return {string}
   *   The formatted datetime.
   */
  const formatEarth = (date) =>
    `${U.padDigits(date.getFullYear(), 4)}-${U.padDigits(date.getMonth() + 1, 2)}-${U.padDigits(date.getDate(), 2)} ${U.formatHms(
      date.getHours(),
      date.getMinutes(),
      date.getSeconds(),
    )}`;

  /**
   * Parse a Gregorian wall-clock datetime typed as YYYY-MM-DD, optionally followed by hh:mm or hh:mm:ss.
   *
   * Used instead of flatpickr's own parser, which only accepts four-digit years.
   *
   * @param {string} text
   *   The typed text.
   * @return {Date|undefined}
   *   The wall-clock datetime, or undefined if the text isn't a valid datetime.
   */
  const parseEarth = (text) => {
    const match =
      /^\s*(\d{1,6})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?)?\s*$/.exec(
        String(text),
      );
    if (!match) {
      return undefined;
    }
    const [year, month, day, hour, minute, second] = match
      .slice(1)
      .map((part) => parseInt(part || '0', 10));
    if (
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > U.daysInMonth(year, month) ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    ) {
      return undefined;
    }
    // Set the full year separately so that years 0..99 aren't mapped to 1900..1999.
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(hour, minute, second, 0);
    return date;
  };

  /**
   * Keep a moment within the limits.
   *
   * @param {number} timestamp
   *   The moment, as a Unix timestamp in milliseconds.
   * @return {number}
   *   The moment, moved to the nearest limit if it was outside them.
   */
  const clampTimestamp = (timestamp) =>
    Math.min(Math.max(timestamp, MIN_TIMESTAMP), MAX_TIMESTAMP);

  /**
   * A datetime converter bound to one converter element.
   */
  class Converter {
    /**
     * @param {HTMLElement} root
     *   The converter element.
     */
    constructor(root) {
      const field = fieldFinder(root);
      this.earth = {
        input: field('earth-datetime'),
        timeZone: field('earth-time-zone'),
        monthName: field('earth-month-name'),
        dayName: field('day-name'),
        dayOfWeek: field('day-of-week'),
        dayOfYear: field('day-of-year'),
      };
      this.mars = {
        input: field('mars-datetime'),
        timeZone: field('mars-time-zone'),
        monthName: field('mars-month-name'),
        solName: field('sol-name'),
        solOfWeek: field('sol-of-week'),
        solOfMir: field('sol-of-mir'),
      };

      // The moment both calendars show, as a Unix timestamp in milliseconds.
      this.instant = Date.now();

      this.earthPicker = flatpickr(this.earth.input, {
        enableTime: true,
        enableSeconds: true,
        time_24hr: true,
        allowInput: true,
        dateFormat: 'Y-m-d H:i:S',
        formatDate: formatEarth,
        // Typed dates outside the limits are moved to the nearest limit, rather than rejected.
        parseDate: (text) => {
          const date = parseEarth(text);
          return (
            date &&
            this.instantToEarth(clampTimestamp(this.earthToInstant(date)))
          );
        },
        // Invalid text is replaced by the previous datetime.
        errorHandler: () => {},
        onChange: (dates) => {
          if (dates.length) {
            this.setInstant(this.earthToInstant(dates[0]), 'earth');
          } else {
            this.show();
          }
        },
      });
      this.marsPicker = new Drupal.UtopianPicker(this.mars.input, {
        // A typed offset switches the time zone menu, and the picker's limits, before the datetime is applied.
        onTimeZone: (timeZone) => {
          this.mars.timeZone.value = String(timeZone);
          this.show('mars');
        },
        onChange: (dt) =>
          this.setInstant(
            U.utopianToTimestamp({ ...dt, timeZone: this.marsTimeZone() }),
            'mars',
          ),
      });

      // The Now button beside each picker sets both sides to now.
      root.querySelectorAll('[data-utopian="now"]').forEach((button) => {
        button.addEventListener('click', (event) => {
          event.preventDefault();
          this.reset();
        });
      });
      // Show the same moment in the newly selected time zone.
      this.earth.timeZone.addEventListener('change', () => this.show());
      this.mars.timeZone.addEventListener('change', () => this.show());

      this.reset();
    }

    /**
     * Set both calendars to the current datetime.
     */
    reset() {
      this.instant = Math.floor(Date.now() / 1000) * 1000;
      this.show();
    }

    /**
     * Check if the Gregorian side is in UTC rather than local time.
     *
     * @return {boolean}
     *   True if the Gregorian side is in UTC, false if it's in local time.
     */
    isUtc() {
      return this.earth.timeZone.value === 'utc';
    }

    /**
     * Get the selected Mars time zone.
     *
     * @return {number}
     *   The Mars time zone (-5..5), in zodes from MTC.
     */
    marsTimeZone() {
      return parseInt(this.mars.timeZone.value, 10) || 0;
    }

    /**
     * Convert a moment to the wall-clock Date that flatpickr shows, in the selected Earth time zone.
     *
     * flatpickr always works in local time, so in UTC mode the UTC date and time are copied into a local Date.
     *
     * @param {number} timestamp
     *   The moment, as a Unix timestamp in milliseconds.
     * @return {Date}
     *   The wall-clock Date for flatpickr.
     */
    instantToEarth(timestamp) {
      const date = new Date(timestamp);
      if (!this.isUtc()) {
        return date;
      }
      const wallClock = new Date(0);
      wallClock.setFullYear(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate(),
      );
      wallClock.setHours(
        date.getUTCHours(),
        date.getUTCMinutes(),
        date.getUTCSeconds(),
        0,
      );
      return wallClock;
    }

    /**
     * Convert a wall-clock Date from flatpickr to a moment, in the selected Earth time zone.
     *
     * @param {Date} wallClock
     *   The wall-clock Date from flatpickr.
     * @return {number}
     *   The moment, as a Unix timestamp in milliseconds.
     */
    earthToInstant(wallClock) {
      if (!this.isUtc()) {
        return wallClock.valueOf();
      }
      const date = new Date(0);
      date.setUTCFullYear(
        wallClock.getFullYear(),
        wallClock.getMonth(),
        wallClock.getDate(),
      );
      date.setUTCHours(
        wallClock.getHours(),
        wallClock.getMinutes(),
        wallClock.getSeconds(),
        0,
      );
      return date.valueOf();
    }

    /**
     * Change the moment shown, keeping it within the limits.
     *
     * @param {number} timestamp
     *   The new moment, as a Unix timestamp in milliseconds.
     * @param {string} source
     *   The side the change came from ('earth' or 'mars'), which doesn't need redrawing unless the moment was clamped.
     */
    setInstant(timestamp, source) {
      const clamped = clampTimestamp(timestamp);
      this.instant = clamped;
      this.show(clamped === timestamp ? source : null);
    }

    /**
     * Show the current moment on both sides.
     *
     * @param {string|null} [skip]
     *   A side whose picker shouldn't be redrawn, because the user just changed it.
     */
    show(skip = null) {
      // Gregorian.
      this.earthPicker.set('minDate', this.instantToEarth(MIN_TIMESTAMP));
      this.earthPicker.set('maxDate', this.instantToEarth(MAX_TIMESTAMP));
      if (skip !== 'earth') {
        this.earthPicker.setDate(this.instantToEarth(this.instant), false);
      }
      const parts = U.earthParts(new Date(this.instant), this.isUtc());
      this.earth.monthName.textContent = U.gregorianMonthName(parts.month);
      this.earth.dayName.textContent = U.gregorianDayName(parts.dayOfWeek);
      setOrdinal(this.earth.dayOfWeek, parts.dayOfWeek);
      setOrdinal(this.earth.dayOfYear, parts.dayOfYear);

      // Utopian.
      const timeZone = this.marsTimeZone();
      const dtMars = U.timestampToUtopian(this.instant, timeZone);
      this.marsPicker.setLimits(
        U.timestampToUtopian(MIN_TIMESTAMP, timeZone),
        U.timestampToUtopian(MAX_TIMESTAMP, timeZone),
      );
      this.marsPicker.setToday(U.timestampToUtopian(Date.now(), timeZone));
      if (skip !== 'mars') {
        this.marsPicker.setValue(dtMars);
      }
      this.mars.monthName.textContent = dtMars.monthName;
      this.mars.solName.textContent = dtMars.solName;
      setOrdinal(this.mars.solOfWeek, dtMars.solOfWeek);
      setOrdinal(this.mars.solOfMir, dtMars.solOfMir);
    }
  }

  /**
   * Initialise the datetime converter.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.utopianConverter = {
    attach(context) {
      once('utopian-converter', '.utopian-converter', context).forEach(
        (root) => new Converter(root),
      );
    },
  };
})(Drupal, once, flatpickr);
