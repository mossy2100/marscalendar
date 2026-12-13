<?php

declare(strict_types=1);

namespace Drupal\utopian\Controller;

use Drupal\Core\DependencyInjection\AutowireTrait;
use Drupal\Core\DependencyInjection\ContainerInjectionInterface;
use Drupal\Core\Extension\ModuleExtensionList;
use Drupal\utopian\UtopianCalendar;

/**
 * Page callbacks for the Utopian Calendar.
 */
final class UtopianController implements ContainerInjectionInterface {

  use AutowireTrait;

  /**
   * Constructs a UtopianController.
   *
   * @param \Drupal\Core\Extension\ModuleExtensionList $moduleExtensionList
   *   The module extension list.
   */
  public function __construct(
    private readonly ModuleExtensionList $moduleExtensionList,
  ) {}

  /**
   * Displays the datetime converter.
   *
   * @return array<string, mixed>
   *   A render array for the converter page.
   */
  public function datetimeConverter(): array {
    return [
      '#theme' => 'utopian_datetime_converter',
      '#mars_time_zones' => UtopianCalendar::TIME_ZONES,
      '#attached' => ['library' => ['utopian/converter']],
    ];
  }

  /**
   * Displays the calendar, one page per month.
   *
   * @return array<string, mixed>
   *   A render array for the calendar pages.
   */
  public function calendarPages(): array {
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
            'dataUrl' => base_path() . $this->dataPath() . '/mars-events-compact.json',
            'labels' => $labels,
          ],
        ],
      ],
    ];
  }

  /**
   * Displays the computed dates of the astronomical events, one row per mir.
   *
   * @return array<string, mixed>
   *   A render array for the astronomical events page.
   */
  public function astronomicalEvents(): array {
    $dataPath = $this->dataPath();
    $records = json_decode((string) file_get_contents($dataPath . '/mars-events.json'), TRUE, 512, JSON_THROW_ON_ERROR);

    $columns = [];
    foreach (UtopianCalendar::EVENTS as $event) {
      $columns[$event['class']] = $event;
    }

    $rows = [];
    foreach ($records as $record) {
      // The mir of the event's date. This differs from the row's mir when the
      // northward equinox falls on the last sol of the previous mir.
      preg_match('/^M ?(-?\d+)\//', $record['utopian'], $matches);
      $dateMir = (int) $matches[1];
      $rows[$record['mir']][$record['event']] = [
        'date' => $record['month_name'] . ' ' . $record['sol_of_month'],
        'date_mir' => $dateMir === $record['mir'] ? NULL : $dateMir,
        'time' => sprintf('MT %03d', (int) floor($record['mils'])),
        'utc' => gmdate('Y-m-d H:i', (int) round($record['unix_ms'] / 60000) * 60),
      ];
    }

    $downloadBase = base_path() . $dataPath;
    return [
      '#theme' => 'utopian_astronomical_events',
      '#columns' => $columns,
      '#rows' => $rows,
      '#first_mir' => array_key_first($rows),
      '#last_mir' => array_key_last($rows),
      '#downloads' => [
        'csv' => $downloadBase . '/mars-events.csv',
        'json' => $downloadBase . '/mars-events.json',
      ],
      '#attached' => ['library' => ['utopian/astronomical_events']],
    ];
  }

  /**
   * Gets the path of the module's data folder, relative to the Drupal root.
   *
   * @return string
   *   The path.
   */
  private function dataPath(): string {
    return $this->moduleExtensionList->getPath('utopian') . '/data';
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
