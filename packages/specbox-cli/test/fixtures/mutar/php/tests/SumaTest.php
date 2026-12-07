<?php

declare(strict_types=1);

namespace Tests;

use App\Suma;
use PHPUnit\Framework\TestCase;

final class SumaTest extends TestCase
{
    public function testSumaDosImportes(): void
    {
        self::assertSame(5, Suma::de(2, 3));
    }
}
