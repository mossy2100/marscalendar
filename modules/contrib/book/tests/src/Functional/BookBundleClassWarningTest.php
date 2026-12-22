<?php

declare(strict_types=1);

namespace Drupal\Tests\book\Functional;

use Drupal\Core\Logger\RfcLogLevel;
use Drupal\book_bundle_class_test\Entity\NonBookNode;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Tests book node types whose bundle class doesn't implement BookInterface.
 */
#[Group('book')]
#[RunTestsInSeparateProcesses]
class BookBundleClassWarningTest extends BookTestBase {

  /**
   * {@inheritdoc}
   */
  protected static $modules = ['dblog', 'node', 'book', 'book_bundle_class_test'];

  /**
   * {@inheritdoc}
   */
  protected $defaultTheme = 'stark';

  /**
   * Highest watchdog ID before the bundle info rebuild.
   */
  protected int $lastWid = 0;

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->drupalCreateContentType(['type' => 'custom_book', 'name' => 'Custom book']);
    $this->config('book.settings')
      ->set('allowed_types', [
        ['content_type' => 'custom_book', 'child_type' => 'custom_book'],
      ])
      ->save();

    // Only look at log entries written after this point, then force bundle
    // info to be rebuilt.
    $this->lastWid = (int) \Drupal::database()
      ->query('SELECT MAX([wid]) FROM {watchdog}')
      ->fetchField();
    $this->container->get('entity_type.bundle.info')->clearCachedBundles();
  }

  /**
   * Tests the warning and the node form for a non-compliant bundle class.
   */
  public function testNonBookInterfaceBundleClass(): void {
    $this->drupalLogin($this->drupalCreateUser([
      'access content',
      'create custom_book content',
      'create new books',
      'add content to books',
    ]));

    // The form loads, but Book can't add its outline elements.
    $this->drupalGet('node/add/custom_book');
    $this->assertSession()->statusCodeEquals(200);
    $this->assertSession()->fieldNotExists('book[bid]');

    // A warning was logged naming the class and node type.
    $db = \Drupal::database();
    $records = $db->select('watchdog', 'w')
      ->fields('w', ['message', 'variables'])
      ->condition('wid', $this->lastWid, '>')
      ->condition('type', 'book')
      ->condition('severity', RfcLogLevel::WARNING)
      ->condition('message', $db->escapeLike('The bundle class %class') . '%', 'LIKE')
      ->execute()
      ->fetchAll();

    $this->assertNotEmpty($records, 'A bundle class warning was logged.');
    $variables = unserialize($records[0]->variables, ['allowed_classes' => FALSE]);
    $this->assertSame(NonBookNode::class, $variables['%class']);
    $this->assertSame('custom_book', $variables['%type']);
  }

}
