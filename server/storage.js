import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadBucketCommand } from '@aws-sdk/client-s3';

// S3-compatible object storage config
const s3Config = {
  endpoint: 'http://object-storage.objectstorage-system.svc.cluster.local',
  region: 'us-east-1',
  credentials: {
    accessKeyId: '29eqwqxf',
    secretAccessKey: 't4ph76ngmv7m6vtl',
  },
  forcePathStyle: true,
};

const s3Client = new S3Client(s3Config);
const BUCKET_NAME = '29eqwqxf-c4t';

// Public base URL for accessing stored files (external)
const PUBLIC_BASE_URL = 'https://objectstorageapi.bja.sealos.run';

/**
 * Ensure the bucket is accessible
 */
export async function ensureBucket() {
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: BUCKET_NAME }));
    console.log(`Object storage bucket "${BUCKET_NAME}" is accessible`);
  } catch (e) {
    console.error(`Bucket "${BUCKET_NAME}" is not accessible:`, e.message);
    throw e;
  }
}

/**
 * Upload a file to object storage
 * @param {string} key - Object key (file path in bucket)
 * @param {Buffer|Uint8Array} body - File content
 * @param {string} contentType - MIME type
 * @returns {string} The public URL for accessing the file
 */
export async function uploadFile(key, body, contentType = 'image/jpeg') {
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    Body: body,
    ContentType: contentType,
  });

  await s3Client.send(command);
  // Return external URL directly for public access
  return `${PUBLIC_BASE_URL}/${BUCKET_NAME}/${key}`;
}

/**
 * Get a file from object storage
 * @param {string} key - Object key
 * @returns {object|undefined}
 */
export async function getFile(key) {
  try {
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });
    const response = await s3Client.send(command);
    return response;
  } catch (e) {
    if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) {
      return null;
    }
    throw e;
  }
}

/**
 * Delete a file from object storage
 * @param {string} key - Object key
 */
export async function deleteFile(key) {
  const command = new DeleteObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  });
  await s3Client.send(command);
}

/**
 * Extract the storage key from an image_url
 * @param {string} imageUrl - URL
 * @returns {string|null} Key like works/xxx.jpg
 */
export function extractKey(imageUrl) {
  if (!imageUrl) return null;
  // Format: https://objectstorageapi.bja.sealos.run/29eqwqxf-c4t/works/xxx.jpg
  const prefix = `${PUBLIC_BASE_URL}/${BUCKET_NAME}/`;
  if (imageUrl.startsWith(prefix)) {
    return imageUrl.slice(prefix.length);
  }
  // Legacy format: /api/storage/works/xxx.jpg
  if (imageUrl.startsWith('/api/storage/')) {
    return imageUrl.slice('/api/storage/'.length);
  }
  // Legacy format: /uploads/xxx.jpg
  if (imageUrl.startsWith('/uploads/')) {
    return imageUrl.slice('/uploads/'.length);
  }
  return null;
}
