import { afterEach, describe, expect, it } from 'vitest'
import { execFile } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import {
  compressPath,
  duplicatePath,
  getFileInfo,
  getFilePreview,
  movePaths,
  readDirectory
} from '../src/main/filesystem'

const temporaryPaths: string[] = []
const execFileAsync = promisify(execFile)

afterEach(async () => {
  await Promise.all(temporaryPaths.splice(0).map((path) => rm(path, { force: true, recursive: true })))
})

async function createFixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'shadow-finder-test-'))
  temporaryPaths.push(root)
  await mkdir(join(root, 'folder'))
  await writeFile(join(root, 'notes.txt'), 'hello finder')
  return root
}

describe('filesystem operations', () => {
  it('reads, previews, and describes real files', async () => {
    const root = await createFixture()
    const snapshot = await readDirectory(root)
    expect(snapshot.entries.map((entry) => entry.name)).toEqual(['folder', 'notes.txt'])

    const preview = await getFilePreview(join(root, 'notes.txt'))
    expect(preview).toMatchObject({ type: 'text', content: 'hello finder', truncated: false })
    const info = await getFileInfo(join(root, 'notes.txt'))
    expect(info.kind).toBe('file')
    expect(info.size).toBe(12)
  })

  it.skipIf(process.platform !== 'darwin')('recognizes macOS hidden flags and dot files', async () => {
    const root = await createFixture()
    const hiddenDirectory = join(root, 'system-hidden')
    await mkdir(hiddenDirectory)
    await writeFile(join(root, '.dotfile'), 'hidden')
    await execFileAsync('/usr/bin/chflags', ['hidden', hiddenDirectory])

    const snapshot = await readDirectory(root)
    const entries = new Map(snapshot.entries.map((entry) => [entry.name, entry]))
    expect(entries.get('system-hidden')?.isHidden).toBe(true)
    expect(entries.get('.dotfile')?.isHidden).toBe(true)
    expect(entries.get('notes.txt')?.isHidden).toBe(false)
  })

  it('duplicates and moves items without overwriting', async () => {
    const root = await createFixture()
    const copyPath = await duplicatePath(join(root, 'notes.txt'))
    expect(copyPath).toBe(join(root, 'notes copy.txt'))
    expect(await readFile(copyPath, 'utf8')).toBe('hello finder')

    const target = join(root, 'target')
    await mkdir(target)
    const [movedPath] = await movePaths([copyPath], target)
    expect(movedPath).toBe(join(target, 'notes copy.txt'))
    await expect(stat(copyPath)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('creates a Finder-compatible zip archive', async () => {
    const root = await createFixture()
    const archivePath = await compressPath(join(root, 'folder'))
    expect(archivePath).toBe(join(root, 'folder.zip'))
    expect((await stat(archivePath)).size).toBeGreaterThan(0)
  })
})
