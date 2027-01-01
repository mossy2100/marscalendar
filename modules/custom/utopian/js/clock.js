/**
 * @file
 * Live Mars clock showing the current Utopian datetime, with an analog dial.
 */

((Drupal, once) => {
  const { fieldFinder, setOrdinal } = Drupal.utopianDom;

  /**
   * Colours for the analog dial.
   *
   * @type {object}
   */
  const DIAL_COLOURS = Object.freeze({
    face: '#fff',
    rim: '#ff8080',
    ticks: '#666',
    digits: '#333',
    zodeHand: '#c00',
    milsHand: '#080',
    talsHand: '#05c',
    hub: '#333',
  });

  /**
   * Tick sizes for the analog dial, as fractions of the dial's radius (length) and in CSS pixels (width).
   *
   * @type {object}
   */
  const TICK_STYLES = Object.freeze({
    major: { length: 0.1, width: 2 },
    mid: { length: 0.07, width: 1.25 },
    minor: { length: 0.04, width: 0.75 },
  });

  /**
   * Get the angle of a position on the analog dial.
   *
   * The 0 digit is at the bottom, so the zode hand follows the Sun: straight up at noon, and straight down at midnight.
   *
   * @param {number} turns
   *   How far round the dial the position is, clockwise from the 0 digit, as a fraction of a full turn.
   * @return {number}
   *   The angle in radians, clockwise from the top of the dial.
   */
  const dialAngle = (turns) => (turns + 0.5) * 2 * Math.PI;

  /**
   * Get the style for a tick on the analog dial.
   *
   * @param {number} i
   *   The tick number (0..99), counting clockwise from the 0 digit.
   * @return {object}
   *   The tick's length and width, from TICK_STYLES: major at each digit, mid halfway between, and minor for the rest.
   */
  const tickStyle = (i) => {
    if (i % 10 === 0) {
      return TICK_STYLES.major;
    }
    if (i % 5 === 0) {
      return TICK_STYLES.mid;
    }
    return TICK_STYLES.minor;
  };

  /**
   * Draw one clock hand.
   *
   * @param {CanvasRenderingContext2D} ctx
   *   The drawing context, with its origin at the centre of the dial.
   * @param {number} turns
   *   How far round the hand points, as a fraction of a full turn (0 is the 0 digit, at the bottom).
   * @param {number} length
   *   The length of the hand from the centre.
   * @param {number} tail
   *   How far the hand extends back past the centre.
   * @param {number} width
   *   The width of the hand.
   * @param {string} colour
   *   The colour of the hand.
   */
  const drawHand = (ctx, turns, length, tail, width, colour) => {
    ctx.save();
    ctx.rotate(dialAngle(turns));
    ctx.beginPath();
    ctx.moveTo(0, tail);
    ctx.lineTo(0, -length);
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.strokeStyle = colour;
    ctx.stroke();
    ctx.restore();
  };

  /**
   * Draw the analog dial.
   *
   * The dial has 100 ticks, and the digits 0-9 around the outside, with 0 at the bottom. Each hand goes round once per
   * unit of the hand before it:
   * - zode hand (red): once per sol, pointing at the current zode.
   * - mils hand (green): once per zode, so each digit is 10 mils.
   * - tals hand (blue): once per mil, so each digit is 10 tals.
   *
   * @param {CanvasRenderingContext2D} ctx
   *   The drawing context, scaled so that one unit is one CSS pixel.
   * @param {number} size
   *   The width and height of the dial, in CSS pixels.
   * @param {number} mils
   *   The time of sol, in mils (0..1000).
   */
  const drawDial = (ctx, size, mils) => {
    const r = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(r, r);

    // Face and rim.
    ctx.beginPath();
    ctx.arc(0, 0, r - 1.5, 0, 2 * Math.PI);
    ctx.fillStyle = DIAL_COLOURS.face;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = DIAL_COLOURS.rim;
    ctx.stroke();

    // Ticks.
    ctx.strokeStyle = DIAL_COLOURS.ticks;
    for (let i = 0; i < 100; i++) {
      const tick = tickStyle(i);
      const outer = r - 5;
      const inner = outer - r * tick.length;
      ctx.save();
      ctx.rotate(dialAngle(i / 100));
      ctx.beginPath();
      ctx.moveTo(0, -inner);
      ctx.lineTo(0, -outer);
      ctx.lineWidth = tick.width;
      ctx.stroke();
      ctx.restore();
    }

    // Digits 0-9, upright, with 0 at the bottom.
    ctx.fillStyle = DIAL_COLOURS.digits;
    ctx.font = `bold ${Math.round(r * 0.17)}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let digit = 0; digit < 10; digit++) {
      const angle = dialAngle(digit / 10);
      // Centre the visible shape of the digit, as the font's own alignment leaves digits slightly off centre.
      const box = ctx.measureText(String(digit));
      const offsetX =
        (box.actualBoundingBoxLeft - box.actualBoundingBoxRight) / 2;
      const offsetY =
        (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
      ctx.fillText(
        String(digit),
        Math.sin(angle) * r * 0.74 + offsetX,
        -Math.cos(angle) * r * 0.74 + offsetY,
      );
    }

    // Hands, slowest at the bottom.
    drawHand(
      ctx,
      mils / 1000,
      r * 0.45,
      r * 0.08,
      r * 0.06,
      DIAL_COLOURS.zodeHand,
    );
    drawHand(
      ctx,
      (mils % 100) / 100,
      r * 0.65,
      r * 0.1,
      r * 0.04,
      DIAL_COLOURS.milsHand,
    );
    drawHand(
      ctx,
      mils % 1,
      r * 0.84,
      r * 0.16,
      r * 0.02,
      DIAL_COLOURS.talsHand,
    );

    // Hub.
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.05, 0, 2 * Math.PI);
    ctx.fillStyle = DIAL_COLOURS.hub;
    ctx.fill();

    ctx.restore();
  };

  /**
   * Prepare a canvas for the analog dial.
   *
   * Sizes the canvas's pixel buffer to its displayed size and the device pixel ratio, so the dial stays sharp, and
   * redoes this whenever the displayed size changes.
   *
   * @param {HTMLCanvasElement} canvas
   *   The canvas element.
   * @param {Function} redraw
   *   Called after each resize to draw the dial again.
   * @return {Function}
   *   A function that draws the dial for a time of sol in mils.
   */
  const createDial = (canvas, redraw) => {
    const ctx = canvas.getContext('2d');
    let size = 0;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      size = canvas.clientWidth;
      canvas.width = Math.round(size * ratio);
      canvas.height = Math.round(size * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    resize();
    new ResizeObserver(() => {
      resize();
      redraw();
    }).observe(canvas);

    return (mils) => {
      if (size > 0) {
        drawDial(ctx, size, mils);
      }
    };
  };

  /**
   * Start a clock, updating it once per tal.
   *
   * @param {HTMLElement} root
   *   The clock element.
   */
  const startClock = (root) => {
    const field = fieldFinder(root);
    const timeZone = field('clock-time-zone');
    const datetime = field('clock-datetime');
    const monthName = field('clock-month-name');
    const solName = field('clock-sol-name');
    const solOfWeek = field('clock-sol-of-week');
    const solOfMir = field('clock-sol-of-mir');
    let drawMils = null;

    const update = () => {
      const now = Drupal.utopian.timestampToUtopian(
        Date.now(),
        parseInt(timeZone.value, 10) || 0,
      );
      datetime.textContent = Drupal.utopian.formatUtopian(now);
      monthName.textContent = now.monthName;
      solName.textContent = now.solName;
      setOrdinal(solOfWeek, now.solOfWeek);
      setOrdinal(solOfMir, now.solOfMir);
      if (drawMils) {
        drawMils(now.mils);
      }
    };

    const canvas = field('clock-dial');
    if (canvas && canvas.getContext) {
      drawMils = createDial(canvas, update);
    }

    // Update just after each tal begins. The 2 ms margin stops a timer that fires a fraction of a millisecond early from
    // showing the previous tal again and then skipping one.
    const tick = () => {
      update();
      setTimeout(tick, Drupal.utopian.msUntilNextTal(Date.now()) + 2);
    };

    timeZone.addEventListener('change', update);
    tick();
  };

  /**
   * Start each Mars clock on the page.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.utopianClock = {
    attach(context) {
      once('utopian-clock', '.utopian-clock', context).forEach(startClock);
    },
  };
})(Drupal, once);
