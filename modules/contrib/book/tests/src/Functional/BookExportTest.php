<?php

declare(strict_types=1);

namespace Drupal\Tests\book\Functional;

use Drupal\Core\Cache\Cache;
use Drupal\user\Entity\Role;
use Drupal\user\RoleInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Tests export functionality.
 */
#[Group('book')]
#[RunTestsInSeparateProcesses]
class BookExportTest extends BookTestBase {

  /**
   * Tests book export ("printer-friendly version") functionality.
   *
   * @throws \Behat\Mink\Exception\ExpectationException
   * @throws \Drupal\Core\Entity\EntityStorageException
   * @throws \Drupal\Component\Plugin\Exception\InvalidPluginDefinitionException
   * @throws \Drupal\Component\Plugin\Exception\PluginNotFoundException
   */
  public function testBookExport(): void {
    // Create a book.
    $nodes = $this->createBook();

    // Unpublish Node 2.
    $nodes[2]->setUnpublished()->save();

    // Log in as web user and view printer-friendly version.
    $this->drupalLogin($this->webUser);
    $this->drupalGet('node/' . $this->book->id());
    $this->clickLink('Printer-friendly version');

    $this->assertSession()->elementTextContains('css', 'h1', $this->book->label());

    $node_storage = $this->container->get('entity_type.manager')->getStorage('node');
    $book_title = $node_storage->load($this->book->id())->label();

    // Make sure each part of the book is there.
    foreach ($nodes as $node) {
      $this->assertSession()->pageTextContains($book_title);

      // Verify unpublished node doesn't appear in export.
      if (!$node->isPublished()) {
        $this->assertSession()->pageTextNotContains('Book traversal links ' . $node->label());
        $this->assertSession()->responseNotContains($node->get('field_body')->value);
      }
      else {
        $this->assertSession()->pageTextContains($node->label());
        $this->assertSession()->responseContains($node->get('field_body')->value);
      }
    }

    // Enable module to make base fields' displays configurable and test again.
    $this->container->get('module_installer')->install(['book_display_configurable_test']);
    $this->drupalGet('book/export/html/' . $this->book->id());
    $this->assertSession()->elementTextContains('css', 'span', $this->book->label());

    // Make sure we can't export an unsupported format.
    $this->drupalGet('book/export/foobar/' . $this->book->id());
    $this->assertSession()->statusCodeEquals(404);

    // Make sure we get a 404 on a non-existent book node.
    $this->drupalGet('book/export/html/123');
    $this->assertSession()->statusCodeEquals(404);

    // Make sure we get 404 on nodes not in any book.
    $node = $this->drupalCreateNode([
      'type' => 'article',
      'title' => 'Article-not-in-book',
    ]);
    $this->drupalGet('book/export/html/' . $node->id());
    $this->assertSession()->statusCodeEquals(404);
    $this->assertSession()->pageTextContains('Article-not-in-book is not in a book and cannot be exported');
    $node = $this->drupalCreateNode([
      'type' => 'book',
      'title' => 'Book-not-in-book',
    ]);
    $this->drupalGet('book/export/html/' . $node->id());
    $this->assertSession()->statusCodeEquals(404);
    $this->assertSession()->pageTextContains('Book-not-in-book is not in a book and cannot be exported');

    // Exporting a child whose top-level book node has been deleted should 404
    // rather than fatal on a null node load. Use a fresh book so the assertions
    // below that rely on $this->book still work.
    $this->drupalLogin($this->adminUser);
    $child = $this->createBookNode($this->book->id(), $this->book->getBook()['nid']);
    $missing_bid = ((int) $this->book->id()) + 99999;
    $this->container->get('database')->update('book')
      ->fields(['bid' => $missing_bid])
      ->condition('nid', $child->id())
      ->execute();
    Cache::invalidateTags(['node:' . $child->id(), 'bid:' . $this->book->id()]);
    $this->drupalGet('book/export/html/' . $child->id());
    $this->assertSession()->statusCodeEquals(404);

    // Make sure an anonymous user cannot view printer-friendly version.
    $this->drupalLogout();

    // Load the book and verify there is no printer-friendly version link.
    $this->drupalGet('node/' . $this->book->id());
    $this->assertSession()->linkNotExists('Printer-friendly version', 'Anonymous user is not shown link to printer-friendly version.');

    // Try getting the URL directly and verify it fails.
    $this->drupalGet('book/export/html/' . $this->book->id());
    $this->assertSession()->statusCodeEquals(403);

    // Now grant anonymous users permission to view the printer-friendly
    // version and verify that node access restrictions still prevent them from
    // seeing it.
    Role::load(RoleInterface::ANONYMOUS_ID)->grantPermissions(['access printer-friendly version'])->save();
    $this->drupalGet('book/export/html/' . $this->book->id());
    $this->assertSession()->statusCodeEquals(403);
  }

}
