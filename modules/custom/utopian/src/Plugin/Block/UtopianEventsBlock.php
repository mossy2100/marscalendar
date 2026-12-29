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
 * Provides a table of astronomical event dates, one row per mir.
 */
#[Block(
  id: 'utopian_events',
  admin_label: new TranslatableMarkup('Astronomical events'),
  category: new TranslatableMarkup('Utopian Calendar'),
)]
final class UtopianEventsBlock extends BlockBase implements ContainerFactoryPluginInterface {

  /**
   * Constructs a UtopianEventsBlock.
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
   * Builds the astronomical events table.
   *
   * @return array<string, mixed>
   *   A render array for the events table.
   */
  public function build(): array {
    $dataPath = $this->moduleExtensionList->getPath('utopian') . '/data';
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
      '#downloads' => [
        'csv' => $downloadBase . '/mars-events.csv',
        'json' => $downloadBase . '/mars-events.json',
      ],
      '#attached' => ['library' => ['utopian/astronomical_events']],
    ];
  }

}
