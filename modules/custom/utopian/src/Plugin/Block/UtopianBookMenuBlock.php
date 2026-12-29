<?php

declare(strict_types=1);

namespace Drupal\utopian\Plugin\Block;

use Drupal\Core\Block\Attribute\Block;
use Drupal\Core\Block\BlockBase;
use Drupal\Core\Cache\Cache;
use Drupal\Core\Plugin\ContainerFactoryPluginInterface;
use Drupal\Core\Routing\RouteMatchInterface;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\Core\Template\Attribute;
use Drupal\Core\Url;
use Drupal\book\BookManagerInterface;
use Drupal\node\NodeInterface;

/**
 * Provides a menu of every page in the book, in the book's order.
 *
 * Unlike the Book module's own navigation block, it shows the full list on
 * every page of the site, with the book's first page at the same level as the
 * rest.
 */
#[Block(
  id: 'utopian_book_menu',
  admin_label: new TranslatableMarkup('Book menu'),
  category: new TranslatableMarkup('Utopian Calendar'),
)]
final class UtopianBookMenuBlock extends BlockBase implements ContainerFactoryPluginInterface {

  /**
   * Constructs a UtopianBookMenuBlock.
   *
   * @param array<string, mixed> $configuration
   *   The block's configuration.
   * @param string $plugin_id
   *   The plugin ID.
   * @param mixed $plugin_definition
   *   The plugin definition.
   * @param \Drupal\book\BookManagerInterface $bookManager
   *   The book manager.
   * @param \Drupal\Core\Routing\RouteMatchInterface $routeMatch
   *   The current route match.
   */
  public function __construct(
    array $configuration,
    string $plugin_id,
    mixed $plugin_definition,
    protected BookManagerInterface $bookManager,
    protected RouteMatchInterface $routeMatch,
  ) {
    parent::__construct($configuration, $plugin_id, $plugin_definition);
  }

  /**
   * Builds the menu.
   *
   * @return array<string, mixed>
   *   A render array for the menu.
   */
  public function build(): array {
    $node = $this->routeMatch->getParameter('node');
    $currentNid = $node instanceof NodeInterface ? (int) $node->id() : 0;

    $items = [];
    $tags = [];
    foreach ($this->bookManager->getAllBooks() as $book) {
      $bid = (int) $book['bid'];
      $tags[] = 'bid:' . $bid;
      foreach ($this->bookManager->bookTreeAllData($bid) as $root) {
        $children = $root['below'] ?: [];
        $root['below'] = [];
        $items = [
          ...$items,
          ...$this->buildItems([$root], $currentNid),
          ...$this->buildItems($children, $currentNid),
        ];
      }
    }

    return [
      '#theme' => 'menu__utopian_book_menu',
      '#menu_name' => 'utopian_book_menu',
      '#items' => $items,
      '#cache' => ['tags' => $tags],
    ];
  }

  /**
   * {@inheritdoc}
   *
   * @return list<string>
   *   The cache contexts.
   */
  public function getCacheContexts(): array {
    return Cache::mergeContexts(parent::getCacheContexts(), [
      'route',
      'user.node_grants:view',
      'user.permissions',
    ]);
  }

  /**
   * {@inheritdoc}
   *
   * @return list<string>
   *   The cache tags.
   */
  public function getCacheTags(): array {
    return Cache::mergeTags(parent::getCacheTags(), ['node_list', 'book_settings']);
  }

  /**
   * Builds menu items from part of a book tree.
   *
   * @param array<int|string, array<string, mixed>> $tree
   *   The tree, as returned by BookManagerInterface::bookTreeAllData().
   * @param int $currentNid
   *   The ID of the node being viewed, or 0 if none.
   *
   * @return list<array<string, mixed>>
   *   The items, in the form used by menu.html.twig.
   */
  private function buildItems(array $tree, int $currentNid): array {
    $items = [];
    foreach ($tree as $branch) {
      $link = $branch['link'];
      if (empty($link['access'])) {
        continue;
      }
      $below = $this->buildItems($branch['below'] ?: [], $currentNid);
      $isCurrent = (int) $link['nid'] === $currentNid;
      $items[] = [
        'attributes' => new Attribute(),
        'title' => $link['title'],
        'url' => Url::fromRoute('entity.node.canonical', ['node' => $link['nid']], ['set_active_class' => TRUE]),
        'below' => $below,
        'is_expanded' => FALSE,
        'is_collapsed' => FALSE,
        'in_active_trail' => $isCurrent || in_array(TRUE, array_column($below, 'in_active_trail'), TRUE),
      ];
    }
    return $items;
  }

}
