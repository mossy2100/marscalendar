/**
 * @file
 * Calendar pages: choose a mir, then highlight its astronomical events.
 *
 * The events come from data/mars-events-compact.json, as [event index, Unix timestamp in ms] pairs. Each timestamp is
 * converted to a Utopian date here, so a mir's events are the ones whose dates fall in it. That can include two
 * northward equinoxes: the mir's own, and the next mir's, if it falls on the last sol.
 */

((Drupal, drupalSettings, once) => {
  const U = Drupal.utopian;
  const { dataUrl, labels } = drupalSettings.utopianCalendarPages;
  const EVENT_CLASSES = Object.keys(labels);
  const INTERCALARY = { month: 24, sol: 28 };

  /**
   * Format a Unix timestamp as a UTC date and time, to the minute.
   *
   * @param {number} timestamp
   *   Unix timestamp in milliseconds.
   * @return {string}
   *   The date and time, as YYYY-MM-DD hh:mm UTC.
   */
  const formatUtc = (timestamp) =>
    new Date(Math.round(timestamp / 60000) * 60000)
      .toISOString()
      .slice(0, 16)
      .replace('T', ' ');

  /**
   * Group the events by the mir their dates fall in, in date order.
   *
   * @param {object} data
   *   The parsed data file.
   * @return {Map<number, object[]>}
   *   The events for each mir, keyed by mir number, each list in date order.
   */
  const eventsByMir = (data) => {
    const byMir = new Map();
    data.events.forEach(([index, timestamp]) => {
      const dt = U.timestampToUtopian(timestamp);
      if (!byMir.has(dt.mir)) {
        byMir.set(dt.mir, []);
      }
      byMir.get(dt.mir).push({ className: data.types[index], timestamp, dt });
    });
    byMir.forEach((events) => events.sort((a, b) => a.timestamp - b.timestamp));
    return byMir;
  };

  /**
   * Set up the calendar pages for one page element.
   *
   * @param {HTMLElement} root
   *   The element containing the selector, the events table and the month pages.
   * @param {object} data
   *   The parsed data file.
   */
  const setUp = (root, data) => {
    const form = root.querySelector('.utopian-mir-selector');
    const input = form.querySelector('input');
    const span = form.querySelector('.utopian-mir-selector__span');
    const table = root.querySelector('.utopian-events');
    const pages = root.querySelector('.utopian-calendar-pages');
    const byMir = eventsByMir(data);
    const first = data.first_mir;
    const last = data.last_mir;

    input.min = String(first);
    input.max = String(last);

    const cell = (month, sol) =>
      pages.querySelector(`td[data-month="${month}"][data-sol="${sol}"]`);
    const intercalary = cell(INTERCALARY.month, INTERCALARY.sol);
    let highlighted = [];

    const show = (mir) => {
      // Clear the previous mir's highlights.
      highlighted.forEach((td) => {
        td.classList.remove('special-sol', ...EVENT_CLASSES);
        td.removeAttribute('title');
      });
      highlighted = [];

      // Show Tucana 28 only in a long mir.
      const isLong = U.isLongMir(mir);
      intercalary.textContent = isLong ? String(INTERCALARY.sol) : '';
      intercalary.classList.toggle('empty', !isLong);
      intercalary.classList.toggle('intercalary', isLong);

      // The Gregorian dates the mir spans.
      const start = U.utopianToTimestamp({
        mir,
        month: 1,
        solOfMonth: 1,
        mils: 0,
      });
      const end =
        U.utopianToTimestamp({
          mir: mir + 1,
          month: 1,
          solOfMonth: 1,
          mils: 0,
        }) - 1;
      span.textContent = `${formatUtc(start).slice(0, 10)} to ${formatUtc(end).slice(0, 10)}`;

      // Highlight the events, and list them in the table.
      const events = byMir.get(mir) || [];
      const tbody = table.tBodies[0];
      tbody.replaceChildren();
      events.forEach(({ className, timestamp, dt }) => {
        const label = labels[className];
        const date = `${dt.monthName} ${dt.solOfMonth}`;
        const time = `MT ${U.formatMarsTime(dt.mils)}`;
        const td = cell(dt.month, dt.solOfMonth);
        td.classList.add('special-sol', className);
        td.title = td.title
          ? `${td.title}\n${label}, ${time}`
          : `${label}, ${time}`;
        highlighted.push(td);

        const row = tbody.insertRow();
        row.insertCell().textContent = label;
        const dateCell = row.insertCell();
        dateCell.textContent = date;
        dateCell.classList.add('special-sol', className);
        row.insertCell().textContent = time;
        row.insertCell().textContent = formatUtc(timestamp);
      });
      table.caption.textContent = events.length
        ? `Astronomical events in M ${mir}`
        : `There are no astronomical events in M ${mir}`;
      table.hidden = false;

      input.value = String(mir);
      const url = new URL(window.location.href);
      url.searchParams.set('mir', String(mir));
      window.history.replaceState(null, '', url);
    };

    const clamp = (mir) => Math.min(Math.max(mir, first), last);

    form.addEventListener('submit', (event) => event.preventDefault());
    input.addEventListener('change', () => {
      const mir = parseInt(input.value, 10);
      show(Number.isNaN(mir) ? U.currentMir() : clamp(mir));
    });
    form.querySelectorAll('[data-step]').forEach((button) => {
      button.addEventListener('click', () =>
        show(clamp(parseInt(input.value, 10) + Number(button.dataset.step))),
      );
    });
    form
      .querySelector('[data-current]')
      .addEventListener('click', () => show(U.currentMir()));

    const requested = parseInt(
      new URLSearchParams(window.location.search).get('mir'),
      10,
    );
    show(Number.isNaN(requested) ? U.currentMir() : clamp(requested));
    form.hidden = false;
  };

  /**
   * Load the event data, then set up the calendar pages.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.utopianCalendarPages = {
    attach(context) {
      once('utopian-calendar-pages', '.utopian-mir-selector', context).forEach(
        (form) => {
          fetch(dataUrl)
            .then((response) => response.json())
            .then((data) => setUp(form.parentElement, data));
        },
      );
    },
  };
})(Drupal, drupalSettings, once);
