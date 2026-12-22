<?php

declare(strict_types=1);

namespace Drupal\Tests\book\Functional;

use Drupal\node\Entity\Node;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Tests books outline functionality.
 */
#[Group('book')]
#[RunTestsInSeparateProcesses]
class BookOutlineAndOrderingTest extends BookTestBase {

  /**
   * Test book outline updates of nodes with field level violations.
   *
   * Book updates don't interact with the other node fields, so should be safe
   * to update outlines.
   *
   * @throws \Drupal\Core\Entity\EntityStorageException
   */
  public function testBookWithFieldViolations(): void {
    $this->drupalLogin($this->adminUser);

    // Create a book (as a book admin user).
    $book = $this->createBookNode('new');

    // Add a title field violation on the book node.
    /** @var \Drupal\Core\State\StateInterface $state */
    $state = $this->container->get('state');
    $invalid_title = $book->getTitle() . ' (invalid)';
    $book->setTitle($invalid_title)->save();
    $state->set('book_test.invalid_node_title', $invalid_title);
    // Specify that it is an entity level violation, so attempts to work on it
    // should fail as normal.
    $state->set('book_test.entity_level_violation', TRUE);

    // Assert that the node has violations relating to the title.
    $violations = $book->validate();
    static::assertCount(2, $violations);
    static::assertEquals("An invalid book node title \"$invalid_title\" was used.", $violations->get(0)->getMessage());
    static::assertEquals("The book node is using an invalid title \"$invalid_title\".", $violations->get(1)->getMessage());

    // The outline form should only show entity level violations against the
    // node, but no field level ones since the outline form doesn't interact
    // with or allow the user to alter it.
    $this->drupalGet('node/' . $book->id() . '/outline');
    $this->submitForm(['book[weight]' => 1], 'Update book outline');
    $this->assertSession()->statusMessageContains("The book node is using an invalid title \"$invalid_title\".");

    // Remove the entity level violation.
    $state->set('book_test.entity_level_violation', FALSE);
    $violations = $book->validate();
    static::assertCount(1, $violations);

    // Form submissions should now work if there are only field level
    // violations.
    $this->drupalGet('node/' . $book->id() . '/outline');
    $this->submitForm(['book[weight]' => 1], 'Update book outline');
    $this->assertSession()->statusMessageContains('The book outline has been updated');
  }

  /**
   * Tests the child ordering feature.
   *
   * @throws \Behat\Mink\Exception\ResponseTextException
   * @throws \Behat\Mink\Exception\ExpectationException
   */
  public function testChildOrdering(): void {
    // Create new book.
    $nodes = $this->createBook();

    $this->drupalLogin($this->adminUser);

    // Third node has no children, therefore no child order link.
    $this->drupalGet('node/' . $nodes[3]->id());
    $this->assertSession()->pageTextNotContains('Child Order');

    // First node in the book has 2 children.
    $this->drupalGet('node/' . $nodes[0]->id());
    $this->assertSession()->pageTextContains('Child order');
    $this->clickLink('Child order');

    // Verify children.
    $this->assertSession()->statusCodeEquals(200);
    $child1 = $nodes[1];
    $child2 = $nodes[2];
    $this->assertSession()->pageTextContains($child1->getTitle());
    $this->assertSession()->pageTextContains($child2->getTitle());

    // Verify weight changes save.
    $edit = [
      'table[book-admin-' . $child1->id() . '][weight]' => 0,
      'table[book-admin-' . $child2->id() . '][weight]' => 1,
    ];
    $this->submitForm($edit, 'Save book pages');
    $this->assertSession()->fieldValueEquals('table[book-admin-' . $child1->id() . '][weight]', 0);
    $this->assertSession()->fieldValueEquals('table[book-admin-' . $child2->id() . '][weight]', 1);
  }

  /**
   * Tests outline of a book.
   *
   * @throws \Behat\Mink\Exception\ElementNotFoundException
   * @throws \Behat\Mink\Exception\ResponseTextException
   * @throws \Behat\Mink\Exception\ExpectationException
   * @throws \Drupal\Component\Plugin\Exception\InvalidPluginDefinitionException
   * @throws \Drupal\Component\Plugin\Exception\PluginNotFoundException
   * @throws \Drupal\Core\Entity\EntityStorageException
   */
  public function testBookOutline(): void {
    $this->drupalLogin($this->bookAuthor);

    // Create a new node not yet a book.
    $empty_book = $this->drupalCreateNode(['type' => 'book']);
    $this->drupalGet('node/' . $empty_book->id() . '/outline');
    $this->assertSession()->linkNotExists('Book outline', 'Book Author is not allowed to outline');

    $this->drupalLogin($this->adminUser);
    $this->drupalGet('node/' . $empty_book->id() . '/outline');
    $this->assertSession()->pageTextContains('Book outline');
    // Verify that the node does not belong to a book.
    $this->assertTrue($this->assertSession()->optionExists('edit-book-bid', 0)->isSelected());
    $this->assertSession()->linkNotExists('Remove from book outline');

    $edit = [];
    $edit['book[bid]'] = '1';
    $this->drupalGet('node/' . $empty_book->id() . '/outline');
    $this->submitForm($edit, 'Add to book outline');
    $node = $this->container->get('entity_type.manager')->getStorage('node')->load($empty_book->id());
    // Test the book array.
    $this->assertEquals($empty_book->id(), $node->getBook()['nid']);
    $this->assertEquals($empty_book->id(), $node->getBook()['bid']);
    $this->assertEquals(1, $node->getBook()['depth']);
    $this->assertEquals($empty_book->id(), $node->getBook()['p1']);
    $this->assertEquals('0', $node->getBook()['pid']);

    // Create new book.
    $this->drupalLogin($this->bookAuthor);
    $book = $this->createBookNode('new');

    $this->drupalLogin($this->adminUser);
    $this->drupalGet('node/' . $book->id() . '/outline');
    $this->assertSession()->pageTextContains('Book outline');
    $this->clickLink('Remove from book outline');
    $this->assertSession()->pageTextContains('Are you sure you want to remove ' . $book->label() . ' from the book hierarchy?');

    // Create a new node and set the book after the node was created.
    $node = $this->drupalCreateNode(['type' => 'book']);
    $this->addNodeToBook(intval($node->id()), intval($node->id()));
    $node = $this->container->get('entity_type.manager')->getStorage('node')->load($node->id());

    // Test the book array.
    $this->assertEquals($node->id(), $node->getBook()['nid']);
    $this->assertEquals($node->id(), $node->getBook()['bid']);
    $this->assertEquals(1, $node->getBook()['depth']);
    $this->assertEquals($node->id(), $node->getBook()['p1']);
    $this->assertEquals('0', $node->getBook()['pid']);

    // Test the form itself.
    $this->drupalGet('node/' . $node->id() . '/edit');
    $this->assertTrue($this->assertSession()
      ->optionExists('edit-book-bid', $node->id())
      ->isSelected());

    // Create a new node that is not of book type.
    $this->drupalLogin($this->adminUser);
    $this->drupalCreateContentType(['type' => 'page']);
    $non_book_node = $this->drupalCreateNode(['type' => 'page']);

    $this->drupalGet('node/' . $non_book_node->id() . '/edit');
    // Book author user only has edit book field on allowed book type nodes.
    $this->drupalLogin($this->bookAuthor);
    $this->drupalGet('node/' . $non_book_node->id() . '/edit');
    $this->assertSession()->fieldNotExists('edit-book-bid');
    // Book author user only has outline access on allowed book type nodes.
    $this->assertSession()->linkByHrefNotExists('node/' . $non_book_node->id() . '/outline');

    // Update bookAuthor permissions to edit page content type.
    $this->bookAuthor = $this->drupalCreateUser([
      'create new books',
      'create book content',
      'edit own book content',
      'add content to books',
      'node test view',
      'edit any page content',
    ]);
    $this->drupalLogin($this->bookAuthor);

    // Allow basic pages to be added to books.
    $this->config('book.settings')
      ->set('allowed_types', [
        ['content_type' => 'page'],
        ['content_type' => 'book'],
      ])
      ->save();

    // Create a non-book node and place in an outline.
    $non_book_node_in_outline = $this->drupalCreateNode([
      'type' => 'page',
      'book' => [
        'bid' => 'new',
      ],
    ]);
    $this->drupalGet('node/' . $non_book_node_in_outline->id() . '/edit');
    // We see the "top-level" text.
    $this->assertSession()->pageTextContains('This is the top-level page in this book');
    // We can edit the outline.
    $this->assertSession()->linkByHrefExists('node/' . $non_book_node_in_outline->id() . '/outline');

    // A user with 'administer book outlines' and 'reorder book pages' but only
    // 'edit own book content' must not access another user's book outline or
    // child-ordering page.
    $this->drupalLogin($this->adminUser);
    $admin_book = $this->createBookNode('new');
    $this->createBookNode($admin_book->id(), $admin_book->id());

    $non_owner = $this->drupalCreateUser([
      'create book content',
      'edit own book content',
      'add content to books',
      'administer book outlines',
      'reorder book pages',
      'node test view',
    ]);
    $this->drupalLogin($non_owner);
    $this->drupalGet('node/' . $admin_book->id() . '/outline');
    $this->assertSession()->statusCodeEquals(403);
    $this->drupalGet('node/' . $admin_book->id() . '/child-ordering');
    $this->assertSession()->statusCodeEquals(403);
  }

  /**
   * Tests the ordering of books in all the listings.
   *
   * @throws \Drupal\Core\Entity\EntityStorageException
   * @throws \Behat\Mink\Exception\ResponseTextException
   */
  public function testBookOrder(): void {
    $this->drupalLogin($this->adminUser);

    // Create three books.
    $book1 = $this->createBookNode('new');
    $book1->setTitle('AAA Book');
    $book1->save();

    $book2 = $this->createBookNode('new');
    $book2->setTitle('BBB Book');
    $book2->save();

    $book3 = $this->createBookNode('new');
    $book3->setTitle('CCC Book');
    $book3->save();

    // Set weight for books.
    $edit_url = 'node/' . $book1->id() . '/outline';
    $edit = ['book[weight]' => 1];
    $this->drupalGet($edit_url);
    $this->submitForm($edit, 'Update book outline');
    $this->assertSession()->pageTextContains('The book outline has been updated');

    $edit_url = 'node/' . $book3->id() . '/outline';
    $edit = ['book[weight]' => -1];
    $this->drupalGet($edit_url);
    $this->submitForm($edit, 'Update book outline');
    $this->assertSession()->pageTextContains('The book outline has been updated');

    // Place a book navigation block.
    $this->drupalPlaceBlock('book_navigation');

    // Test books order by weight.
    $expected_order = [
      $book3->getTitle(),
      $book2->getTitle(),
      $book1->getTitle(),
    ];
    $this->assertBookOrder($expected_order);

    // Set the books sorting by title.
    $this->config('book.settings')
      ->set('book_sort', 'title')
      ->save();

    // Test books order by title.
    $expected_order = [
      $book1->getTitle(),
      $book2->getTitle(),
      $book3->getTitle(),
    ];
    $this->assertBookOrder($expected_order);
  }

  /**
   * Tests saving the book outline with empty title.
   *
   * @throws \Behat\Mink\Exception\ResponseTextException
   * @throws \Drupal\Core\Entity\EntityStorageException
   * @throws \Drupal\Component\Plugin\Exception\InvalidPluginDefinitionException
   * @throws \Drupal\Component\Plugin\Exception\PluginNotFoundException
   */
  public function testEmptyBookTitle(): void {
    $book = Node::create([
      'type' => 'book',
      'title' => 'Book',
      'book' => ['bid' => 'new'],
    ]);
    $book->save();
    $page1 = Node::create([
      'type' => 'book',
      'title' => '1st page',
      'book' => ['bid' => $book->id(), 'pid' => $book->id(), 'weight' => 0],
    ]);
    $page1->save();
    $page2 = Node::create([
      'type' => 'book',
      'title' => '2nd page',
      'book' => ['bid' => $book->id(), 'pid' => $book->id(), 'weight' => 1],
    ]);
    $page2->save();

    // Head to admin screen and attempt to re-order.
    $this->drupalLogin($this->adminUser);
    $this->drupalGet('admin/structure/book/' . $book->id());

    $edit = [
      "table[book-admin-{$page1->id()}][title]" => '',
    ];
    $this->submitForm($edit, 'Save book pages');
    $this->assertSession()->pageTextContains('Title field is required.');

    $title = $this->randomString();
    $edit = [
      "table[book-admin-{$page1->id()}][title]" => $title,
    ];
    $this->submitForm($edit, 'Save book pages');
    $this->assertSession()->pageTextContains($title);

    $node = $this->container->get('entity_type.manager')
      ->getStorage('node')
      ->loadByProperties(['title' => $title]);
    $this->assertNotEmpty($node);
    $node = reset($node);
    $this->assertEquals($node->getTitle(), $title);
  }

  /**
   * Asserts the ordering of books.
   *
   * @param array $expected_order
   *   Expected book order.
   */
  protected function assertBookOrder(array $expected_order): void {
    // URLs to test the ordering of books.
    $urls = [
      'Navigation block on front page' => '<front>',
      'Admin overview' => 'admin/structure/book',
      'Node add/edit' => 'node/add/book',
    ];

    foreach ($urls as $url) {
      $this->drupalGet($url);
      $content = $this->getSession()->getPage()->getContent();

      $actual_order = [];
      $offset = 0;
      foreach ($expected_order as $substring) {
        if (($pos = strpos($content, $substring, $offset)) !== FALSE) {
          $actual_order[] = $substring;
          $offset = $pos + strlen($substring);
        }
      }

      $this->assertSame($expected_order, $actual_order, "Books are incorrectly ordered on URL '$url'.");
    }
  }

}
