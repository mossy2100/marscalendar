<?php

declare(strict_types=1);

namespace Drupal\utopian\Plugin\Block;

use Drupal\Core\Block\Attribute\Block;
use Drupal\Core\Block\BlockBase;
use Drupal\Core\Extension\ModuleExtensionList;
use Drupal\Core\Plugin\ContainerFactoryPluginInterface;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\utopian\UtopianCalendar;

/**
 * Provides the calendar, one page per month, for a chosen mir.
 */
#[Block(
  id: 'utopian_calendar_pages',
  admin_label: new TranslatableMarkup('Calendar pages'),
  category: new TranslatableMarkup('Utopian Calendar'),
)]
final class UtopianCalendarPagesBlock extends BlockBase implements ContainerFactoryPluginInterface {

  /**
   * Constructs a UtopianCalendarPagesBlock.
   *
   * @param array<string, mixed> $configuration
   *   The block's configuration.
   * @param string $plugin_id
   *   The plugin ID.
   * @param mixed $plugin_definition
   *   The plugin definition.
   * @param \Drupal\Core\Extension\ModuleExtensionList $moduleExtensionList
   *   The module extension list.
   */
  public function __construct(
    array $configuration,
    string $plugin_id,
    mixed $plugin_definition,
    protected ModuleExtensionList $moduleExtensionList,
  ) {
    parent::__construct($configuration, $plugin_id, $plugin_definition);
  }

  /**
   * Builds the calendar pages.
   *
   * @return array<string, mixed>
   *   A render array for the calendar pages.
   */
  public function build(): array {
    $solHeadings = [];
    foreach (UtopianCalendar::SOL_NAMES as $solOfWeek => $name) {
      $isWeekend = $solOfWeek > 5;
      $solHeadings[] = [
        'abbreviation' => substr($name, 0, $isWeekend ? 2 : 1),
        'name' => $name,
        'weekend' => $isWeekend,
      ];
    }

    $months = [];
    foreach (UtopianCalendar::monthNames() as $month => $name) {
      $months[] = [
        'number' => $month,
        'name' => $name,
        'season' => UtopianCalendar::SEASONS[intdiv($month - 1, UtopianCalendar::MONTHS_PER_QUARTER)],
        'image' => base_path() . 'sites/default/media/images/constellations/' . $name . '.png',
        'weeks' => $this->monthWeeks($month),
      ];
    }

    $labels = [];
    foreach (UtopianCalendar::EVENTS as $event) {
      $labels[$event['class']] = $event['label'];
    }

    return [
      '#theme' => 'utopian_calendar_pages',
      '#sol_headings' => $solHeadings,
      '#months' => $months,
      '#attached' => [
        'library' => ['utopian/calendar_pages'],
        'drupalSettings' => [
          'utopianCalendarPages' => [
            'dataUrl' => base_path() . $this->moduleExtensionList->getPath('utopian') . '/data/mars-events-compact.json',
            'labels' => $labels,
          ],
        ],
      ],
    ];
  }

  /**
   * Builds the sol squares for one month page.
   *
   * The astronomical events are highlighted by js/calendar-pages.js, for the
   * selected mir.
   *
   * @param int $month
   *   The month (1..24).
   *
   * @return list<list<array{sol: int, label: int|null, classes: list<string>}>>
   *   Rows of 7 cells, each with the 'sol' of the month, a 'label' (the sol
   *   number, or NULL for an empty square) and a list of CSS 'classes'.
   */
  private function monthWeeks(int $month): array {
    $isQuarterEnd = $month % UtopianCalendar::MONTHS_PER_QUARTER === 0;
    $lastSol = UtopianCalendar::SOLS_PER_WEEK * UtopianCalendar::WEEKS_PER_MONTH;
    $weeks = [];
    for ($week = 0; $week < UtopianCalendar::WEEKS_PER_MONTH; $week++) {
      $cells = [];
      for ($solOfWeek = 1; $solOfWeek <= UtopianCalendar::SOLS_PER_WEEK; $solOfWeek++) {
        $sol = $week * UtopianCalendar::SOLS_PER_WEEK + $solOfWeek;
        $classes = $solOfWeek > 5 ? ['weekend'] : [];
        $label = $sol;

        if ($sol === $lastSol && $isQuarterEnd) {
          // The last month of each quarter is short, except Tucana, whose 28th
          // sol is the intercalary sol of a long mir. The script hides it in
          // short mirs.
          if ($month === count(UtopianCalendar::MONTHS)) {
            $classes[] = 'intercalary';
          }
          else {
            $classes[] = 'empty';
            $label = NULL;
          }
        }

        $cells[] = ['sol' => $sol, 'label' => $label, 'classes' => $classes];
      }
      $weeks[] = $cells;
    }
    return $weeks;
  }

}
