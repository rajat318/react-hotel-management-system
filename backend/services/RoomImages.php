<?php
declare(strict_types=1);

const ROOM_IMAGE_TYPES = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
const ROOM_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

function managedRoomImagePath(string $name): ?string
{
    if (!preg_match('/^upload_[a-f0-9]{32}\.(?:jpg|png|webp)$/D', $name)) {
        return null;
    }
    return dirname(__DIR__) . '/storage/rooms/' . $name;
}

function storeRoomImage(array $upload): string
{
    $tmp = $upload['tmp_name'] ?? null;
    if (($upload['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_string($tmp) || !is_uploaded_file($tmp)) {
        throw new BookingFailure(422, 'INVALID_IMAGE', 'Choose a JPEG, PNG or WebP image of up to 2 MB.');
    }
    $size = filesize($tmp);
    if ($size === false || $size < 1 || $size > ROOM_IMAGE_MAX_BYTES) {
        throw new BookingFailure(422, 'INVALID_IMAGE', 'The room image must be no larger than 2 MB.');
    }

    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp);
    $extension = array_search($mime, ROOM_IMAGE_TYPES, true);
    $dimensions = @getimagesize($tmp);
    if ($extension === false || !$dimensions || $dimensions['mime'] !== $mime
        || $dimensions[0] < 1 || $dimensions[1] < 1 || $dimensions[0] > 4096 || $dimensions[1] > 4096) {
        throw new BookingFailure(422, 'INVALID_IMAGE', 'Use a valid JPEG, PNG or WebP image up to 4096 pixels on each side.');
    }

    $name = 'upload_' . bin2hex(random_bytes(16)) . '.' . $extension;
    $path = managedRoomImagePath($name);
    $directory = dirname($path);
    if ((!is_dir($directory) && !@mkdir($directory, 0750, true) && !is_dir($directory))
        || !move_uploaded_file($tmp, $path)) {
        throw new RuntimeException('The room image could not be stored.');
    }
    return $name;
}

function removeManagedRoomImage(?string $name): void
{
    $path = managedRoomImagePath($name ?? '');
    if ($path !== null && is_file($path) && !@unlink($path)) {
        error_log('A replaced room image could not be removed.');
    }
}

function serveRoomImage(string $name, string $method): void
{
    if (!in_array($method, ['GET', 'HEAD'], true)) {
        apiError(405, 'METHOD_NOT_ALLOWED', 'This endpoint only accepts GET or HEAD.', ['Allow' => 'GET, HEAD']);
    }
    $path = managedRoomImagePath($name);
    if ($path === null) apiError(404, 'IMAGE_NOT_FOUND', 'Room image not found.');
    $file = @fopen($path, 'rb');
    if ($file === false) apiError(404, 'IMAGE_NOT_FOUND', 'Room image not found.');

    header('Content-Type: ' . ROOM_IMAGE_TYPES[pathinfo($name, PATHINFO_EXTENSION)]);
    header('Cache-Control: public, max-age=86400');
    if ($method === 'GET') fpassthru($file);
    fclose($file);
    exit;
}
