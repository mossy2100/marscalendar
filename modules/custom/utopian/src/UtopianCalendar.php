<?php

declare(strict_types=1);

namespace Drupal\utopian;

/**
 * Names and nominal dates for the Utopian Calendar.
 *
 * The date arithmetic lives in js/utopian-time.js. This class is the single
 * source of the month and sol names, which reach the JavaScript through
 * drupalSettings (see utopian_library_info_alter()).
 */
final class UtopianCalendar {

  /**
   * Months (constellations), indexed 1..24.
   *
   * Each entry has the constellation's abbreviation, name, English meaning and
   * right ascension (hours and minutes).
   */
  public const MONTHS = [
    1 => ['abbreviation' => 'Phe', 'name' => 'Phoenix', 'meaning' => 'Phoenix', 'right_ascension' => '00 55.91'],
    2 => ['abbreviation' => 'Cet', 'name' => 'Cetus', 'meaning' => 'Whale', 'right_ascension' => '01 40.10'],
    3 => ['abbreviation' => 'Dor', 'name' => 'Dorado', 'meaning' => 'Dolphinfish', 'right_ascension' => '05 14.51'],
    4 => ['abbreviation' => 'Lep', 'name' => 'Lepus', 'meaning' => 'Hare', 'right_ascension' => '05 33.95'],
    5 => ['abbreviation' => 'Col', 'name' => 'Columba', 'meaning' => 'Dove', 'right_ascension' => '05 51.76'],
    6 => ['abbreviation' => 'Mon', 'name' => 'Monoceros', 'meaning' => 'Unicorn', 'right_ascension' => '07 03.63'],
    7 => ['abbreviation' => 'Vol', 'name' => 'Volans', 'meaning' => 'Flying Fish', 'right_ascension' => '07 47.73'],
    8 => ['abbreviation' => 'Lyn', 'name' => 'Lynx', 'meaning' => 'Lynx', 'right_ascension' => '07 59.53'],
    9 => ['abbreviation' => 'Cam', 'name' => 'Camelopardalis', 'meaning' => 'Giraffe', 'right_ascension' => '08 51.37'],
    10 => ['abbreviation' => 'Cha', 'name' => 'Chamaeleon', 'meaning' => 'Chameleon', 'right_ascension' => '10 41.53'],
    11 => ['abbreviation' => 'Hya', 'name' => 'Hydra', 'meaning' => 'Sea Serpent', 'right_ascension' => '11 36.73'],
    12 => ['abbreviation' => 'Crv', 'name' => 'Corvus', 'meaning' => 'Raven', 'right_ascension' => '12 26.52'],
    13 => ['abbreviation' => 'Dra', 'name' => 'Draco', 'meaning' => 'Dragon', 'right_ascension' => '15 08.64'],
    14 => ['abbreviation' => 'Lup', 'name' => 'Lupus', 'meaning' => 'Wolf', 'right_ascension' => '15 13.21'],
    15 => ['abbreviation' => 'Aps', 'name' => 'Apus', 'meaning' => 'Bird of Paradise', 'right_ascension' => '16 08.65'],
    16 => ['abbreviation' => 'Pav', 'name' => 'Pavo', 'meaning' => 'Peacock', 'right_ascension' => '19 36.71'],
    17 => ['abbreviation' => 'Aql', 'name' => 'Aquila', 'meaning' => 'Eagle', 'right_ascension' => '19 40.02'],
    18 => ['abbreviation' => 'Vul', 'name' => 'Vulpecula', 'meaning' => 'Fox', 'right_ascension' => '20 13.88'],
    19 => ['abbreviation' => 'Cyg', 'name' => 'Cygnus', 'meaning' => 'Swan', 'right_ascension' => '20 35.28'],
    20 => ['abbreviation' => 'Del', 'name' => 'Delphinus', 'meaning' => 'Dolphin', 'right_ascension' => '20 41.61'],
    21 => ['abbreviation' => 'Gru', 'name' => 'Grus', 'meaning' => 'Crane', 'right_ascension' => '22 27.39'],
    22 => ['abbreviation' => 'Lac', 'name' => 'Lacerta', 'meaning' => 'Lizard', 'right_ascension' => '22 27.68'],
    23 => ['abbreviation' => 'Peg', 'name' => 'Pegasus', 'meaning' => 'Pegasus', 'right_ascension' => '22 41.84'],
    24 => ['abbreviation' => 'Tuc', 'name' => 'Tucana', 'meaning' => 'Toucan', 'right_ascension' => '23 46.64'],
  ];

  /**
   * Sol names, indexed 1..7.
   *
   * The order parallels the Terran days of the week (Monday..Sunday).
   */
  public const SOL_NAMES = [
    1 => 'Lunasol',
    2 => 'Earthsol',
    3 => 'Mercurisol',
    4 => 'Jupitersol',
    5 => 'Venusol',
    6 => 'Saturnsol',
    7 => 'Sunsol',
  ];

  /**
   * Mars time zone labels, keyed by offset in zodes from MTC.
   */
  public const TIME_ZONES = [
    -5 => 'MTC-5 (Amazonis)',
    -4 => 'MTC-4 (Olympus)',
    -3 => 'MTC-3 (Tharsis)',
    -2 => 'MTC-2 (Marineris)',
    -1 => 'MTC-1 (Argyre)',
    0 => 'MTC (Noachis)',
    1 => 'MTC+1 (Arabia)',
    2 => 'MTC+2 (Hellas)',
    3 => 'MTC+3 (Utopia)',
    4 => 'MTC+4 (Elysium)',
    5 => 'MTC+5 (Arcadia)',
  ];

  /**
   * The annual astronomical events, in calendar order.
   *
   * Each entry has the event's CSS class, a hemisphere-neutral label, and a
   * description. The CSS classes predate the labels and are named for the
   * northern hemisphere's seasons. The dates of the events in each mir are in
   * data/mars-events.json.
   */
  public const EVENTS = [
    [
      'class' => 'vernal-equinox',
      'label' => 'Northward equinox',
      'description' => "The Sun crosses Mars' equator heading north: spring begins in the northern hemisphere, autumn in the southern.",
    ],
    [
      'class' => 'aphelion',
      'label' => 'Aphelion',
      'description' => 'Mars is furthest from the Sun.',
    ],
    [
      'class' => 'summer-solstice',
      'label' => 'Northern solstice',
      'description' => 'The Sun is furthest north: summer begins in the northern hemisphere, winter in the southern.',
    ],
    [
      'class' => 'autumnal-equinox',
      'label' => 'Southward equinox',
      'description' => "The Sun crosses Mars' equator heading south: autumn begins in the northern hemisphere, spring in the southern.",
    ],
    [
      'class' => 'perihelion',
      'label' => 'Perihelion',
      'description' => 'Mars is closest to the Sun.',
    ],
    [
      'class' => 'winter-solstice',
      'label' => 'Southern solstice',
      'description' => 'The Sun is furthest south: winter begins in the northern hemisphere, summer in the southern.',
    ],
  ];

  /**
   * Seasons (northern hemisphere), one per quarter of 6 months.
   */
  public const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

  public const MONTHS_PER_QUARTER = 6;

  public const SOLS_PER_WEEK = 7;

  public const WEEKS_PER_MONTH = 4;

  /**
   * Gets the month names, indexed 1..24.
   *
   * @return array<int, string>
   *   The month names.
   */
  public static function monthNames(): array {
    return array_map(static fn(array $month): string => $month['name'], self::MONTHS);
  }

}
