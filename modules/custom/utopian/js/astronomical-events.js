/**
 * @file
 * Astronomical events table: highlight the current mir and scroll to it.
 */

((Drupal, once) => {
  /**
   * Scroll the table's box so a row sits just below the fixed header.
   *
   * @param {HTMLElement} box
   *   The scrolling box around the table.
   * @param {HTMLElement} row
   *   The row to show.
   */
  const showRow = (box, row) => {
    const headerHeight = box.querySelector('thead').offsetHeight;
    box.scrollTop = row.offsetTop - headerHeight - row.offsetHeight;
  };

  /**
   * Highlight the current mir and scroll to it.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.utopianAstronomicalEvents = {
    attach(context) {
      once(
        'utopian-astronomical-events',
        '.utopian-astronomical-events',
        context,
      ).forEach((box) => {
        const mir = Drupal.utopian.currentMir();
        const row = box.querySelector(`tr[data-mir="${mir}"]`);
        if (!row) {
          return;
        }
        row.classList.add('current-mir');
        showRow(box, row);

        const jump = box.parentElement.querySelector('.utopian-events-jump');
        if (jump) {
          jump.hidden = false;
          jump.querySelector('a').addEventListener('click', (event) => {
            event.preventDefault();
            showRow(box, row);
          });
        }
      });
    },
  };
})(Drupal, once);
