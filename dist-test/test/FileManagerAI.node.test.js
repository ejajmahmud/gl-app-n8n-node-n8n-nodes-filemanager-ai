"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const node_assert_1 = __importDefault(require("node:assert"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_os_1 = __importDefault(require("node:os"));
const FileManagerAi_node_1 = require("../nodes/FileManagerAI/FileManagerAi.node");
/** 模擬執行輔助函式 */
async function runNode(paramsArray, items = [{ json: {} }]) {
    const node = new FileManagerAi_node_1.FileManagerAi();
    const context = {
        getInputData() { return items; },
        getNodeParameter(name, index) { return paramsArray[index][name]; },
        continueOnFail() { return false; },
        getNode() { return { name: 'fileManagerAI' }; },
    };
    return await node.execute.call(context);
}
/** continueOnFail 版本 */
async function runNodeContinue(paramsArray, items = [{ json: {} }]) {
    const node = new FileManagerAi_node_1.FileManagerAi();
    const context = {
        getInputData() { return items; },
        getNodeParameter(name, index) { return paramsArray[index][name]; },
        continueOnFail() { return true; },
        getNode() { return { name: 'fileManagerAI' }; },
    };
    return await node.execute.call(context);
}
function tmpDir() {
    return node_fs_1.default.mkdtempSync(node_path_1.default.join(node_os_1.default.tmpdir(), 'n8n-fm-ai-test-'));
}
// ════════════════════════════════════════════════════════════════════════
// LIST
// ════════════════════════════════════════════════════════════════════════
(0, node_test_1.default)('LIST: Table mode - each file becomes a separate item', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file1.txt'), 'content1');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file2.txt'), 'content2');
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*', listType: 'files', recursive: false, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 2);
    node_assert_1.default.ok(results[0].json.name === 'file1.txt' || results[0].json.name === 'file2.txt');
    node_assert_1.default.strictEqual(results[0].json.operation, 'list');
    node_assert_1.default.strictEqual(results[0].json.success, true);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Array mode - single item containing list array', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'a.txt'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'b.txt'), '');
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*', listType: 'files', recursive: false, outputMode: 'array',
        }]);
    node_assert_1.default.strictEqual(results.length, 1);
    node_assert_1.default.strictEqual(results[0].json.list.length, 2);
    node_assert_1.default.strictEqual(results[0].json.count, 2);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Wildcard filter *.xlsx only returns matching files', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'report.xlsx'), 'data');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'notes.txt'), 'text');
    node_fs_1.default.mkdirSync(node_path_1.default.join(dir, 'subfolder'));
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*.xlsx', listType: 'all', recursive: false, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 1);
    node_assert_1.default.strictEqual(results[0].json.name, 'report.xlsx');
    node_assert_1.default.strictEqual(results[0].json.extension, '.xlsx');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Single-char wildcard ? matches exactly one character', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'rep_A.pdf'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'rep_AB.pdf'), ''); // should NOT match rep_?.pdf
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: 'rep_?.pdf', listType: 'files', recursive: false, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 1);
    node_assert_1.default.strictEqual(results[0].json.name, 'rep_A.pdf');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: listType=folders returns only directories', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.txt'), '');
    node_fs_1.default.mkdirSync(node_path_1.default.join(dir, 'folderA'));
    node_fs_1.default.mkdirSync(node_path_1.default.join(dir, 'folderB'));
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*', listType: 'folders', recursive: false, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 2);
    node_assert_1.default.ok(results.every((r) => r.json.isDirectory === true));
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Recursive traversal enters sub-folders regardless of filter', async () => {
    const dir = tmpDir();
    // 子資料夾名稱不符 *.xlsx，但遞迴應仍進入該資料夾
    const sub = node_path_1.default.join(dir, 'my.docs');
    node_fs_1.default.mkdirSync(sub);
    node_fs_1.default.writeFileSync(node_path_1.default.join(sub, 'data.xlsx'), '');
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*.xlsx', listType: 'files', recursive: true, outputMode: 'table',
        }]);
    // 如果 recursive 被 filter 中斷，結果會是 0
    node_assert_1.default.strictEqual(results.length, 1);
    node_assert_1.default.strictEqual(results[0].json.name, 'data.xlsx');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Metadata fields are correctly populated', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'test.txt'), 'hello world');
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*', listType: 'files', recursive: false, outputMode: 'table',
        }]);
    const item = results[0].json;
    node_assert_1.default.strictEqual(item.name, 'test.txt');
    node_assert_1.default.ok(typeof item.fullPath === 'string' && item.fullPath.length > 0);
    node_assert_1.default.strictEqual(item.size, 11); // 'hello world' = 11 bytes
    node_assert_1.default.strictEqual(item.extension, '.txt');
    node_assert_1.default.strictEqual(item.isFile, true);
    node_assert_1.default.strictEqual(item.isDirectory, false);
    node_assert_1.default.ok(typeof item.lastWriteTime === 'string');
    node_assert_1.default.ok(typeof item.lastWriteTimeLocal === 'string');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Multi-pattern filter *.pdf,*.docx returns both file types', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'report.pdf'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'summary.docx'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'notes.txt'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'data.xlsx'), '');
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*.pdf,*.docx', listType: 'files', recursive: false, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 2);
    const names = results.map((r) => r.json.name).sort();
    node_assert_1.default.deepStrictEqual(names, ['report.pdf', 'summary.docx']);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Multi-pattern filter with spaces around comma (*.pdf, *.docx) works correctly', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'a.pdf'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'b.docx'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'c.txt'), '');
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*.pdf, *.docx', listType: 'files', recursive: false, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 2);
    const names = results.map((r) => r.json.name).sort();
    node_assert_1.default.deepStrictEqual(names, ['a.pdf', 'b.docx']);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Multi-pattern filter with 3 patterns (*.pdf,*.docx,*.xlsx)', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.pdf'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.docx'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.xlsx'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.txt'), '');
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*.pdf,*.docx,*.xlsx', listType: 'files', recursive: false, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 3);
    const names = results.map((r) => r.json.name).sort();
    node_assert_1.default.deepStrictEqual(names, ['file.docx', 'file.pdf', 'file.xlsx']);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Multi-pattern filter returns 0 when no files match any pattern', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.txt'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.csv'), '');
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*.pdf,*.docx', listType: 'files', recursive: false, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 0);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Multi-pattern filter works recursively across sub-folders', async () => {
    const dir = tmpDir();
    const sub = node_path_1.default.join(dir, 'sub');
    node_fs_1.default.mkdirSync(sub);
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'root.pdf'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(sub, 'nested.docx'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(sub, 'ignore.txt'), '');
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*.pdf,*.docx', listType: 'files', recursive: true, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 2);
    const names = results.map((r) => r.json.name).sort();
    node_assert_1.default.deepStrictEqual(names, ['nested.docx', 'root.pdf']);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Single pattern without comma still works (backward compatible)', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.pdf'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.txt'), '');
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*.pdf', listType: 'files', recursive: false, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 1);
    node_assert_1.default.strictEqual(results[0].json.name, 'file.pdf');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('LIST: Directory entries have null size and empty extension', async () => {
    const dir = tmpDir();
    node_fs_1.default.mkdirSync(node_path_1.default.join(dir, 'myFolder'));
    const [results] = await runNode([{
            operation: 'list', directoryPath: dir,
            filterPattern: '*', listType: 'folders', recursive: false, outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results[0].json.size, null);
    node_assert_1.default.strictEqual(results[0].json.extension, '');
    node_assert_1.default.strictEqual(results[0].json.isDirectory, true);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
// ════════════════════════════════════════════════════════════════════════
// MOVE
// ════════════════════════════════════════════════════════════════════════
(0, node_test_1.default)('MOVE: File moves successfully and source is gone', async () => {
    const dir = tmpDir();
    const src = node_path_1.default.join(dir, 'src.txt');
    const dest = node_path_1.default.join(dir, 'dest_folder', 'moved.txt');
    node_fs_1.default.writeFileSync(src, 'cross-drive-test');
    await runNode([{ operation: 'move', sourcePath: src, destinationPath: dest, autoCreateDestDir: true }]);
    node_assert_1.default.ok(node_fs_1.default.existsSync(dest));
    node_assert_1.default.ok(!node_fs_1.default.existsSync(src));
    node_assert_1.default.strictEqual(node_fs_1.default.readFileSync(dest, 'utf8'), 'cross-drive-test');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('MOVE: Auto create destination folder when enabled', async () => {
    const dir = tmpDir();
    const src = node_path_1.default.join(dir, 'file.txt');
    const dest = node_path_1.default.join(dir, 'new/deep/folder/file.txt');
    node_fs_1.default.writeFileSync(src, 'data');
    await runNode([{ operation: 'move', sourcePath: src, destinationPath: dest, autoCreateDestDir: true }]);
    node_assert_1.default.ok(node_fs_1.default.existsSync(dest));
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('MOVE: Fails when autoCreateDestDir=false and folder missing', async () => {
    const dir = tmpDir();
    const src = node_path_1.default.join(dir, 'file.txt');
    const dest = node_path_1.default.join(dir, 'nonexistent/file.txt');
    node_fs_1.default.writeFileSync(src, 'data');
    // 節點將原始 ENOENT 包裝成 NodeOperationError，需改用 message 判斷
    await node_assert_1.default.rejects(() => runNode([{ operation: 'move', sourcePath: src, destinationPath: dest, autoCreateDestDir: false }]), (err) => {
        node_assert_1.default.ok(err.message?.includes('does not exist') || err.message?.includes('ENOENT'), `Expected ENOENT-related message, got: ${err.message}`);
        return true;
    });
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
// ════════════════════════════════════════════════════════════════════════
// COPY
// ════════════════════════════════════════════════════════════════════════
(0, node_test_1.default)('COPY: Single file copy leaves source intact', async () => {
    const dir = tmpDir();
    const src = node_path_1.default.join(dir, 'orig.txt');
    const dest = node_path_1.default.join(dir, 'copy.txt');
    node_fs_1.default.writeFileSync(src, 'original');
    await runNode([{ operation: 'copy', sourcePath: src, destinationPath: dest, autoCreateDestDir: false }]);
    node_assert_1.default.ok(node_fs_1.default.existsSync(src)); // source still exists
    node_assert_1.default.ok(node_fs_1.default.existsSync(dest));
    node_assert_1.default.strictEqual(node_fs_1.default.readFileSync(dest, 'utf8'), 'original');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('COPY: Directory copy recursively copies all contents', async () => {
    const dir = tmpDir();
    const srcDir = node_path_1.default.join(dir, 'srcDir');
    const subDir = node_path_1.default.join(srcDir, 'sub');
    node_fs_1.default.mkdirSync(subDir, { recursive: true });
    node_fs_1.default.writeFileSync(node_path_1.default.join(srcDir, 'root.txt'), 'root');
    node_fs_1.default.writeFileSync(node_path_1.default.join(subDir, 'nested.txt'), 'nested');
    const destDir = node_path_1.default.join(dir, 'destDir');
    await runNode([{ operation: 'copy', sourcePath: srcDir, destinationPath: destDir, autoCreateDestDir: true }]);
    node_assert_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(destDir, 'root.txt')));
    node_assert_1.default.ok(node_fs_1.default.existsSync(node_path_1.default.join(destDir, 'sub', 'nested.txt')));
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('COPY: Auto create destination folder when enabled', async () => {
    const dir = tmpDir();
    const src = node_path_1.default.join(dir, 'file.txt');
    const dest = node_path_1.default.join(dir, 'new/folder/file.txt');
    node_fs_1.default.writeFileSync(src, 'data');
    await runNode([{ operation: 'copy', sourcePath: src, destinationPath: dest, autoCreateDestDir: true }]);
    node_assert_1.default.ok(node_fs_1.default.existsSync(dest));
    node_assert_1.default.ok(node_fs_1.default.existsSync(src)); // source intact
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
// ════════════════════════════════════════════════════════════════════════
// CREATE
// ════════════════════════════════════════════════════════════════════════
(0, node_test_1.default)('CREATE: Auto detect - path with extension creates file', async () => {
    const dir = tmpDir();
    const filePath = node_path_1.default.join(dir, 'my.report.txt');
    const [[result]] = await runNode([{ operation: 'create', sourcePath: filePath, createType: 'auto' }]);
    node_assert_1.default.ok(node_fs_1.default.statSync(filePath).isFile());
    node_assert_1.default.strictEqual(result.json.created, 'file');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('CREATE: Auto detect - path without extension creates folder', async () => {
    const dir = tmpDir();
    const folderPath = node_path_1.default.join(dir, 'newFolder');
    const [[result]] = await runNode([{ operation: 'create', sourcePath: folderPath, createType: 'auto' }]);
    node_assert_1.default.ok(node_fs_1.default.statSync(folderPath).isDirectory());
    node_assert_1.default.strictEqual(result.json.created, 'folder');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('CREATE: Explicit folder type - dotted name creates folder not file', async () => {
    const dir = tmpDir();
    const folderWithDot = node_path_1.default.join(dir, 'project.docs');
    const [[result]] = await runNode([{ operation: 'create', sourcePath: folderWithDot, createType: 'folder' }]);
    node_assert_1.default.ok(node_fs_1.default.statSync(folderWithDot).isDirectory());
    node_assert_1.default.strictEqual(result.json.created, 'folder');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('CREATE: Explicit file type - name without extension creates file', async () => {
    const dir = tmpDir();
    const filePath = node_path_1.default.join(dir, 'Makefile');
    const [[result]] = await runNode([{ operation: 'create', sourcePath: filePath, createType: 'file' }]);
    node_assert_1.default.ok(node_fs_1.default.statSync(filePath).isFile());
    node_assert_1.default.strictEqual(result.json.created, 'file');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('CREATE: File auto-creates missing parent directories', async () => {
    const dir = tmpDir();
    const deepFile = node_path_1.default.join(dir, 'a/b/c/newfile.txt');
    await runNode([{ operation: 'create', sourcePath: deepFile, createType: 'file' }]);
    node_assert_1.default.ok(node_fs_1.default.statSync(deepFile).isFile());
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
// ════════════════════════════════════════════════════════════════════════
// REMOVE
// ════════════════════════════════════════════════════════════════════════
(0, node_test_1.default)('REMOVE: Delete a single file', async () => {
    const dir = tmpDir();
    const filePath = node_path_1.default.join(dir, 'to_delete.txt');
    node_fs_1.default.writeFileSync(filePath, 'bye');
    await runNode([{ operation: 'remove', sourcePath: filePath, recursive: false }]);
    node_assert_1.default.ok(!node_fs_1.default.existsSync(filePath));
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('REMOVE: Recursive delete removes folder and all contents', async () => {
    const dir = tmpDir();
    const folder = node_path_1.default.join(dir, 'folder');
    node_fs_1.default.mkdirSync(node_path_1.default.join(folder, 'sub'), { recursive: true });
    node_fs_1.default.writeFileSync(node_path_1.default.join(folder, 'file.txt'), '');
    await runNode([{ operation: 'remove', sourcePath: folder, recursive: true }]);
    node_assert_1.default.ok(!node_fs_1.default.existsSync(folder));
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('REMOVE: Non-recursive on empty folder succeeds', async () => {
    const dir = tmpDir();
    const emptyFolder = node_path_1.default.join(dir, 'empty');
    node_fs_1.default.mkdirSync(emptyFolder);
    await runNode([{ operation: 'remove', sourcePath: emptyFolder, recursive: false }]);
    node_assert_1.default.ok(!node_fs_1.default.existsSync(emptyFolder));
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('REMOVE: Non-recursive on non-empty folder throws error', async () => {
    const dir = tmpDir();
    const folder = node_path_1.default.join(dir, 'hasFiles');
    node_fs_1.default.mkdirSync(folder);
    node_fs_1.default.writeFileSync(node_path_1.default.join(folder, 'file.txt'), '');
    await node_assert_1.default.rejects(() => runNode([{ operation: 'remove', sourcePath: folder, recursive: false }]));
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
// ════════════════════════════════════════════════════════════════════════
// READ / WRITE / APPEND
// ════════════════════════════════════════════════════════════════════════
(0, node_test_1.default)('WRITE: Writes content and auto-creates deep parent directory', async () => {
    const dir = tmpDir();
    const target = node_path_1.default.join(dir, 'a/b/c/file.txt');
    await runNode([{ operation: 'write', targetPath: target, data: 'hello', encoding: 'utf8', autoCreateParentDir: true }]);
    node_assert_1.default.ok(node_fs_1.default.existsSync(target));
    node_assert_1.default.strictEqual(node_fs_1.default.readFileSync(target, 'utf8'), 'hello');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('WRITE: Overwrites existing content', async () => {
    const dir = tmpDir();
    const target = node_path_1.default.join(dir, 'file.txt');
    node_fs_1.default.writeFileSync(target, 'old content');
    await runNode([{ operation: 'write', targetPath: target, data: 'new content', encoding: 'utf8', autoCreateParentDir: false }]);
    node_assert_1.default.strictEqual(node_fs_1.default.readFileSync(target, 'utf8'), 'new content');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('WRITE: Fails when autoCreateParentDir=false and parent missing', async () => {
    const dir = tmpDir();
    const target = node_path_1.default.join(dir, 'missing/file.txt');
    // 節點將原始 ENOENT 包裝成 NodeOperationError，需改用 message 判斷
    await node_assert_1.default.rejects(() => runNode([{ operation: 'write', targetPath: target, data: 'x', encoding: 'utf8', autoCreateParentDir: false }]), (err) => {
        node_assert_1.default.ok(err.message?.includes('does not exist') || err.message?.includes('ENOENT'), `Expected ENOENT-related message, got: ${err.message}`);
        return true;
    });
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('READ: Returns file content in json.data', async () => {
    const dir = tmpDir();
    const target = node_path_1.default.join(dir, 'read_me.txt');
    node_fs_1.default.writeFileSync(target, 'read this content', 'utf8');
    const [[result]] = await runNode([{ operation: 'read', targetPath: target, encoding: 'utf8' }]);
    node_assert_1.default.strictEqual(result.json.data, 'read this content');
    node_assert_1.default.strictEqual(result.json.targetPath, target);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('READ: Fails on non-existent file', async () => {
    const dir = tmpDir();
    const target = node_path_1.default.join(dir, 'ghost.txt');
    // 節點將原始 ENOENT 包裝成 NodeOperationError，需改用 message 判斷
    await node_assert_1.default.rejects(() => runNode([{ operation: 'read', targetPath: target, encoding: 'utf8' }]), (err) => {
        node_assert_1.default.ok(err.message?.includes('does not exist') || err.message?.includes('ENOENT'), `Expected ENOENT-related message, got: ${err.message}`);
        return true;
    });
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('APPEND: Appends content without overwriting', async () => {
    const dir = tmpDir();
    const target = node_path_1.default.join(dir, 'log.txt');
    node_fs_1.default.writeFileSync(target, 'line1\n', 'utf8');
    await runNode([{ operation: 'append', targetPath: target, data: 'line2\n', encoding: 'utf8' }]);
    node_assert_1.default.strictEqual(node_fs_1.default.readFileSync(target, 'utf8'), 'line1\nline2\n');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('APPEND: Creates file if it does not exist', async () => {
    const dir = tmpDir();
    const target = node_path_1.default.join(dir, 'new_log.txt');
    await runNode([{ operation: 'append', targetPath: target, data: 'first line', encoding: 'utf8' }]);
    node_assert_1.default.strictEqual(node_fs_1.default.readFileSync(target, 'utf8'), 'first line');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
// ════════════════════════════════════════════════════════════════════════
// EXISTS
// ════════════════════════════════════════════════════════════════════════
(0, node_test_1.default)('EXISTS: Returns true + isFile=true for existing file', async () => {
    const dir = tmpDir();
    const filePath = node_path_1.default.join(dir, 'exists.txt');
    node_fs_1.default.writeFileSync(filePath, '');
    const [[result]] = await runNode([{ operation: 'exists', targetPath: filePath }]);
    node_assert_1.default.strictEqual(result.json.exists, true);
    node_assert_1.default.strictEqual(result.json.isFile, true);
    node_assert_1.default.strictEqual(result.json.isDirectory, false);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('EXISTS: Returns true + isDirectory=true for existing folder', async () => {
    const dir = tmpDir();
    const folderPath = node_path_1.default.join(dir, 'test_dir');
    node_fs_1.default.mkdirSync(folderPath);
    const [[result]] = await runNode([{ operation: 'exists', targetPath: folderPath }]);
    node_assert_1.default.strictEqual(result.json.exists, true);
    node_assert_1.default.strictEqual(result.json.isDirectory, true);
    node_assert_1.default.strictEqual(result.json.isFile, false);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('EXISTS: Returns false for non-existent path', async () => {
    const dir = tmpDir();
    const ghost = node_path_1.default.join(dir, 'ghost.txt');
    const [[result]] = await runNode([{ operation: 'exists', targetPath: ghost }]);
    node_assert_1.default.strictEqual(result.json.exists, false);
    node_assert_1.default.strictEqual(result.json.isFile, false);
    node_assert_1.default.strictEqual(result.json.isDirectory, false);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
// ════════════════════════════════════════════════════════════════════════
// SEARCH
// ════════════════════════════════════════════════════════════════════════
(0, node_test_1.default)('SEARCH: Table mode - each match is a separate item', async () => {
    const dir = tmpDir();
    const sub = node_path_1.default.join(dir, 'sub');
    node_fs_1.default.mkdirSync(sub);
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'report_jan.pdf'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(sub, 'report_feb.pdf'), '');
    const [results] = await runNode([{
            operation: 'search', basePath: dir,
            pattern: 'report_.*\\.pdf$', searchType: 'files', outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 2);
    node_assert_1.default.ok(results.every((r) => r.json.extension === '.pdf'));
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('SEARCH: Array mode - single item with paths array', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'data.xlsx'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'note.txt'), '');
    const [results] = await runNode([{
            operation: 'search', basePath: dir,
            pattern: '\\.xlsx$', searchType: 'files', outputMode: 'array',
        }]);
    node_assert_1.default.strictEqual(results.length, 1);
    node_assert_1.default.strictEqual(results[0].json.paths.length, 1);
    node_assert_1.default.strictEqual(results[0].json.count, 1);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('SEARCH: searchType=folders returns only directories', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.txt'), '');
    node_fs_1.default.mkdirSync(node_path_1.default.join(dir, 'targetFolder'));
    const [results] = await runNode([{
            operation: 'search', basePath: dir,
            pattern: 'targetFolder', searchType: 'folders', outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 1);
    node_assert_1.default.strictEqual(results[0].json.isDirectory, true);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('SEARCH: Case-insensitive regex matching', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'Report.XLSX'), '');
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'data.xlsx'), '');
    const [results] = await runNode([{
            operation: 'search', basePath: dir,
            pattern: '\\.xlsx$', searchType: 'files', outputMode: 'table',
        }]);
    // Both should match (case-insensitive)
    node_assert_1.default.strictEqual(results.length, 2);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('SEARCH: Returns 0 results when no match', async () => {
    const dir = tmpDir();
    node_fs_1.default.writeFileSync(node_path_1.default.join(dir, 'file.txt'), '');
    const [results] = await runNode([{
            operation: 'search', basePath: dir,
            pattern: '\\.xlsx$', searchType: 'files', outputMode: 'table',
        }]);
    node_assert_1.default.strictEqual(results.length, 0);
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
// ════════════════════════════════════════════════════════════════════════
// ERROR HANDLING
// ════════════════════════════════════════════════════════════════════════
(0, node_test_1.default)('ERROR: continueOnFail - returns error item instead of throwing', async () => {
    const dir = tmpDir();
    const ghost = node_path_1.default.join(dir, 'ghost.txt');
    const [results] = await runNodeContinue([{
            operation: 'read', targetPath: ghost, encoding: 'utf8',
        }]);
    node_assert_1.default.strictEqual(results.length, 1);
    node_assert_1.default.strictEqual(results[0].json.success, false);
    node_assert_1.default.ok(typeof results[0].json.error === 'string');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
(0, node_test_1.default)('ERROR: Unknown operation throws NodeOperationError', async () => {
    await node_assert_1.default.rejects(() => runNode([{ operation: 'invalidOperation' }]), /Unknown operation/);
});
(0, node_test_1.default)('ERROR: success=true is present on all successful operations', async () => {
    const dir = tmpDir();
    const filePath = node_path_1.default.join(dir, 'check.txt');
    node_fs_1.default.writeFileSync(filePath, 'test');
    const [[result]] = await runNode([{ operation: 'exists', targetPath: filePath }]);
    node_assert_1.default.strictEqual(result.json.success, true);
    node_assert_1.default.strictEqual(result.json.operation, 'exists');
    node_fs_1.default.rmSync(dir, { recursive: true, force: true });
});
//# sourceMappingURL=FileManagerAi.node.test.js.map