import { execFile } from 'node:child_process'
import { access, cp, mkdir, readFile, readdir, rename, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, parse, relative, sep } from 'node:path'
import { promisify } from 'node:util'
import type {
  DirectorySnapshot,
  FavoriteLocation,
  FileEntry,
  FileInfo,
  FilePreview,
  InitialState
} from '../shared/contracts'

const execFileAsync = promisify(execFile)
const imageMimeTypes: Record<string, string> = {
  avif: 'image/avif',
  gif: 'image/gif',
  heic: 'image/heic',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
  webp: 'image/webp'
}
const textExtensions = new Set([
  'css', 'csv', 'env', 'go', 'html', 'ini', 'js', 'json', 'jsx', 'log', 'md', 'mjs', 'py', 'rs', 'sh', 'sql',
  'toml', 'ts', 'tsx', 'txt', 'xml', 'yaml', 'yml'
])

function assertAbsolutePath(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !isAbsolute(value)) {
    throw new TypeError('Expected an absolute filesystem path')
  }
}

function assertFileName(value: unknown): asserts value is string {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value === '.' ||
    value === '..' ||
    value.includes('/') ||
    value.includes('\0')
  ) {
    throw new TypeError('Expected a valid file name')
  }
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function getMacosHiddenPaths(directoryPath: string): Promise<ReadonlySet<string>> {
  if (process.platform !== 'darwin') return new Set()
  try {
    const { stdout } = await execFileAsync(
      '/usr/bin/find',
      [directoryPath, '-mindepth', '1', '-maxdepth', '1', '-flags', 'hidden', '-print0'],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
    )
    return new Set(stdout.split('\0').filter(Boolean))
  } catch {
    // Keep directory browsing available if native hidden-flag detection fails.
    return new Set()
  }
}

export async function getInitialState(): Promise<InitialState> {
  const homePath = homedir()
  const candidates: FavoriteLocation[] = [
    { id: 'home', label: basename(homePath), path: homePath, icon: 'home' },
    { id: 'desktop', label: 'Desktop', path: join(homePath, 'Desktop'), icon: 'desktop' },
    { id: 'documents', label: 'Documents', path: join(homePath, 'Documents'), icon: 'documents' },
    { id: 'downloads', label: 'Downloads', path: join(homePath, 'Downloads'), icon: 'downloads' }
  ]

  const availability = await Promise.all(candidates.map((favorite) => pathExists(favorite.path)))
  return {
    homePath,
    favorites: candidates.filter((_, index) => availability[index])
  }
}

export async function readDirectory(path: unknown): Promise<DirectorySnapshot> {
  assertAbsolutePath(path)
  const directoryStats = await stat(path)
  if (!directoryStats.isDirectory()) {
    throw new Error(`Not a directory: ${path}`)
  }

  const [dirents, macosHiddenPaths] = await Promise.all([
    readdir(path, { withFileTypes: true }),
    getMacosHiddenPaths(path)
  ])
  const entryResults = await Promise.all(
    dirents.map(async (dirent): Promise<FileEntry | null> => {
      const entryPath = join(path, dirent.name)
      try {
        const entryStats = await stat(entryPath)
        return {
          name: dirent.name,
          path: entryPath,
          kind: entryStats.isDirectory() ? 'directory' : 'file',
          size: entryStats.size,
          modifiedAt: entryStats.mtimeMs,
          isHidden: dirent.name.startsWith('.') || macosHiddenPaths.has(entryPath),
          isSymbolicLink: dirent.isSymbolicLink(),
          extension: entryStats.isDirectory() ? '' : extname(dirent.name).slice(1).toLowerCase()
        }
      } catch {
        // The item may disappear between readdir and stat.
        return null
      }
    })
  )

  const entries = entryResults.filter((entry): entry is FileEntry => entry !== null)
  entries.sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'directory' ? -1 : 1
    return left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: 'base' })
  })

  const root = parse(path).root
  return {
    path,
    parentPath: path === root ? null : dirname(path),
    entries
  }
}

export async function createDirectory(parentPath: unknown, name: unknown): Promise<string> {
  assertAbsolutePath(parentPath)
  assertFileName(name)
  const newPath = join(parentPath, name.trim())
  await mkdir(newPath)
  return newPath
}

export async function renamePath(path: unknown, name: unknown): Promise<string> {
  assertAbsolutePath(path)
  assertFileName(name)
  const targetPath = join(dirname(path), name.trim())
  await rename(path, targetPath)
  return targetPath
}

export async function duplicatePath(path: unknown): Promise<string> {
  assertAbsolutePath(path)
  const sourceStats = await stat(path)
  const extension = sourceStats.isDirectory() ? '' : extname(path)
  const originalName = basename(path, extension)
  const parentPath = dirname(path)
  const targetPath = await findAvailablePath(parentPath, originalName, extension, ' copy')
  await cp(path, targetPath, { recursive: sourceStats.isDirectory(), errorOnExist: true })
  return targetPath
}

export async function movePaths(paths: unknown, targetDirectory: unknown): Promise<string[]> {
  if (!Array.isArray(paths) || paths.length === 0) throw new TypeError('Expected at least one source path')
  assertAbsolutePath(targetDirectory)
  const targetStats = await stat(targetDirectory)
  if (!targetStats.isDirectory()) throw new Error(`Move target is not a directory: ${targetDirectory}`)

  return Promise.all(
    paths.map(async (sourceValue) => {
      assertAbsolutePath(sourceValue)
      const sourcePath = sourceValue
      if (parse(sourcePath).root === sourcePath) throw new Error('The filesystem root cannot be moved')
      const targetPath = join(targetDirectory, basename(sourcePath))
      if (sourcePath === targetPath) return sourcePath
      const nestedPath = relative(sourcePath, targetDirectory)
      if (nestedPath === '' || (!nestedPath.startsWith(`..${sep}`) && nestedPath !== '..')) {
        throw new Error('A folder cannot be moved into itself')
      }
      if (await pathExists(targetPath)) throw new Error(`An item named “${basename(sourcePath)}” already exists`)

      try {
        await rename(sourcePath, targetPath)
      } catch (error) {
        if (!isNodeError(error) || error.code !== 'EXDEV') throw error
        const sourceStats = await stat(sourcePath)
        await cp(sourcePath, targetPath, { recursive: sourceStats.isDirectory(), errorOnExist: true })
        await rm(sourcePath, { recursive: sourceStats.isDirectory() })
      }
      return targetPath
    })
  )
}

export async function compressPath(path: unknown): Promise<string> {
  assertAbsolutePath(path)
  await stat(path)
  const parentPath = dirname(path)
  const archivePath = await findAvailablePath(parentPath, basename(path), '.zip', '')
  await execFileAsync('/usr/bin/ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', path, archivePath])
  return archivePath
}

export async function getFileInfo(path: unknown): Promise<FileInfo> {
  assertAbsolutePath(path)
  const fileStats = await stat(path)
  return {
    path,
    name: basename(path),
    kind: fileStats.isDirectory() ? 'directory' : 'file',
    size: fileStats.size,
    createdAt: fileStats.birthtimeMs,
    modifiedAt: fileStats.mtimeMs,
    accessedAt: fileStats.atimeMs,
    permissions: (fileStats.mode & 0o777).toString(8).padStart(3, '0')
  }
}

export async function getFilePreview(path: unknown): Promise<FilePreview> {
  assertAbsolutePath(path)
  const fileStats = await stat(path)
  if (!fileStats.isFile()) return { type: 'unsupported' }
  const extension = extname(path).slice(1).toLowerCase()
  const imageMimeType = imageMimeTypes[extension]
  if (imageMimeType && fileStats.size <= 16 * 1024 * 1024) {
    const data = await readFile(path)
    return { type: 'image', dataUrl: `data:${imageMimeType};base64,${data.toString('base64')}` }
  }
  if (textExtensions.has(extension) || fileStats.size <= 64 * 1024) {
    const limit = 512 * 1024
    const data = await readFile(path)
    return {
      type: 'text',
      content: data.subarray(0, limit).toString('utf8'),
      truncated: data.length > limit
    }
  }
  return { type: 'unsupported' }
}

async function findAvailablePath(
  parentPath: string,
  baseName: string,
  extension: string,
  suffix: string
): Promise<string> {
  for (let index = 1; index < 10_000; index += 1) {
    const counter = index === 1 ? '' : ` ${index}`
    const candidate = join(parentPath, `${baseName}${suffix}${counter}${extension}`)
    if (!(await pathExists(candidate))) return candidate
  }
  throw new Error('Unable to choose an available file name')
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}

export function validateAbsolutePath(path: unknown): asserts path is string {
  assertAbsolutePath(path)
}
