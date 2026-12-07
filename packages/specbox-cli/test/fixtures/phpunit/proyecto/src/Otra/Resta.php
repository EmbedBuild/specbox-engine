<?php

declare(strict_types=1);

namespace App\Otra;

final class Resta
{
    public function de(int $a, int $b): int
    {
        $resultado = $a - $b;

        return $resultado;
    }
}
