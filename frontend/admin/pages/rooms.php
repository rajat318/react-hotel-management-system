<?php
$page_title = 'Manage Rooms';
include '../includes/header.php';

$msg = $_GET['msg'] ?? '';
$error = '';

// DELETE
if (isset($_GET['delete']) && is_numeric($_GET['delete'])) {
    $rid = (int)$_GET['delete'];
    $del = $conn->prepare("DELETE FROM rooms WHERE id=?");
    $del->bind_param('i', $rid);

    if ($del->execute()) {
        header("Location: rooms.php?msg=" . urlencode('Room deleted successfully.'));
        exit();
    }

    $error = 'This room could not be deleted. It may already be linked to bookings.';
}

// ADD / EDIT
if ($_SERVER['REQUEST_METHOD'] == 'POST') {
    $room_number = trim($_POST['room_number']);
    $type_id     = (int)$_POST['type_id'];
    $price       = (float)$_POST['price_per_night'];
    $capacity    = (int)$_POST['capacity'];
    $description = trim($_POST['description']);
    $amenities   = trim($_POST['amenities']);
    $status      = $_POST['status'];
    $edit_id     = (int)($_POST['edit_id'] ?? 0);

    // Handle image upload
    $image = $_POST['existing_image'] ?? '';
    if (isset($_FILES['image']) && $_FILES['image']['error'] === 0) {
        $ext = strtolower(pathinfo($_FILES['image']['name'], PATHINFO_EXTENSION));
        $allowed = ['jpg', 'jpeg', 'png', 'webp', 'gif'];

        if (in_array($ext, $allowed, true)) {
            $uploadDir = __DIR__ . '/../../uploads/rooms/';
            if (!is_dir($uploadDir)) {
                mkdir($uploadDir, 0777, true);
            }

            $fname = 'room_' . time() . '_' . mt_rand(1000, 9999) . '.' . $ext;
            $dest = $uploadDir . $fname;

            if (move_uploaded_file($_FILES['image']['tmp_name'], $dest)) {
                $image = $fname;
            } else {
                $error = 'Room image upload failed.';
            }
        } else {
            $error = 'Only JPG, JPEG, PNG, WEBP, and GIF images are allowed.';
        }
    }

    if (!$error && $edit_id > 0) {
        $upd = $conn->prepare("UPDATE rooms SET room_number=?, type_id=?, price_per_night=?, capacity=?, description=?, amenities=?, image=?, status=? WHERE id=?");
        $upd->bind_param('siddssssi', $room_number, $type_id, $price, $capacity, $description, $amenities, $image, $status, $edit_id);

        if ($upd->execute()) {
            header("Location: rooms.php?msg=" . urlencode('Room updated successfully.'));
            exit();
        }

        $error = 'Room update failed. Please check the room number and try again.';
    } elseif (!$error) {
        $ins = $conn->prepare("INSERT INTO rooms (room_number, type_id, price_per_night, capacity, description, amenities, image, status) VALUES (?,?,?,?,?,?,?,?)");
        $ins->bind_param('siddssss', $room_number, $type_id, $price, $capacity, $description, $amenities, $image, $status);

        if ($ins->execute()) {
            header("Location: rooms.php?msg=" . urlencode('Room added successfully.'));
            exit();
        }

        $error = 'Room creation failed. Please check the room number and try again.';
    }
}

// Fetch room for editing
$edit_room = null;
if (isset($_GET['edit']) && is_numeric($_GET['edit'])) {
    $edit_room_id = (int) $_GET['edit'];
    $er = $conn->prepare("SELECT * FROM rooms WHERE id=?");
    $er->bind_param('i', $edit_room_id);
    $er->execute();
    $edit_room = $er->get_result()->fetch_assoc();
}

$show_form = isset($_GET['action']) && $_GET['action']=='add' || $edit_room;

// All rooms
$rooms = $conn->query("SELECT r.*, t.name as type_name FROM rooms r JOIN room_types t ON r.type_id=t.id ORDER BY r.created_at DESC");
$room_types = $conn->query("SELECT * FROM room_types");
?>

<?php if($msg): ?><div class="alert alert-success"><?= htmlspecialchars($msg) ?></div><?php endif; ?>
<?php if($error): ?><div class="alert alert-danger"><?= htmlspecialchars($error) ?></div><?php endif; ?>

<div class="card-header" style="margin-bottom:20px;">
    <h3 style="font-size:1.1rem;color:#1a1a2e;">All Rooms</h3>
    <a href="?action=add" class="btn btn-gold btn-sm">+ Add New Room</a>
</div>

<!-- ADD/EDIT FORM -->
<?php if($show_form): ?>
<div class="card" style="margin-bottom:28px;">
    <h3 style="margin-bottom:20px;"><?= $edit_room ? 'Edit Room #'.$edit_room['room_number'] : 'Add New Room' ?></h3>
    <form method="POST" enctype="multipart/form-data">
        <?php if($edit_room): ?>
        <input type="hidden" name="edit_id" value="<?= $edit_room['id'] ?>">
        <input type="hidden" name="existing_image" value="<?= htmlspecialchars($edit_room['image'] ?? '') ?>">
        <?php endif; ?>
        <div class="form-grid">
            <div class="form-group">
                <label>Room Number *</label>
                <input type="text" name="room_number" value="<?= htmlspecialchars($edit_room['room_number'] ?? '') ?>" required placeholder="e.g. 101">
            </div>
            <div class="form-group">
                <label>Room Type *</label>
                <select name="type_id" required>
                    <?php $room_types->data_seek(0); while($rt = $room_types->fetch_assoc()): ?>
                    <option value="<?= $rt['id'] ?>" <?= isset($edit_room) && $edit_room['type_id']==$rt['id'] ? 'selected' : '' ?>><?= htmlspecialchars($rt['name']) ?></option>
                    <?php endwhile; ?>
                </select>
            </div>
            <div class="form-group">
                <label>Price Per Night (₹) *</label>
                <input type="number" name="price_per_night" value="<?= $edit_room['price_per_night'] ?? '' ?>" required min="0" step="0.01">
            </div>
            <div class="form-group">
                <label>Capacity (guests)</label>
                <input type="number" name="capacity" value="<?= $edit_room['capacity'] ?? 2 ?>" min="1" max="10">
            </div>
            <div class="form-group">
                <label>Status</label>
                <select name="status">
                    <option value="available" <?= isset($edit_room) && $edit_room['status']=='available' ? 'selected' : '' ?>>Available</option>
                    <option value="maintenance" <?= isset($edit_room) && $edit_room['status']=='maintenance' ? 'selected' : '' ?>>Maintenance</option>
                </select>
            </div>
            <div class="form-group">
                <label>Room Image</label>
                <input type="file" name="image" accept="image/*">
                <?php if(!empty($edit_room['image'])): ?>
                <small style="color:#888;">Current: <?= htmlspecialchars($edit_room['image']) ?></small>
                <div style="margin-top:10px;">
                    <img src="/react-hotel-management-system/frontend/uploads/rooms/<?= htmlspecialchars($edit_room['image']) ?>" alt="Current room image" style="width:120px;height:80px;object-fit:cover;border-radius:10px;border:1px solid #e8e4dc;">
                </div>
                <?php endif; ?>
            </div>
        </div>
        <div class="form-group">
            <label>Amenities (comma-separated)</label>
            <input type="text" name="amenities" value="<?= htmlspecialchars($edit_room['amenities'] ?? '') ?>" placeholder="WiFi,TV,AC,Mini Bar">
        </div>
        <div class="form-group">
            <label>Description</label>
            <textarea name="description" rows="4"><?= htmlspecialchars($edit_room['description'] ?? '') ?></textarea>
        </div>
        <div style="display:flex;gap:12px;">
            <button type="submit" class="btn btn-gold"><?= $edit_room ? 'Update Room' : 'Add Room' ?></button>
            <a href="rooms.php" class="btn btn-outline">Cancel</a>
        </div>
    </form>
</div>
<?php endif; ?>

<!-- ROOMS TABLE -->
<div class="card">
    <div class="table-wrap">
        <table>
            <thead>
                <tr>
                    <th>Room No.</th>
                    <th>Type</th>
                    <th>Price/Night</th>
                    <th>Capacity</th>
                    <th>Amenities</th>
                    <th>Status</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                <?php if($rooms->num_rows == 0): ?>
                <tr><td colspan="7" style="text-align:center;color:#aaa;padding:30px;">No rooms found. Add one!</td></tr>
                <?php else: while($r = $rooms->fetch_assoc()): ?>
                <tr>
                    <td><strong>Room <?= htmlspecialchars($r['room_number']) ?></strong></td>
                    <td><?= htmlspecialchars($r['type_name']) ?></td>
                    <td>₹<?= number_format($r['price_per_night']) ?></td>
                    <td>👥 <?= $r['capacity'] ?></td>
                    <td style="font-size:0.82rem;color:#888;"><?= htmlspecialchars(substr($r['amenities'],0,40)) ?>...</td>
                    <td>
                        <?php $sc = $r['status']=='available' ? 'badge-success' : 'badge-warning'; ?>
                        <span class="badge <?= $sc ?>"><?= ucfirst($r['status']) ?></span>
                    </td>
                    <td>
                        <a href="?edit=<?= $r['id'] ?>" class="btn btn-info btn-sm">Edit</a>
                        <a href="?delete=<?= $r['id'] ?>" class="btn btn-danger btn-sm" onclick="return confirm('Delete Room <?= $r['room_number'] ?>?')">Delete</a>
                    </td>
                </tr>
                <?php endwhile; endif; ?>
            </tbody>
        </table>
    </div>
</div>

<?php include '../includes/footer.php'; ?>
