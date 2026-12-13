/**
 * @file
 * Date and time functions for the Gregorian and Utopian calendars.
 *
 * Exposes Drupal.utopian, which the datetime converter and Mars clock use.
 * All functions are pure: nothing here touches the DOM.
 */

((Drupal, drupalSettings) => {
  // ---------------------------------------------------------------------------
  // Constants.

  const MS_PER_DAY = 86400000;

  const SECONDS_PER_SOL = 88775.244147;
  const MS_PER_SOL = SECONDS_PER_SOL * 1000;
  const MS_PER_ZODE = MS_PER_SOL / 10;
  const MS_PER_TAL = MS_PER_SOL / 1e5;
  const MS_PER_MICROSOL = MS_PER_SOL / 1e6;

  const SOLS_PER_LONG_WEEK = 7;
  const SOLS_PER_SHORT_MONTH = 27;
  const SOLS_PER_LONG_MONTH = 28;
  const SOLS_PER_SHORT_QUARTER = 167;
  const SOLS_PER_SHORT_MIR = 668;
  const SOLS_PER_LONG_MIR = 669;
  const SOLS_PER_MIR = 668.591;
  const SOLS_PER_KILOMIR = SOLS_PER_MIR * 1000;

  const MONTHS_PER_QUARTER = 6;
  const MONTHS_PER_MIR = 24;

  /**
   * Start of the Utopian epoch, as a Unix timestamp in milliseconds.
   *
   * @see https://marscalendar.com/epoch
   */
  const EPOCH_START = Date.UTC(1609, 2, 12, 19, 19, 18);

  /**
   * Gregorian month names, indexed 1..12.
   *
   * Generated from the 1st of each month in 2000.
   */
  const monthFormat = new Intl.DateTimeFormat('en', {
    month: 'long',
    timeZone: 'UTC',
  });
  const GREGORIAN_MONTH_NAMES = [
    undefined,
    ...Array.from({ length: 12 }, (_, i) =>
      monthFormat.format(Date.UTC(2000, i, 1)),
    ),
  ];

  /**
   * Gregorian day names, indexed 1..7 using ISO 8601 numbering (Monday = 1).
   *
   * Generated from 1..7 January 2024, which ran Monday..Sunday.
   */
  const dayFormat = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    timeZone: 'UTC',
  });
  const GREGORIAN_DAY_NAMES = [
    undefined,
    ...Array.from({ length: 7 }, (_, i) =>
      dayFormat.format(Date.UTC(2024, 0, i + 1)),
    ),
  ];

  /**
   * English ordinal plural rules, and the suffix for each plural category.
   */
  const ORDINAL_RULES = new Intl.PluralRules('en', { type: 'ordinal' });
  const ORDINAL_SUFFIXES = { one: 'st', two: 'nd', few: 'rd', other: 'th' };

  /**
   * Utopian month names (indexed 1..24) and sol names (indexed 1..7).
   *
   * Supplied by UtopianCalendar via drupalSettings, so the names are defined only once.
   */
  const { monthNames: UTOPIAN_MONTH_NAMES, solNames: UTOPIAN_SOL_NAMES } =
    drupalSettings.utopian;

  // ---------------------------------------------------------------------------
  // Number and string helpers.

  /**
   * Integer division, rounding towards negative infinity.
   *
   * @param {number} x
   *   The dividend.
   * @param {number} y
   *   The divisor.
   * @return {number}
   *   The quotient, rounded down.
   */
  const div = (x, y) => Math.floor(x / y);

  /**
   * Modulo that returns a result with the same sign as the divisor.
   *
   * @param {number} x
   *   The dividend.
   * @param {number} y
   *   The divisor.
   * @return {number}
   *   The remainder, from 0 up to (but not including) y.
   */
  const mod = (x, y) => x - div(x, y) * y;

  /**
   * Pad an integer with leading zeros to a minimum number of digits.
   *
   * @param {number} x
   *   The integer.
   * @param {number} digits
   *   The minimum number of digits.
   * @return {string}
   *   The padded integer.
   */
  const padDigits = (x, digits) =>
    `${x < 0 ? '-' : ''}${String(Math.abs(x)).padStart(digits, '0')}`;

  /**
   * Get the English ordinal suffix for an integer ('st', 'nd', 'rd' or 'th').
   *
   * @param {number} n
   *   The integer.
   * @return {string}
   *   The suffix.
   */
  const ordinalSuffix = (n) => ORDINAL_SUFFIXES[ORDINAL_RULES.select(n)];

  /**
   * Clamp an integer parsed from a string to a range, defaulting to the minimum.
   *
   * @param {string|undefined} value
   *   The string to parse, or undefined.
   * @param {number} max
   *   The maximum allowed value. The minimum is 0.
   * @return {number}
   *   The parsed integer, clamped to 0..max, or 0 if the string isn't a number.
   */
  const parseClamped = (value, max) => {
    const n = parseInt(value, 10);
    if (Number.isNaN(n) || n < 0) {
      return 0;
    }
    return Math.min(n, max);
  };

  // ---------------------------------------------------------------------------
  // Gregorian calendar.

  /**
   * Check if a Gregorian year is a leap year.
   *
   * @param {number} year
   *   The Gregorian year.
   * @return {boolean}
   *   True if the year is a leap year.
   */
  const isLeapYear = (year) => {
    const y = Math.floor(year);
    return mod(y, 400) === 0 || (mod(y, 4) === 0 && mod(y, 100) !== 0);
  };

  /**
   * Get the number of days in a Gregorian month.
   *
   * @param {number} year
   *   The Gregorian year.
   * @param {number} month
   *   The month (1..12).
   * @return {number}
   *   The number of days (28..31).
   */
  const daysInMonth = (year, month) => {
    if (month === 2) {
      return isLeapYear(year) ? 29 : 28;
    }
    return [4, 6, 9, 11].includes(month) ? 30 : 31;
  };

  /**
   * Get a Gregorian month name.
   *
   * @param {number} month
   *   The month (1..12).
   * @return {string}
   *   The English month name, e.g. 'January'.
   */
  const gregorianMonthName = (month) => GREGORIAN_MONTH_NAMES[month];

  /**
   * Get a Gregorian day name.
   *
   * @param {number} dayOfWeek
   *   The ISO 8601 day of the week (1..7).
   * @return {string}
   *   The English day name, e.g. 'Monday'.
   */
  const gregorianDayName = (dayOfWeek) => GREGORIAN_DAY_NAMES[dayOfWeek];

  /**
   * Get the Unix timestamp (ms) of midnight UTC on a date, supporting all years.
   *
   * Date.UTC() maps years 0..99 to 1900..1999, so set the full year explicitly.
   *
   * @param {number} year
   *   The Gregorian year.
   * @param {number} monthIndex
   *   The zero-based month (0..11).
   * @param {number} day
   *   The day of the month (1..31).
   * @return {number}
   *   Unix timestamp in milliseconds.
   */
  const utcMidnight = (year, monthIndex, day) => {
    const dt = new Date(0);
    dt.setUTCFullYear(year, monthIndex, day);
    return dt.valueOf();
  };

  /**
   * Get the date and time parts of a Date, in UTC or local time.
   *
   * @param {Date} date
   *   The date.
   * @param {boolean} utc
   *   TRUE to use the UTC date and time, FALSE to use the local date and time.
   * @return {object}
   *   The parts: year, month (1..12), day (1..31), hour, minute, second, dayOfWeek (ISO 8601, 1..7, Monday = 1) and
   *   dayOfYear (1..366).
   */
  const earthParts = (date, utc) => {
    // Call the UTC or local version of a Date getter, e.g. get('Hours') calls getUTCHours() or getHours().
    const get = (name) => date[utc ? `getUTC${name}` : `get${name}`]();
    const year = get('FullYear');
    const month = get('Month') + 1;
    const day = get('Date');
    return {
      year,
      month,
      day,
      hour: get('Hours'),
      minute: get('Minutes'),
      second: get('Seconds'),
      dayOfWeek: get('Day') || 7,
      dayOfYear:
        (utcMidnight(year, month - 1, day) - utcMidnight(year, 0, 1)) /
          MS_PER_DAY +
        1,
    };
  };

  /**
   * Format a time as HH:mm:ss.
   *
   * @param {number} hour
   *   The hour (0..23).
   * @param {number} minute
   *   The minute (0..59).
   * @param {number} second
   *   The second (0..59).
   * @return {string}
   *   The time, with each part padded to two digits.
   */
  const formatHms = (hour, minute, second) =>
    `${padDigits(hour, 2)}:${padDigits(minute, 2)}:${padDigits(second, 2)}`;

  /**
   * Normalise a user-entered Earth time string to HH:mm:ss.
   *
   * Missing or invalid parts become 0, and out-of-range parts are clamped.
   *
   * @param {string} time
   *   The time as entered, e.g. '9:5'.
   * @return {string}
   *   The normalised time, e.g. '09:05:00'.
   */
  const formatEarthTime = (time) => {
    const parts = String(time).split(':');
    return formatHms(
      parseClamped(parts[0], 23),
      parseClamped(parts[1], 59),
      parseClamped(parts[2], 59),
    );
  };

  // ---------------------------------------------------------------------------
  // Utopian calendar.

  /**
   * Check if a mir is a long mir (669 sols).
   *
   * Odd mirs are long. Even mirs are long if divisible by 10, except those divisible by 100 but not by 1000.
   *
   * @param {number} mir
   *   The mir.
   * @return {boolean}
   *   True if the mir has 669 sols, false if it has 668.
   */
  const isLongMir = (mir) =>
    mir % 2 !== 0 || mir % 1000 === 0 || (mir % 100 !== 0 && mir % 10 === 0);

  /**
   * Get the number of sols in a mir.
   *
   * @param {number} mir
   *   The mir.
   * @return {number}
   *   The number of sols (668 or 669).
   */
  const solsInMir = (mir) =>
    isLongMir(mir) ? SOLS_PER_LONG_MIR : SOLS_PER_SHORT_MIR;

  /**
   * Get the number of sols in a month.
   *
   * @param {number} mir
   *   The mir.
   * @param {number} month
   *   The month (1..24).
   * @return {number}
   *   The number of sols (27 or 28).
   */
  const solsInMonth = (mir, month) => {
    if (month === MONTHS_PER_MIR) {
      return isLongMir(mir) ? SOLS_PER_LONG_MONTH : SOLS_PER_SHORT_MONTH;
    }
    return month % MONTHS_PER_QUARTER === 0
      ? SOLS_PER_SHORT_MONTH
      : SOLS_PER_LONG_MONTH;
  };

  /**
   * Count the sols in mirs 1..mir. Mir 0 is not counted.
   *
   * @param {number} mir
   *   The last mir to count.
   * @return {number}
   *   The total number of sols.
   */
  const solsInMirs = (mir) =>
    mir * SOLS_PER_SHORT_MIR +
    Math.floor((mir + 1) / 2) +
    Math.floor(mir / 10) -
    Math.floor(mir / 100) +
    Math.floor(mir / 1000);

  /**
   * Get the sol of the mir (1..669).
   *
   * @param {number} month
   *   The month (1..24).
   * @param {number} solOfMonth
   *   The sol of the month (1..28).
   * @return {number}
   *   The sol of the mir.
   */
  const solOfMir = (month, solOfMonth) => {
    const q = Math.floor((month - 1) / MONTHS_PER_QUARTER);
    const m = month - q * MONTHS_PER_QUARTER - 1;
    return q * SOLS_PER_SHORT_QUARTER + m * SOLS_PER_LONG_MONTH + solOfMonth;
  };

  /**
   * Get a Utopian month name.
   *
   * @param {number} month
   *   The month (1..24).
   * @return {string}
   *   The month name, e.g. 'Phoenix'.
   */
  const utopianMonthName = (month) => UTOPIAN_MONTH_NAMES[month];

  /**
   * Get a Utopian sol name.
   *
   * @param {number} solOfWeek
   *   The sol of the week (1..7).
   * @return {string}
   *   The sol name, e.g. 'Lunasol'.
   */
  const utopianSolName = (solOfWeek) => UTOPIAN_SOL_NAMES[solOfWeek];

  /**
   * Build a complete Utopian datetime object from its parts.
   *
   * @param {number} mir
   *   The mir.
   * @param {number} month
   *   The month (1..24).
   * @param {number} solOfMonth
   *   The sol of the month (1..28).
   * @param {number} mils
   *   The time of sol, in mils (0..1000).
   * @param {number} timeZone
   *   The Mars time zone (-5..5), in zodes from MTC.
   * @return {object}
   *   The datetime, with mir, month, solOfMonth, mils and timeZone, plus the derived monthName, solOfWeek, solName and
   *   solOfMir.
   */
  const makeUtopian = (mir, month, solOfMonth, mils, timeZone) => {
    const solOfWeek = ((solOfMonth - 1) % SOLS_PER_LONG_WEEK) + 1;
    return {
      mir,
      month,
      solOfMonth,
      monthName: utopianMonthName(month),
      solOfWeek,
      solName: utopianSolName(solOfWeek),
      solOfMir: solOfMir(month, solOfMonth),
      mils,
      timeZone,
    };
  };

  /**
   * Convert a Unix timestamp to a Utopian datetime.
   *
   * @param {number} timestamp
   *   Unix timestamp in milliseconds.
   * @param {number} [timeZone=0]
   *   The Mars time zone (-5..5), in zodes from MTC.
   * @return {object}
   *   The datetime, as returned by makeUtopian().
   */
  const timestampToUtopian = (timestamp, timeZone = 0) => {
    // Sols since the epoch, rounded to microsols, adjusted for the time zone.
    let sols = (Math.round(timestamp) - EPOCH_START) / MS_PER_SOL;
    sols = Math.round(sols * 1e6) / 1e6 + timeZone / 10;

    const wholeSols = Math.floor(sols);
    let rem = wholeSols;

    // Kilomir -1 covers mirs -1000..-1, kilomir 0 covers 0..999, and so on. Every kilomir has the same number of sols.
    const kilomir = Math.floor(rem / SOLS_PER_KILOMIR);
    rem -= kilomir * SOLS_PER_KILOMIR;

    // Estimate the mir from the mean mir length, then correct it. The count of long mirs can run ahead of or behind
    // the mean, so the estimate can be one mir out either way.
    const mirs = Math.floor(rem / SOLS_PER_MIR);
    let mir = kilomir * 1000 + mirs;
    if (mirs > 0) {
      rem -= SOLS_PER_LONG_MIR + solsInMirs(mirs - 1);
    }
    while (rem < 0) {
      mir -= 1;
      rem += solsInMir(mir);
    }
    while (rem >= solsInMir(mir)) {
      rem -= solsInMir(mir);
      mir += 1;
    }

    // Quarter (0..3).
    let month = 1;
    const q = Math.min(Math.floor(rem / SOLS_PER_SHORT_QUARTER), 3);
    if (q > 0) {
      month += q * MONTHS_PER_QUARTER;
      rem -= q * SOLS_PER_SHORT_QUARTER;
    }

    // Month within the quarter.
    const m = Math.floor(rem / SOLS_PER_LONG_MONTH);
    if (m > 0) {
      month += m;
      rem -= m * SOLS_PER_LONG_MONTH;
    }

    // Sol of the month (1..28), and the time of sol in mils.
    const solOfMonth = rem + 1;
    const mils = Math.round((sols - wholeSols) * 1e6) / 1e3;

    return makeUtopian(mir, month, solOfMonth, mils, timeZone);
  };

  /**
   * Get the current mir, in MTC.
   *
   * @return {number}
   *   The mir.
   */
  const currentMir = () => timestampToUtopian(Date.now()).mir;

  /**
   * Convert a Utopian datetime to a Unix timestamp.
   *
   * @param {object} dtMars
   *   An object with mir, month, solOfMonth, mils and (optionally) timeZone.
   * @return {number}
   *   Unix timestamp in milliseconds.
   */
  const utopianToTimestamp = (dtMars) => {
    const { mir, month, solOfMonth, mils, timeZone = 0 } = dtMars;

    // Sols from the start of the epoch to the start of the mir.
    let sols = 0;
    if (mir > 0) {
      sols = SOLS_PER_LONG_MIR + solsInMirs(mir - 1);
    } else if (mir < 0) {
      sols = -solsInMirs(-mir);
    }

    // Sols in the months before this one.
    const n = month - 1;
    const q = Math.floor(n / MONTHS_PER_QUARTER);
    sols +=
      q * SOLS_PER_SHORT_QUARTER +
      (n - q * MONTHS_PER_QUARTER) * SOLS_PER_LONG_MONTH;

    // Sols in this month before this one, then the time of sol.
    sols += solOfMonth - 1;
    sols += mils / 1e3;

    // Time zone offset.
    sols -= timeZone / 10;

    return Math.round(EPOCH_START + sols * MS_PER_SOL);
  };

  /**
   * Format a Mars time of sol, given in mils, as mils and tals, e.g. 512.34.
   *
   * The time is truncated to the tal, like a clock showing whole seconds. It's rounded to the microsol first, so that
   * floating-point error can't turn 512.34 into 512.33. Invalid or negative input gives 000.00, and input past the end
   * of the sol gives 999.99.
   *
   * @param {number|string} mils
   *   The time of sol, in mils.
   * @return {string}
   *   The time, with 3 digits of mils and 2 of tals.
   */
  const formatMarsTime = (mils) => {
    const value = typeof mils === 'string' ? parseFloat(mils) : mils;
    if (typeof value !== 'number' || Number.isNaN(value) || value < 0) {
      return '000.00';
    }
    const microsols = Math.min(Math.round(value * 1000), 999999);
    const tals = div(microsols, 10);
    return `${padDigits(div(tals, 100), 3)}.${padDigits(mod(tals, 100), 2)}`;
  };

  /**
   * Get the time until the next tal begins, for updating a clock as each tal starts.
   *
   * Every time zone is a whole number of zodes from MTC, so tals begin at the same moment in all of them.
   *
   * @param {number} timestamp
   *   Unix timestamp in milliseconds.
   * @return {number}
   *   The time until the next tal, in milliseconds (more than 0, up to MS_PER_TAL).
   */
  const msUntilNextTal = (timestamp) =>
    MS_PER_TAL - mod(timestamp - EPOCH_START, MS_PER_TAL);

  /**
   * Format a Mars time zone as its offset from MTC in zodes, e.g. +3, -5 or +0.
   *
   * @param {number} timeZone
   *   The Mars time zone (-5..5), in zodes from MTC.
   * @return {string}
   *   The signed offset, in zodes.
   */
  const formatTimeZoneOffset = (timeZone) =>
    `${timeZone < 0 ? '-' : '+'}${Math.abs(timeZone)}`;

  /**
   * Format a Utopian datetime as M {mir}/{month}/{sol} {time} {offset}, e.g. M 215/03/14 512.34 +3.
   *
   * The time is in mils, to the tal. The offset is always shown, including +0 for MTC, unless it's turned off. The
   * converter's picker turns it off, because the converter shows the time zone in its own menu.
   *
   * @see https://marscalendar.com/notation
   *
   * @param {object} dtMars
   *   The datetime, with mir, month, solOfMonth, mils and timeZone.
   * @param {boolean} [withOffset=true]
   *   False to leave out the time zone offset, e.g. M 215/03/14 512.34.
   * @return {string}
   *   The formatted datetime.
   */
  const formatUtopian = (dtMars, withOffset = true) => {
    const datetime = `M ${dtMars.mir}/${padDigits(dtMars.month, 2)}/${padDigits(dtMars.solOfMonth, 2)} ${formatMarsTime(dtMars.mils)}`;
    return withOffset
      ? `${datetime} ${formatTimeZoneOffset(dtMars.timeZone)}`
      : datetime;
  };

  /**
   * Parse a Utopian date or datetime, e.g. M 222/02/13 674.76 or M 222/02/13 674.76 +3.
   *
   * The 'M' prefix and the space after it are optional, and the month and sol may have 1 or 2 digits. The time follows
   * the date after a space, in mils with any number of decimal places: usually 2 (to the tal, e.g. 674.76), or none (to
   * the mil, e.g. 674). It may instead be written as the fraction of the sol after the sol, e.g. M 222/02/13.67476.
   * Digits past the tal are kept. Without a time, it's the start of the sol. A time zone offset in zodes (-5 to +5,
   * e.g. +3) may follow, with or without a space.
   *
   * @param {string} text
   *   The text to parse.
   * @return {object|null}
   *   The datetime, with mir, month, solOfMonth and mils, plus timeZone if the text has an offset; or NULL if the text
   *   isn't a valid Utopian date or datetime.
   */
  const parseUtopian = (text) => {
    const match =
      /^\s*(?:M\s*)?(-?\d+)\/(\d{1,2})\/(\d{1,2})(?:\.(\d+)|\s+(\d{1,3})(?:\.(\d+))?)?(?:\s*([+-][0-5]))?\s*$/i.exec(
        String(text),
      );
    if (!match) {
      return null;
    }
    const mir = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const solOfMonth = parseInt(match[3], 10);
    if (
      month < 1 ||
      month > MONTHS_PER_MIR ||
      solOfMonth < 1 ||
      solOfMonth > solsInMonth(mir, month)
    ) {
      return null;
    }
    let mils = 0;
    if (match[4] !== undefined) {
      // The fraction of the sol.
      mils = Number(`0.${match[4]}`) * 1000;
    } else if (match[5] !== undefined) {
      mils = Number(`${match[5]}.${match[6] ?? '0'}`);
    }
    const dt = { mir, month, solOfMonth, mils };
    if (match[7] !== undefined) {
      // parseInt() gives -0 for -0, so normalize it to 0.
      dt.timeZone = parseInt(match[7], 10) || 0;
    }
    return dt;
  };

  Drupal.utopian = Object.freeze({
    MS_PER_ZODE,
    MS_PER_TAL,
    MS_PER_MICROSOL,
    SOLS_PER_LONG_MONTH,
    MONTHS_PER_MIR,
    padDigits,
    ordinalSuffix,
    isLeapYear,
    daysInMonth,
    gregorianMonthName,
    gregorianDayName,
    earthParts,
    formatHms,
    formatEarthTime,
    isLongMir,
    solsInMir,
    solsInMonth,
    solOfMir,
    utopianMonthName,
    utopianSolName,
    makeUtopian,
    timestampToUtopian,
    currentMir,
    utopianToTimestamp,
    formatMarsTime,
    msUntilNextTal,
    formatTimeZoneOffset,
    formatUtopian,
    parseUtopian,
  });
})(Drupal, drupalSettings);
