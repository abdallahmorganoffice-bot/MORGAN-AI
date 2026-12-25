import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { StorageAdapter } from './types';

export class LocalConfinedStorageAdapter implements StorageAdapter {
  public readonly adapterName = 'LocalConfinedStorageAdapter';
  private readonly baseDir: string;

  constructor(storageDir?: string) {
    this.baseDir = path.resolve(storageDir || process.env.STORAGE_DIR || './storage');
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  private resolveSafePath(safeStorageName: string): string {
    if (!safeStorageName || /[/\\]|\.\./.test(safeStorageName)) {
      throw new Error('INVALID_STORAGE_PATH: Path traversal rejected.');
    }
    const cleanName = path.basename(safeStorageName);
    const resolved = path.resolve(this.baseDir, cleanName);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new Error('INVALID_STORAGE_PATH: Resolved path escapes storage boundary.');
    }
    return resolved;
  }

  public saveFile(params: { safeStorageName: string; content: Buffer }): { sizeBytes: number; sha256: string } {
    const filePath = this.resolveSafePath(params.safeStorageName);
    fs.writeFileSync(filePath, params.content);
    const sha256 = crypto.createHash('sha256').update(params.content).digest('hex');
    return { sizeBytes: params.content.byteLength, sha256 };
  }

  public readFile(safeStorageName: string): Buffer {
    const filePath = this.resolveSafePath(safeStorageName);
    return fs.readFileSync(filePath);
  }

  public deleteFile(safeStorageName: string): void {
    const filePath = this.resolveSafePath(safeStorageName);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  public exists(safeStorageName: string): boolean {
    try {
      const filePath = this.resolveSafePath(safeStorageName);
      return fs.existsSync(filePath);
    } catch {
      return false;
    }
  }
}

/**
 * Zero-spend Starter Tier storage adapter.
 * Firebase Storage and Secret Manager are unavailable without billing;
 * v1 delivers text results stored inside the database.
 */
export class DisabledStorageProvider implements StorageAdapter {
  public readonly adapterName = 'DisabledStorageProvider';
  public readonly enabled = false;

  public saveFile(_params: { safeStorageName: string; content: Buffer }): { sizeBytes: number; sha256: string } {
    throw new Error('STORAGE_DISABLED_FREE_TIER: File uploads are disabled on the zero-spend Starter Tier.');
  }

  public readFile(_safeStorageName: string): Buffer {
    throw new Error('STORAGE_DISABLED_FREE_TIER: File delivery is disabled on the zero-spend Starter Tier.');
  }

  public deleteFile(_safeStorageName: string): void {
    throw new Error('STORAGE_DISABLED_FREE_TIER: File deletion is disabled on the zero-spend Starter Tier.');
  }

  public exists(_safeStorageName: string): boolean {
    return false;
  }
}

