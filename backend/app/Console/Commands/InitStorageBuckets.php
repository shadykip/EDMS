<?php

namespace App\Console\Commands;

use Aws\S3\S3Client;
use Illuminate\Console\Command;

class InitStorageBuckets extends Command
{
    protected $signature = 'dms:init-storage';
    protected $description = 'Provision private MinIO buckets with versioning enabled';

    public function handle(): int
    {
        $client = new S3Client([
            'version' => 'latest',
            'region' => config('filesystems.disks.s3.region', 'us-east-1'),
            'endpoint' => config('filesystems.disks.s3.endpoint'),
            'use_path_style_endpoint' => true,
            'credentials' => [
                'key' => config('filesystems.disks.s3.key'),
                'secret' => config('filesystems.disks.s3.secret'),
            ],
        ]);

        $buckets = [
            env('AWS_BUCKET', 'dms-documents-vault'),
            env('AWS_QUARANTINE_BUCKET', 'dms-quarantine-zone'),
        ];

        foreach ($buckets as $bucket) {
            if (! $client->doesBucketExist($bucket)) {
                $client->createBucket(['Bucket' => $bucket]);
                $this->info("Created private bucket: {$bucket}");
            } else {
                $this->line("Bucket already exists: {$bucket}");
            }

            // Enable object-level versioning on the vault bucket as a secondary defense against accidental deletion
            if ($bucket === env('AWS_BUCKET', 'dms-documents-vault')) {
                $client->putBucketVersioning([
                    'Bucket' => $bucket,
                    'VersioningConfiguration' => ['Status' => 'Enabled'],
                ]);
                $this->info("Enabled object versioning on: {$bucket}");
            }
        }

        return self::SUCCESS;
    }
}
