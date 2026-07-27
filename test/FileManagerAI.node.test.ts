import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { FileManagerAi } from "../nodes/FileManagerAI/FileManagerAi.node";
import type { INodeExecutionData } from 'n8n-workflow';

/** 模擬執行輔助函式 */
async function runNode(paramsArray: any[], items: INodeExecutionData[] = [{ json: {} }]) {
  const node = new FileManagerAi();
  const context = {
    getInputData() { return items; },
    getNodeParameter(name: string, index: number) { return paramsArray[index][name]; },
    continueOnFail() { return false; },
    getNode() { return { name: 'fileManagerAI' }; },
  };
  return await node.execute.call(context as any);
}

/** continueOnFail 版本 */
async function runNodeContinue(paramsArray: any[], items: INodeExecutionData[] = [{ json: {} }]) {
  const node = new FileManagerAi();
  const context = {
    getInputData() { return items; },
    getNodeParameter(name: string, index: number) { return paramsArray[index][name]; },
    continueOnFail() { return true; },
    getNode() { return { name: 'fileManagerAI' }; },
  };
  return await node.execute.call(context as any);
}

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'n8n-fm-ai-test-'));
}

// ════════════════════════════════════════════════════════════════════════
// LIST
// ════════════════════════════════════════════════════════════════════════

test('LIST: Table mode - each file becomes a separate item', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'file1.txt'), 'content1');
  fs.writeFileSync(path.join(dir, 'file2.txt'), 'content2');

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*', listType: 'files', recursive: false, outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 2);
  assert.ok(results[0].json.name === 'file1.txt' || results[0].json.name === 'file2.txt');
  assert.strictEqual(results[0].json.operation, 'list');
  assert.strictEqual(results[0].json.success, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Array mode - single item containing list array', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'a.txt'), '');
  fs.writeFileSync(path.join(dir, 'b.txt'), '');

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*', listType: 'files', recursive: false, outputMode: 'array',
  }]);

  assert.strictEqual(results.length, 1);
  assert.strictEqual((results[0].json.list as any[]).length, 2);
  assert.strictEqual(results[0].json.count, 2);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Wildcard filter *.xlsx only returns matching files', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'report.xlsx'), 'data');
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'text');
  fs.mkdirSync(path.join(dir, 'subfolder'));

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*.xlsx', listType: 'all', recursive: false, outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].json.name, 'report.xlsx');
  assert.strictEqual(results[0].json.extension, '.xlsx');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Single-char wildcard ? matches exactly one character', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'rep_A.pdf'), '');
  fs.writeFileSync(path.join(dir, 'rep_AB.pdf'), '');  // should NOT match rep_?.pdf

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: 'rep_?.pdf', listType: 'files', recursive: false, outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].json.name, 'rep_A.pdf');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: listType=folders returns only directories', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'file.txt'), '');
  fs.mkdirSync(path.join(dir, 'folderA'));
  fs.mkdirSync(path.join(dir, 'folderB'));

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*', listType: 'folders', recursive: false, outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 2);
  assert.ok((results as any[]).every((r: any) => r.json.isDirectory === true));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Recursive traversal enters sub-folders regardless of filter', async () => {
  const dir = tmpDir();
  // 子資料夾名稱不符 *.xlsx，但遞迴應仍進入該資料夾
  const sub = path.join(dir, 'my.docs');
  fs.mkdirSync(sub);
  fs.writeFileSync(path.join(sub, 'data.xlsx'), '');

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*.xlsx', listType: 'files', recursive: true, outputMode: 'table',
  }]);

  // 如果 recursive 被 filter 中斷，結果會是 0
  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].json.name, 'data.xlsx');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Metadata fields are correctly populated', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'test.txt'), 'hello world');

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*', listType: 'files', recursive: false, outputMode: 'table',
  }]);

  const item = results[0].json;
  assert.strictEqual(item.name, 'test.txt');
  assert.ok(typeof item.fullPath === 'string' && (item.fullPath as string).length > 0);
  assert.strictEqual(item.size, 11);   // 'hello world' = 11 bytes
  assert.strictEqual(item.extension, '.txt');
  assert.strictEqual(item.isFile, true);
  assert.strictEqual(item.isDirectory, false);
  assert.ok(typeof item.lastWriteTime === 'string');
  assert.ok(typeof item.lastWriteTimeLocal === 'string');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Multi-pattern filter *.pdf,*.docx returns both file types', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'report.pdf'), '');
  fs.writeFileSync(path.join(dir, 'summary.docx'), '');
  fs.writeFileSync(path.join(dir, 'notes.txt'), '');
  fs.writeFileSync(path.join(dir, 'data.xlsx'), '');

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*.pdf,*.docx', listType: 'files', recursive: false, outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 2);
  const names = results.map((r: any) => r.json.name).sort();
  assert.deepStrictEqual(names, ['report.pdf', 'summary.docx']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Multi-pattern filter with spaces around comma (*.pdf, *.docx) works correctly', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'a.pdf'), '');
  fs.writeFileSync(path.join(dir, 'b.docx'), '');
  fs.writeFileSync(path.join(dir, 'c.txt'), '');

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*.pdf, *.docx', listType: 'files', recursive: false, outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 2);
  const names = results.map((r: any) => r.json.name).sort();
  assert.deepStrictEqual(names, ['a.pdf', 'b.docx']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Multi-pattern filter with 3 patterns (*.pdf,*.docx,*.xlsx)', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'file.pdf'), '');
  fs.writeFileSync(path.join(dir, 'file.docx'), '');
  fs.writeFileSync(path.join(dir, 'file.xlsx'), '');
  fs.writeFileSync(path.join(dir, 'file.txt'), '');

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*.pdf,*.docx,*.xlsx', listType: 'files', recursive: false, outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 3);
  const names = results.map((r: any) => r.json.name).sort();
  assert.deepStrictEqual(names, ['file.docx', 'file.pdf', 'file.xlsx']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Multi-pattern filter returns 0 when no files match any pattern', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'file.txt'), '');
  fs.writeFileSync(path.join(dir, 'file.csv'), '');

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*.pdf,*.docx', listType: 'files', recursive: false, outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Multi-pattern filter works recursively across sub-folders', async () => {
  const dir = tmpDir();
  const sub = path.join(dir, 'sub');
  fs.mkdirSync(sub);
  fs.writeFileSync(path.join(dir, 'root.pdf'), '');
  fs.writeFileSync(path.join(sub, 'nested.docx'), '');
  fs.writeFileSync(path.join(sub, 'ignore.txt'), '');

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*.pdf,*.docx', listType: 'files', recursive: true, outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 2);
  const names = results.map((r: any) => r.json.name).sort();
  assert.deepStrictEqual(names, ['nested.docx', 'root.pdf']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Single pattern without comma still works (backward compatible)', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'file.pdf'), '');
  fs.writeFileSync(path.join(dir, 'file.txt'), '');

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*.pdf', listType: 'files', recursive: false, outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].json.name, 'file.pdf');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('LIST: Directory entries have null size and empty extension', async () => {
  const dir = tmpDir();
  fs.mkdirSync(path.join(dir, 'myFolder'));

  const [results] = await runNode([{
    operation: 'list', directoryPath: dir,
    filterPattern: '*', listType: 'folders', recursive: false, outputMode: 'table',
  }]);

  assert.strictEqual(results[0].json.size, null);
  assert.strictEqual(results[0].json.extension, '');
  assert.strictEqual(results[0].json.isDirectory, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ════════════════════════════════════════════════════════════════════════
// MOVE
// ════════════════════════════════════════════════════════════════════════

test('MOVE: File moves successfully and source is gone', async () => {
  const dir = tmpDir();
  const src = path.join(dir, 'src.txt');
  const dest = path.join(dir, 'dest_folder', 'moved.txt');
  fs.writeFileSync(src, 'cross-drive-test');

  await runNode([{ operation: 'move', sourcePath: src, destinationPath: dest, autoCreateDestDir: true }]);

  assert.ok(fs.existsSync(dest));
  assert.ok(!fs.existsSync(src));
  assert.strictEqual(fs.readFileSync(dest, 'utf8'), 'cross-drive-test');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('MOVE: Auto create destination folder when enabled', async () => {
  const dir = tmpDir();
  const src = path.join(dir, 'file.txt');
  const dest = path.join(dir, 'new/deep/folder/file.txt');
  fs.writeFileSync(src, 'data');

  await runNode([{ operation: 'move', sourcePath: src, destinationPath: dest, autoCreateDestDir: true }]);

  assert.ok(fs.existsSync(dest));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('MOVE: Fails when autoCreateDestDir=false and folder missing', async () => {
  const dir = tmpDir();
  const src = path.join(dir, 'file.txt');
  const dest = path.join(dir, 'nonexistent/file.txt');
  fs.writeFileSync(src, 'data');

  // 節點將原始 ENOENT 包裝成 NodeOperationError，需改用 message 判斷
  await assert.rejects(
    () => runNode([{ operation: 'move', sourcePath: src, destinationPath: dest, autoCreateDestDir: false }]),
    (err: any) => {
      assert.ok(
        err.message?.includes('does not exist') || err.message?.includes('ENOENT'),
        `Expected ENOENT-related message, got: ${err.message}`
      );
      return true;
    }
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

// ════════════════════════════════════════════════════════════════════════
// COPY
// ════════════════════════════════════════════════════════════════════════

test('COPY: Single file copy leaves source intact', async () => {
  const dir = tmpDir();
  const src = path.join(dir, 'orig.txt');
  const dest = path.join(dir, 'copy.txt');
  fs.writeFileSync(src, 'original');

  await runNode([{ operation: 'copy', sourcePath: src, destinationPath: dest, autoCreateDestDir: false }]);

  assert.ok(fs.existsSync(src));   // source still exists
  assert.ok(fs.existsSync(dest));
  assert.strictEqual(fs.readFileSync(dest, 'utf8'), 'original');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('COPY: Directory copy recursively copies all contents', async () => {
  const dir = tmpDir();
  const srcDir = path.join(dir, 'srcDir');
  const subDir = path.join(srcDir, 'sub');
  fs.mkdirSync(subDir, { recursive: true });
  fs.writeFileSync(path.join(srcDir, 'root.txt'), 'root');
  fs.writeFileSync(path.join(subDir, 'nested.txt'), 'nested');

  const destDir = path.join(dir, 'destDir');
  await runNode([{ operation: 'copy', sourcePath: srcDir, destinationPath: destDir, autoCreateDestDir: true }]);

  assert.ok(fs.existsSync(path.join(destDir, 'root.txt')));
  assert.ok(fs.existsSync(path.join(destDir, 'sub', 'nested.txt')));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('COPY: Auto create destination folder when enabled', async () => {
  const dir = tmpDir();
  const src = path.join(dir, 'file.txt');
  const dest = path.join(dir, 'new/folder/file.txt');
  fs.writeFileSync(src, 'data');

  await runNode([{ operation: 'copy', sourcePath: src, destinationPath: dest, autoCreateDestDir: true }]);

  assert.ok(fs.existsSync(dest));
  assert.ok(fs.existsSync(src));  // source intact
  fs.rmSync(dir, { recursive: true, force: true });
});

// ════════════════════════════════════════════════════════════════════════
// CREATE
// ════════════════════════════════════════════════════════════════════════

test('CREATE: Auto detect - path with extension creates file', async () => {
  const dir = tmpDir();
  const filePath = path.join(dir, 'my.report.txt');

  const [[result]] = await runNode([{ operation: 'create', sourcePath: filePath, createType: 'auto' }]);

  assert.ok(fs.statSync(filePath).isFile());
  assert.strictEqual(result.json.created, 'file');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('CREATE: Auto detect - path without extension creates folder', async () => {
  const dir = tmpDir();
  const folderPath = path.join(dir, 'newFolder');

  const [[result]] = await runNode([{ operation: 'create', sourcePath: folderPath, createType: 'auto' }]);

  assert.ok(fs.statSync(folderPath).isDirectory());
  assert.strictEqual(result.json.created, 'folder');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('CREATE: Explicit folder type - dotted name creates folder not file', async () => {
  const dir = tmpDir();
  const folderWithDot = path.join(dir, 'project.docs');

  const [[result]] = await runNode([{ operation: 'create', sourcePath: folderWithDot, createType: 'folder' }]);

  assert.ok(fs.statSync(folderWithDot).isDirectory());
  assert.strictEqual(result.json.created, 'folder');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('CREATE: Explicit file type - name without extension creates file', async () => {
  const dir = tmpDir();
  const filePath = path.join(dir, 'Makefile');

  const [[result]] = await runNode([{ operation: 'create', sourcePath: filePath, createType: 'file' }]);

  assert.ok(fs.statSync(filePath).isFile());
  assert.strictEqual(result.json.created, 'file');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('CREATE: File auto-creates missing parent directories', async () => {
  const dir = tmpDir();
  const deepFile = path.join(dir, 'a/b/c/newfile.txt');

  await runNode([{ operation: 'create', sourcePath: deepFile, createType: 'file' }]);

  assert.ok(fs.statSync(deepFile).isFile());
  fs.rmSync(dir, { recursive: true, force: true });
});

// ════════════════════════════════════════════════════════════════════════
// REMOVE
// ════════════════════════════════════════════════════════════════════════

test('REMOVE: Delete a single file', async () => {
  const dir = tmpDir();
  const filePath = path.join(dir, 'to_delete.txt');
  fs.writeFileSync(filePath, 'bye');

  await runNode([{ operation: 'remove', sourcePath: filePath, recursive: false }]);

  assert.ok(!fs.existsSync(filePath));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('REMOVE: Recursive delete removes folder and all contents', async () => {
  const dir = tmpDir();
  const folder = path.join(dir, 'folder');
  fs.mkdirSync(path.join(folder, 'sub'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'file.txt'), '');

  await runNode([{ operation: 'remove', sourcePath: folder, recursive: true }]);

  assert.ok(!fs.existsSync(folder));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('REMOVE: Non-recursive on empty folder succeeds', async () => {
  const dir = tmpDir();
  const emptyFolder = path.join(dir, 'empty');
  fs.mkdirSync(emptyFolder);

  await runNode([{ operation: 'remove', sourcePath: emptyFolder, recursive: false }]);

  assert.ok(!fs.existsSync(emptyFolder));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('REMOVE: Non-recursive on non-empty folder throws error', async () => {
  const dir = tmpDir();
  const folder = path.join(dir, 'hasFiles');
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder, 'file.txt'), '');

  await assert.rejects(
    () => runNode([{ operation: 'remove', sourcePath: folder, recursive: false }])
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

// ════════════════════════════════════════════════════════════════════════
// READ / WRITE / APPEND
// ════════════════════════════════════════════════════════════════════════

test('WRITE: Writes content and auto-creates deep parent directory', async () => {
  const dir = tmpDir();
  const target = path.join(dir, 'a/b/c/file.txt');

  await runNode([{ operation: 'write', targetPath: target, data: 'hello', encoding: 'utf8', autoCreateParentDir: true }]);

  assert.ok(fs.existsSync(target));
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'hello');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('WRITE: Overwrites existing content', async () => {
  const dir = tmpDir();
  const target = path.join(dir, 'file.txt');
  fs.writeFileSync(target, 'old content');

  await runNode([{ operation: 'write', targetPath: target, data: 'new content', encoding: 'utf8', autoCreateParentDir: false }]);

  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'new content');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('WRITE: Fails when autoCreateParentDir=false and parent missing', async () => {
  const dir = tmpDir();
  const target = path.join(dir, 'missing/file.txt');

  // 節點將原始 ENOENT 包裝成 NodeOperationError，需改用 message 判斷
  await assert.rejects(
    () => runNode([{ operation: 'write', targetPath: target, data: 'x', encoding: 'utf8', autoCreateParentDir: false }]),
    (err: any) => {
      assert.ok(
        err.message?.includes('does not exist') || err.message?.includes('ENOENT'),
        `Expected ENOENT-related message, got: ${err.message}`
      );
      return true;
    }
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

test('READ: Returns file content in json.data', async () => {
  const dir = tmpDir();
  const target = path.join(dir, 'read_me.txt');
  fs.writeFileSync(target, 'read this content', 'utf8');

  const [[result]] = await runNode([{ operation: 'read', targetPath: target, encoding: 'utf8' }]);

  assert.strictEqual(result.json.data, 'read this content');
  assert.strictEqual(result.json.targetPath, target);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('READ: Fails on non-existent file', async () => {
  const dir = tmpDir();
  const target = path.join(dir, 'ghost.txt');

  // 節點將原始 ENOENT 包裝成 NodeOperationError，需改用 message 判斷
  await assert.rejects(
    () => runNode([{ operation: 'read', targetPath: target, encoding: 'utf8' }]),
    (err: any) => {
      assert.ok(
        err.message?.includes('does not exist') || err.message?.includes('ENOENT'),
        `Expected ENOENT-related message, got: ${err.message}`
      );
      return true;
    }
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

test('APPEND: Appends content without overwriting', async () => {
  const dir = tmpDir();
  const target = path.join(dir, 'log.txt');
  fs.writeFileSync(target, 'line1\n', 'utf8');

  await runNode([{ operation: 'append', targetPath: target, data: 'line2\n', encoding: 'utf8' }]);

  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'line1\nline2\n');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('APPEND: Creates file if it does not exist', async () => {
  const dir = tmpDir();
  const target = path.join(dir, 'new_log.txt');

  await runNode([{ operation: 'append', targetPath: target, data: 'first line', encoding: 'utf8' }]);

  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'first line');
  fs.rmSync(dir, { recursive: true, force: true });
});

// ════════════════════════════════════════════════════════════════════════
// EXISTS
// ════════════════════════════════════════════════════════════════════════

test('EXISTS: Returns true + isFile=true for existing file', async () => {
  const dir = tmpDir();
  const filePath = path.join(dir, 'exists.txt');
  fs.writeFileSync(filePath, '');

  const [[result]] = await runNode([{ operation: 'exists', targetPath: filePath }]);

  assert.strictEqual(result.json.exists, true);
  assert.strictEqual(result.json.isFile, true);
  assert.strictEqual(result.json.isDirectory, false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('EXISTS: Returns true + isDirectory=true for existing folder', async () => {
  const dir = tmpDir();
  const folderPath = path.join(dir, 'test_dir');
  fs.mkdirSync(folderPath);

  const [[result]] = await runNode([{ operation: 'exists', targetPath: folderPath }]);

  assert.strictEqual(result.json.exists, true);
  assert.strictEqual(result.json.isDirectory, true);
  assert.strictEqual(result.json.isFile, false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('EXISTS: Returns false for non-existent path', async () => {
  const dir = tmpDir();
  const ghost = path.join(dir, 'ghost.txt');

  const [[result]] = await runNode([{ operation: 'exists', targetPath: ghost }]);

  assert.strictEqual(result.json.exists, false);
  assert.strictEqual(result.json.isFile, false);
  assert.strictEqual(result.json.isDirectory, false);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ════════════════════════════════════════════════════════════════════════
// SEARCH
// ════════════════════════════════════════════════════════════════════════

test('SEARCH: Table mode - each match is a separate item', async () => {
  const dir = tmpDir();
  const sub = path.join(dir, 'sub');
  fs.mkdirSync(sub);
  fs.writeFileSync(path.join(dir, 'report_jan.pdf'), '');
  fs.writeFileSync(path.join(sub, 'report_feb.pdf'), '');

  const [results] = await runNode([{
    operation: 'search', basePath: dir,
    pattern: 'report_.*\\.pdf$', searchType: 'files', outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 2);
  assert.ok((results as any[]).every((r: any) => r.json.extension === '.pdf'));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('SEARCH: Array mode - single item with paths array', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'data.xlsx'), '');
  fs.writeFileSync(path.join(dir, 'note.txt'), '');

  const [results] = await runNode([{
    operation: 'search', basePath: dir,
    pattern: '\\.xlsx$', searchType: 'files', outputMode: 'array',
  }]);

  assert.strictEqual(results.length, 1);
  assert.strictEqual((results[0].json.paths as any[]).length, 1);
  assert.strictEqual(results[0].json.count, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('SEARCH: searchType=folders returns only directories', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'file.txt'), '');
  fs.mkdirSync(path.join(dir, 'targetFolder'));

  const [results] = await runNode([{
    operation: 'search', basePath: dir,
    pattern: 'targetFolder', searchType: 'folders', outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].json.isDirectory, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('SEARCH: Case-insensitive regex matching', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'Report.XLSX'), '');
  fs.writeFileSync(path.join(dir, 'data.xlsx'), '');

  const [results] = await runNode([{
    operation: 'search', basePath: dir,
    pattern: '\\.xlsx$', searchType: 'files', outputMode: 'table',
  }]);

  // Both should match (case-insensitive)
  assert.strictEqual(results.length, 2);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('SEARCH: Returns 0 results when no match', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'file.txt'), '');

  const [results] = await runNode([{
    operation: 'search', basePath: dir,
    pattern: '\\.xlsx$', searchType: 'files', outputMode: 'table',
  }]);

  assert.strictEqual(results.length, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ════════════════════════════════════════════════════════════════════════
// ERROR HANDLING
// ════════════════════════════════════════════════════════════════════════

test('ERROR: continueOnFail - returns error item instead of throwing', async () => {
  const dir = tmpDir();
  const ghost = path.join(dir, 'ghost.txt');

  const [results] = await runNodeContinue([{
    operation: 'read', targetPath: ghost, encoding: 'utf8',
  }]);

  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].json.success, false);
  assert.ok(typeof results[0].json.error === 'string');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('ERROR: Unknown operation throws NodeOperationError', async () => {
  await assert.rejects(
    () => runNode([{ operation: 'invalidOperation' }]),
    /Unknown operation/
  );
});

test('ERROR: success=true is present on all successful operations', async () => {
  const dir = tmpDir();
  const filePath = path.join(dir, 'check.txt');
  fs.writeFileSync(filePath, 'test');

  const [[result]] = await runNode([{ operation: 'exists', targetPath: filePath }]);
  assert.strictEqual(result.json.success, true);
  assert.strictEqual(result.json.operation, 'exists');
  fs.rmSync(dir, { recursive: true, force: true });
});
