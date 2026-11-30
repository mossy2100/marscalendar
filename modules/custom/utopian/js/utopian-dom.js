/**
 * @file
 * DOM helpers shared by the datetime converter and Mars clock.
 *
 * Exposes Drupal.utopianDom.
 */

((Drupal) => {
  /**
   * Get a function that finds an element by its data-utopian attribute within a root element.
   *
   * @param {HTMLElement} root
   * @return {function(string): (HTMLElement|null)}
   */
  const fieldFinder = (root) => (name) => root.querySelector(`[data-utopian="${name}"]`);

  /**
   * Set an element's content to a number followed by its superscript ordinal suffix.
   *
   * @param {HTMLElement} el
   * @param {number} n
   */
  const setOrdinal = (el, n) => {
    const sup = document.createElement('sup');
    sup.textContent = Drupal.utopian.ordinalSuffix(n);
    el.replaceChildren(String(n), sup);
  };

  Drupal.utopianDom = Object.freeze({
    fieldFinder,
    setOrdinal,
  });
})(Drupal);
