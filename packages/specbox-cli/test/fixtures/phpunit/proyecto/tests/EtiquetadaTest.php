<?php

declare(strict_types=1);

namespace Tests;

use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\TestCase;

#[Group('UC-15401')]
final class EtiquetadaTest extends TestCase
{
    public function testNoRecorreNada(): void
    {
        $this->assertTrue(true);
    }
}
