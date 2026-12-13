import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { pathToFileURL } from 'node:url'
import { connectAiven } from './check-aiven.js'

const originals = {
  101: 'room_1775927827_5210.jpg',
  102: 'room_1775927827_5210.jpg',
  201: 'room_1775937790_7389.jpeg',
  202: 'room_1775937790_7389.jpeg',
  301: 'room_1775937800_1086.jpeg',
  401: 'room_1775937817_8067.jpeg',
}
const numbers = Object.keys(originals)
const filename = (number) => 'room-' + number + '.webp'

async function verifyDeployment() {
  for (const number of numbers) {
    const path = '/frontend/uploads/rooms/' + filename(number)
    const response = await fetch('https://grandazure.onrender.com' + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-type'), 'image/webp')
    const local = readFileSync(new URL('..' + path, import.meta.url))
    assert.ok(local.equals(Buffer.from(await response.arrayBuffer())))
  }
}

export async function updateRoomPhotos(db) {
  const [[target]] = await db.query('SELECT DATABASE() AS db')
  assert.equal(target.db, 'defaultdb')
  const select =
    'SELECT * FROM rooms WHERE room_number IN (?) ORDER BY room_number'
  await db.beginTransaction()
  try {
    const [rows] = await db.query(select + ' FOR UPDATE', [numbers])
    assert.deepEqual(
      rows.map((row) => row.room_number),
      numbers,
    )
    let changed = 0
    for (const row of rows) {
      const image = filename(row.room_number)
      if (row.image === image) continue
      // Never replace a newer administrator upload.
      assert.equal(row.image, originals[row.room_number])
      const [result] = await db.execute(
        'UPDATE rooms SET image=? WHERE id=? AND image=?',
        [image, row.id, row.image],
      )
      assert.equal(result.affectedRows, 1)
      changed++
    }
    const [after] = await db.query(select, [numbers])
    assert.deepEqual(
      after,
      rows.map((row) => ({ ...row, image: filename(row.room_number) })),
    )
    await db.commit()
    return changed
  } catch (error) {
    await db.rollback()
    throw error
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (
    !process.stdin.isTTY ||
    !process.stdout.isTTY ||
    !process.argv.includes('--apply')
  ) {
    console.error('Run interactively with --apply after deployment.')
    process.exitCode = 1
  } else {
    process.title = 'Grand Azure | Update six room photos'
    let db
    const report = {}
    try {
      console.log(
        'Checking six deployed WebP files before updating Aiven defaultdb.',
      )
      await verifyDeployment()
      console.log('PASS Deployed files match local copies.')
      db = await connectAiven()
      report.changed = await updateRoomPhotos(db)
      console.log(
        'PASS Verified all six photos. Updated references:',
        report.changed,
      )
    } catch (error) {
      report.error = /^[A-Z_0-9]+$/.test(error.code)
        ? error.code
        : 'UPDATE_FAILED'
      console.error(
        'FAIL',
        report.error,
        'Check deployed files and current image references.',
      )
      process.exitCode = 1
    } finally {
      await db?.end()
    }
    if (process.env.SCHEMA_SUMMARY === '1') {
      writeFileSync(
        join(tmpdir(), 'grand-azure-photos-' + process.pid + '.json'),
        JSON.stringify(report),
        { flag: 'wx', mode: 0o600 },
      )
    }
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    await rl.question(
      'Press Enter when finished reviewing to close this window.',
    )
    rl.close()
  }
}
