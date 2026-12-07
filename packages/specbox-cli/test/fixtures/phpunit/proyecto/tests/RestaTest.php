<?php

declare(strict_types=1);

namespace Tests;

use App\Otra\Resta;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class RestaTest extends TestCase
{
    /** @return array<string, array{int, int, int}> */
    public static function casos(): array
    {
        return ['cero' => [0, 0, 0], 'uno' => [1, 0, 1]];
    }

    #[DataProvider('casos')]
    public function testResta(int $a, int $b, int $esperado): void
    {
        $this->assertSame($esperado, (new Resta())->de($a, $b));
    }
}
