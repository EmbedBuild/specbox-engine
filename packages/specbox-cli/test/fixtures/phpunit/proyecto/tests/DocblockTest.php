<?php

declare(strict_types=1);

namespace Tests;

use PHPUnit\Framework\TestCase;

final class DocblockTest extends TestCase
{
    /** @group UC-15401 */
    public function testDeLaUc(): void
    {
        $this->assertTrue(true);
    }

    public function testOtra(): void
    {
        $this->assertTrue(true);
    }
}
