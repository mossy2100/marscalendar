<?php

declare(strict_types=1);

namespace Drupal\utopian\Plugin\Block;

use Drupal\Core\Block\Attribute\Block;
use Drupal\Core\Block\BlockBase;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\utopian\UtopianCalendar;

/**
 * Provides a converter between Gregorian and Utopian datetimes.
 */
#[Block(
  id: 'utopian_converter',
  admin_label: new TranslatableMarkup('Datetime converter'),
  category: new TranslatableMarkup('Utopian Calendar'),
)]
final class UtopianConverterBlock extends BlockBase {

  /**
   * Builds the datetime converter.
   *
   * @return array<string, mixed>
   *   A render array for the converter.
   */
  public function build(): array {
    return [
      '#theme' => 'utopian_datetime_converter',
      '#mars_time_zones' => UtopianCalendar::TIME_ZONES,
      '#attached' => ['library' => ['utopian/converter']],
    ];
  }

}
