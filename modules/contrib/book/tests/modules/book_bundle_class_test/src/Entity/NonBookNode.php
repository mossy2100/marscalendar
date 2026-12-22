<?php

declare(strict_types=1);

namespace Drupal\book_bundle_class_test\Entity;

use Drupal\node\Entity\Node;

/**
 * A node bundle class that does not implement \Drupal\book\BookInterface.
 */
class NonBookNode extends Node {}
