<?php

declare(strict_types=1);

namespace App;

final class Suma
{
    public static function de(int $a, int $b): int
    {
        if ($a < 0) {
            throw new \InvalidArgumentException('negativo');
        }

        return $a + $b;
    }
}
