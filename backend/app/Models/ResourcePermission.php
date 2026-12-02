<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ResourcePermission extends Model
{
    use HasUuids;

    protected $fillable = [
        'resource_type',
        'resource_id',
        'grantee_type',
        'grantee_id',
        'access_level',
        'granted_by',
    ];
}
