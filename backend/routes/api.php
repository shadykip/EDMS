<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DocumentController;
use App\Http\Controllers\Api\FolderController;
use App\Http\Controllers\Api\PermissionController;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Public Authentication (rate-limited against brute-force)
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:10,1');

// Protected Enterprise DMS Endpoints
Route::middleware(['auth:sanctum', 'throttle:120,1'])->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    // Directory of Workspace Users & Departments for Access Control Selectors
    Route::get('/users', function (Request $request) {
        $users = User::orderBy('name')->get(['id', 'name', 'email', 'role', 'department']);
        $departments = $users->pluck('department')->filter()->unique()->values();
        return response()->json([
            'data' => $users,
            'departments' => $departments,
        ]);
    });

    // Folders
    Route::get('/folders', [FolderController::class, 'index']);
    Route::post('/folders', [FolderController::class, 'store']);
    Route::patch('/folders/{folder}/move', [FolderController::class, 'move']);

    // Documents, Recently Viewed, Versions, Workflow & Previews
    Route::get('/documents', [DocumentController::class, 'index']);
    Route::get('/documents/recent', [DocumentController::class, 'recent']);
    Route::post('/documents', [DocumentController::class, 'store']);
    Route::get('/documents/{document}', [DocumentController::class, 'show']);
    Route::patch('/documents/{document}/move', [DocumentController::class, 'move']);
    Route::post('/documents/{document}/versions', [DocumentController::class, 'uploadVersion']);
    Route::post('/documents/{document}/status', [DocumentController::class, 'transitionStatus']);
    Route::post('/documents/{document}/rollback/{version}', [DocumentController::class, 'rollback']);
    Route::get('/documents/{document}/presigned-url', [DocumentController::class, 'presignedUrl']);
    Route::get('/documents/{document}/audit-logs', [DocumentController::class, 'auditTrail']);

    // Granular Sharing & Permissions
    Route::get('/permissions', [PermissionController::class, 'index']);
    Route::post('/permissions', [PermissionController::class, 'store']);
    Route::delete('/permissions/{permission}', [PermissionController::class, 'destroy']);
});
