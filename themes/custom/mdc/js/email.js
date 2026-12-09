/**
 * @file
 * Builds mailto links from encoded email addresses.
 *
 * Links like <a href="#" class="js-email" data-email="..."> hold the address
 * encoded with a substitution cipher, so it never appears in the page source.
 * Each character of PLAIN is swapped for the character at the same position in
 * CIPHER. CIPHER has no "@" or ".", nor any character that needs escaping in an
 * HTML attribute.
 */
((Drupal, once) => {
  // Every character allowed in an unquoted email address, in ASCII order.
  const PLAIN =
    "!#$%&'*+-./0123456789=?@ABCDEFGHIJKLMNOPQRSTUVWXYZ^_`abcdefghijklmnopqrstuvwxyz{|}~";
  const CIPHER =
    '/t]EF#X=9s}lO)bGnH_?W$1V+e84rNgoUxz6(5pm{AIPCfYahu7Rj%v;L^M-,J|[2yiZ~dT:KkQBDqS0*wc';

  /**
   * Decodes an encoded email address.
   *
   * @param {string} encoded
   *   The encoded address.
   *
   * @return {string}
   *   The plain address.
   */
  const decode = (encoded) =>
    [...encoded]
      .map((char) => {
        const i = CIPHER.indexOf(char);
        return i === -1 ? char : PLAIN[i];
      })
      .join('');

  /**
   * Sets the href of each encoded email link.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.mdcEmail = {
    attach(context) {
      once('mdc-email', 'a.js-email', context).forEach((link) => {
        link.href = `mailto:${decode(link.dataset.email)}`;
      });
    },
  };
})(Drupal, once);
