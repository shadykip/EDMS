<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class DocumentReferenceGenerator
{
    public function next(?int $year = null): string
    {
        $targetYear = $year ?? (int) now()->format('Y');

        $row = DB::selectOne(
            'INSERT INTO document_sequences (year, last_value)
             VALUES (?, 1)
             ON CONFLICT (year)
             DO UPDATE SET last_value = document_sequences.last_value + 1
             RETURNING last_value',
            [$targetYear]
        );

        $padded = str_pad((string) $row->last_value, 4, '0', STR_PAD_LEFT);

        return "DOC-{$targetYear}-{$padded}";
    }
}
