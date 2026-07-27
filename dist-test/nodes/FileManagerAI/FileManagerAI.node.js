"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.FileManagerAi = void 0;
const n8n_workflow_1 = require("n8n-workflow");
const fs_1 = require("fs");
const path = __importStar(require("path"));
// ─── Helpers ──────────────────────────────────────────────────────────────────
/** Convert glob wildcard pattern to RegExp (case-insensitive) */
function globToRegex(pattern) {
    const escaped = pattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.');
    return new RegExp(`^${escaped}$`, 'i');
}
/** Ensure parent directory of filePath exists */
async function ensureDir(filePath) {
    const dir = path.dirname(filePath);
    await fs_1.promises.mkdir(dir, { recursive: true });
}
/** Format date to locale time string */
function toLocalTimeString(date) {
    return date.toLocaleString('zh-TW', { hour12: false });
}
/**
 * FIX #1 & #2: Normalize backslashes to forward slashes for cross-platform path consistency.
 * Ensures fullPath output and regex matching always use forward slashes on Windows.
 */
function normalizePath(p) {
    return p.replace(/\\/g, '/');
}
/**
 * Recursively copy a directory tree.
 * Works cross-platform including across drive letters on Windows.
 */
async function copyDirectory(src, dest) {
    await fs_1.promises.mkdir(dest, { recursive: true });
    const entries = await fs_1.promises.readdir(src, { withFileTypes: true });
    for (const entry of entries) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            await copyDirectory(srcPath, destPath);
        }
        else if (entry.isSymbolicLink()) {
            const symlink = await fs_1.promises.readlink(srcPath);
            await fs_1.promises.symlink(symlink, destPath);
        }
        else {
            await fs_1.promises.copyFile(srcPath, destPath);
        }
    }
}
/**
 * Cross-drive safe move:
 * Try fs.rename first (fast, same drive).
 * On EXDEV error (cross-drive), fall back to copy + delete.
 */
async function moveItem(src, dest) {
    try {
        await fs_1.promises.rename(src, dest);
    }
    catch (err) {
        const nodeErr = err;
        if (nodeErr.code === 'EXDEV') {
            let isDir = false;
            try {
                const stats = await fs_1.promises.lstat(src);
                isDir = stats.isDirectory();
            }
            catch {
                isDir = false;
            }
            if (isDir) {
                await copyDirectory(src, dest);
                await fs_1.promises.rm(src, { recursive: true, force: true });
            }
            else {
                await fs_1.promises.copyFile(src, dest);
                await fs_1.promises.unlink(src);
            }
        }
        else {
            throw err;
        }
    }
}
/** Safely serialize FileEntry to IDataObject (primitive types only) */
function serializeFileEntry(entry) {
    return {
        name: entry.name,
        fullPath: entry.fullPath,
        size: entry.size,
        extension: entry.extension,
        isDirectory: entry.isDirectory,
        isFile: entry.isFile,
        lastWriteTime: entry.lastWriteTime,
        lastWriteTimeLocal: entry.lastWriteTimeLocal,
    };
}
// ─── Node ─────────────────────────────────────────────────────────────────────
class FileManagerAi {
    constructor() {
        this.description = {
            displayName: 'File Manager AI',
            name: 'fileManagerAi',
            icon: 'file:filemanagerai.svg',
            group: ['transform'],
            version: 1,
            usableAsTool: true,
            description: 'Cross-platform file and folder management for n8n, optimized for AI Agent Tool use. ' +
                'Supports list with wildcard/metadata, move (cross-drive), copy, create, remove, ' +
                'read, write, append, exists, search. ' +
                'Always use forward slashes (/) in paths inside expressions.',
            defaults: { name: 'File Manager AI' },
            // eslint-disable-next-line n8n-nodes-base/node-class-description-inputs-wrong-regular-node
            inputs: ['main'],
            // eslint-disable-next-line n8n-nodes-base/node-class-description-outputs-wrong
            outputs: ['main'],
            properties: [
                // ── Operation ──────────────────────────────────────────────────────────
                {
                    displayName: 'Operation',
                    name: 'operation',
                    type: 'options',
                    noDataExpression: true,
                    options: [
                        {
                            name: 'Append',
                            value: 'append',
                            action: 'Append',
                            description: 'Append text content to an existing file',
                        },
                        {
                            name: 'Copy',
                            value: 'copy',
                            action: 'Copy',
                            description: 'Copy a file or folder to a new location (cross-drive supported)',
                        },
                        {
                            name: 'Create',
                            value: 'create',
                            action: 'Create',
                            description: 'Create a new empty file or folder. Use "Create Type" to explicitly choose.',
                        },
                        {
                            name: 'Exists',
                            value: 'exists',
                            action: 'Exists',
                            description: 'Check whether a file or folder exists. Returns exists, isFile, isDirectory.',
                        },
                        {
                            name: 'List',
                            value: 'list',
                            action: 'List',
                            description: 'List files/folders in a directory. Supports wildcard patterns (*.xlsx, report_?.pdf). ' +
                                'Returns full metadata. WARNING: Avoid recursive on large root drives.',
                        },
                        {
                            name: 'Move',
                            value: 'move',
                            action: 'Move',
                            description: 'Move or rename a file or folder. Cross-drive (C: to D:) supported via copy+delete fallback.',
                        },
                        {
                            name: 'Read',
                            value: 'read',
                            action: 'Read',
                            description: 'Read text content of a file',
                        },
                        {
                            name: 'Remove',
                            value: 'remove',
                            action: 'Remove',
                            description: 'Delete a file or folder',
                        },
                        {
                            name: 'Search',
                            value: 'search',
                            action: 'Search',
                            description: 'Recursively search by regex pattern. Filter by files/folders. Returns full metadata. ' +
                                'WARNING: Searching from a large root drive may be very slow.',
                        },
                        {
                            name: 'Write',
                            value: 'write',
                            action: 'Write',
                            description: 'Write (overwrite) text to a file. Can auto-create parent folders.',
                        },
                    ],
                    default: 'list',
                },
                // ── Source Path: move, copy, remove, create ───────────────────────────
                {
                    displayName: 'Source Path',
                    name: 'sourcePath',
                    type: 'string',
                    default: '',
                    placeholder: 'C:/path/to/source  or  /path/to/source',
                    description: 'Full path of the source file or folder. Use forward slashes (/) inside expressions.',
                    required: true,
                    displayOptions: { show: { operation: ['move', 'copy', 'remove', 'create'] } },
                },
                // ── Create Type: create ───────────────────────────────────────────────
                {
                    displayName: 'Create Type',
                    name: 'createType',
                    type: 'options',
                    options: [
                        { name: 'Auto Detect (Extension = File, No Extension = Folder)', value: 'auto' },
                        { name: 'File (Always Create as File)', value: 'file' },
                        { name: 'Folder (Always Create as Folder)', value: 'folder' },
                    ],
                    default: 'auto',
                    description: 'How to determine whether to create a file or folder. ' +
                        'Use explicit File or Folder to avoid ambiguity with dotted folder names like "my.folder".',
                    displayOptions: { show: { operation: ['create'] } },
                },
                // ── Destination Path: move, copy ──────────────────────────────────────
                {
                    displayName: 'Destination Path',
                    name: 'destinationPath',
                    type: 'string',
                    default: '',
                    placeholder: 'C:/path/to/destination/newname.ext',
                    description: 'Full destination path including filename. Use forward slashes (/) inside expressions.',
                    required: true,
                    displayOptions: { show: { operation: ['move', 'copy'] } },
                },
                // ── Auto Create Destination Folder: move, copy ────────────────────────
                {
                    displayName: 'Auto Create Destination Folder',
                    name: 'autoCreateDestDir',
                    type: 'boolean',
                    default: true,
                    // eslint-disable-next-line n8n-nodes-base/node-param-description-boolean-without-whether
                    description: 'Whether to automatically create the destination folder if it does not exist. ' +
                        'Disable to let the operation fail when the destination folder is missing.',
                    displayOptions: { show: { operation: ['move', 'copy'] } },
                },
                // ── Target Path: read, write, append, exists ──────────────────────────
                {
                    displayName: 'Target Path',
                    name: 'targetPath',
                    type: 'string',
                    default: '',
                    placeholder: 'C:/path/to/file.txt  or  /path/to/file.txt',
                    description: 'Full path of the file to operate on. Use forward slashes (/) inside expressions.',
                    required: true,
                    displayOptions: { show: { operation: ['read', 'write', 'append', 'exists'] } },
                },
                // ── Auto Create Parent Folder: write ──────────────────────────────────
                {
                    displayName: 'Auto Create Parent Folder',
                    name: 'autoCreateParentDir',
                    type: 'boolean',
                    default: true,
                    // eslint-disable-next-line n8n-nodes-base/node-param-description-boolean-without-whether
                    description: 'Whether to automatically create parent folders if they do not exist. ' +
                        'Disable to let write fail when the folder is missing.',
                    displayOptions: { show: { operation: ['write'] } },
                },
                // ── Directory Path: list ──────────────────────────────────────────────
                {
                    displayName: 'Directory Path',
                    name: 'directoryPath',
                    type: 'string',
                    default: '',
                    placeholder: 'C:/path/to/folder  or  /path/to/folder',
                    description: 'Full path of the folder to list. Use forward slashes (/) inside expressions.',
                    required: true,
                    displayOptions: { show: { operation: ['list'] } },
                },
                // ── Filter Pattern: list ──────────────────────────────────────────────
                {
                    displayName: 'Filter Pattern',
                    name: 'filterPattern',
                    type: 'string',
                    default: '*',
                    placeholder: '*.xlsx   or   report_?.pdf   or   *',
                    description: 'Wildcard pattern to filter entries by name (* = any chars, ? = one char). ' +
                        'Default * lists everything. Filter applies to entry names only; ' +
                        'intermediate folder names are always traversed when Recursive is enabled.',
                    displayOptions: { show: { operation: ['list'] } },
                },
                // ── Show: list ────────────────────────────────────────────────────────
                {
                    displayName: 'Show',
                    name: 'listType',
                    type: 'options',
                    options: [
                        { name: 'Files and Folders', value: 'all' },
                        { name: 'Files Only', value: 'files' },
                        { name: 'Folders Only', value: 'folders' },
                    ],
                    default: 'all',
                    description: 'Filter listing to show only files, only folders, or both',
                    displayOptions: { show: { operation: ['list'] } },
                },
                // ── Recursive: list, remove ───────────────────────────────────────────
                {
                    displayName: 'Recursive',
                    name: 'recursive',
                    type: 'boolean',
                    default: false,
                    description: 'For List: traverses all sub-folders (filter applies to names only, not folder traversal). ' +
                        'For Remove: deletes folder and all its contents.',
                    displayOptions: { show: { operation: ['list', 'remove'] } },
                },
                // ── Output Mode: list, search ─────────────────────────────────────────
                {
                    displayName: 'Output Mode',
                    name: 'outputMode',
                    type: 'options',
                    options: [
                        {
                            name: 'Array (Single Item With List)',
                            value: 'array',
                            description: 'All results returned in a single item as a list array (original behavior)',
                        },
                        {
                            name: 'Table (One Item Per File)',
                            value: 'table',
                            description: 'Each file/folder becomes a separate n8n item — directly usable as a table without conversion',
                        },
                    ],
                    default: 'table',
                    description: 'How to output the results. "Table" is recommended for most use cases.',
                    displayOptions: { show: { operation: ['list', 'search'] } },
                },
                // ── Content: write, append ────────────────────────────────────────────
                {
                    displayName: 'Content',
                    name: 'data',
                    type: 'string',
                    default: '',
                    typeOptions: { rows: 4 },
                    description: 'Text content to write or append to the file',
                    displayOptions: { show: { operation: ['write', 'append'] } },
                },
                // ── Encoding: read, write, append ─────────────────────────────────────
                {
                    displayName: 'Encoding',
                    name: 'encoding',
                    type: 'options',
                    options: [
                        { name: 'ASCII', value: 'ascii' },
                        { name: 'Base64', value: 'base64' },
                        { name: 'Latin1', value: 'latin1' },
                        { name: 'UTF-16 LE', value: 'utf16le' },
                        { name: 'UTF-8', value: 'utf8' },
                    ],
                    default: 'utf8',
                    description: 'File encoding',
                    displayOptions: { show: { operation: ['read', 'write', 'append'] } },
                },
                // ── Base Path: search ─────────────────────────────────────────────────
                {
                    displayName: 'Base Path',
                    name: 'basePath',
                    type: 'string',
                    default: '',
                    placeholder: 'C:/start/path  or  /start/path',
                    description: 'Root directory to start searching from. Use forward slashes (/) inside expressions.',
                    required: true,
                    displayOptions: { show: { operation: ['search'] } },
                },
                // ── Search Pattern: search ────────────────────────────────────────────
                {
                    displayName: 'Search Pattern (Regex)',
                    name: 'pattern',
                    type: 'string',
                    default: '',
                    placeholder: '.*\\.xlsx$   or   .*/reports/.*\\.pdf$   or   .*/PDF$',
                    // FIX #5: Clarified that pattern matches full normalized path (forward slashes)
                    description: 'Regular expression matched against the full path of each entry (case-insensitive). ' +
                        'Paths always use forward slashes (/) regardless of OS. ' +
                        'Example: .*/PDF$ matches any path ending with /PDF',
                    required: true,
                    displayOptions: { show: { operation: ['search'] } },
                },
                // ── Search In: search ─────────────────────────────────────────────────
                {
                    displayName: 'Search In',
                    name: 'searchType',
                    type: 'options',
                    options: [
                        { name: 'Files and Folders', value: 'all' },
                        { name: 'Files Only', value: 'files' },
                        { name: 'Folders Only', value: 'folders' },
                    ],
                    default: 'files',
                    description: 'Whether to search in files, folders, or both',
                    displayOptions: { show: { operation: ['search'] } },
                },
            ],
        };
    }
    // ─── Execute ───────────────────────────────────────────────────────────────
    async execute() {
        const inputItems = this.getInputData();
        const returnItems = [];
        for (let i = 0; i < inputItems.length; i++) {
            try {
                const operation = this.getNodeParameter('operation', i);
                // FIX #4: Use a clean empty object instead of spreading upstream input data,
                // preventing field pollution and accidental overrides from upstream nodes.
                const json = {};
                switch (operation) {
                    // ── LIST ──────────────────────────────────────────────────────
                    case 'list': {
                        const dirPath = this.getNodeParameter('directoryPath', i);
                        const filterPattern = this.getNodeParameter('filterPattern', i) || '*';
                        const listType = this.getNodeParameter('listType', i);
                        const recursive = this.getNodeParameter('recursive', i);
                        const outputMode = this.getNodeParameter('outputMode', i);
                        const patterns = filterPattern.split(',').map((p) => globToRegex(p.trim()));
                        const results = [];
                        const walk = async (currentDir) => {
                            const entries = await fs_1.promises.readdir(currentDir, { withFileTypes: true });
                            for (const entry of entries) {
                                const isDir = entry.isDirectory();
                                const isFile = entry.isFile();
                                // FIX #2: Normalize path separators so fullPath always uses forward slashes
                                const fullPath = normalizePath(path.join(currentDir, entry.name));
                                const nameMatches = patterns.some((regex) => regex.test(entry.name));
                                const typeMatches = listType === 'all' ||
                                    (listType === 'files' && isFile) ||
                                    (listType === 'folders' && isDir);
                                if (nameMatches && typeMatches) {
                                    const stats = await fs_1.promises.lstat(fullPath);
                                    results.push({
                                        name: entry.name,
                                        fullPath,
                                        size: isFile ? stats.size : null,
                                        extension: isDir ? '' : path.extname(entry.name),
                                        isDirectory: isDir,
                                        isFile,
                                        lastWriteTime: stats.mtime.toISOString(),
                                        lastWriteTimeLocal: toLocalTimeString(stats.mtime),
                                    });
                                }
                                if (recursive && isDir)
                                    await walk(fullPath);
                            }
                        };
                        await walk(dirPath);
                        if (outputMode === 'table') {
                            for (const entry of results) {
                                returnItems.push({
                                    json: {
                                        ...serializeFileEntry(entry),
                                        operation,
                                        success: true,
                                    },
                                    pairedItem: i,
                                });
                            }
                            continue;
                        }
                        else {
                            json.list = results;
                            json.count = results.length;
                            json.directoryPath = dirPath;
                            json.filterPattern = filterPattern;
                        }
                        break;
                    }
                    // ── MOVE ──────────────────────────────────────────────────────
                    case 'move': {
                        const sourcePath = this.getNodeParameter('sourcePath', i);
                        const destinationPath = this.getNodeParameter('destinationPath', i);
                        const autoCreate = this.getNodeParameter('autoCreateDestDir', i);
                        if (autoCreate)
                            await ensureDir(destinationPath);
                        // FIX: cross-drive safe (EXDEV → copy+delete fallback)
                        await moveItem(sourcePath, destinationPath);
                        json.sourcePath = sourcePath;
                        json.destinationPath = destinationPath;
                        break;
                    }
                    // ── COPY ──────────────────────────────────────────────────────
                    case 'copy': {
                        const sourcePath = this.getNodeParameter('sourcePath', i);
                        const destinationPath = this.getNodeParameter('destinationPath', i);
                        const autoCreate = this.getNodeParameter('autoCreateDestDir', i);
                        if (autoCreate)
                            await ensureDir(destinationPath);
                        let isDir = false;
                        try {
                            const s = await fs_1.promises.lstat(sourcePath);
                            isDir = s.isDirectory();
                        }
                        catch {
                            isDir = false;
                        }
                        if (isDir) {
                            await copyDirectory(sourcePath, destinationPath);
                        }
                        else {
                            await fs_1.promises.copyFile(sourcePath, destinationPath);
                        }
                        json.sourcePath = sourcePath;
                        json.destinationPath = destinationPath;
                        break;
                    }
                    // ── CREATE ────────────────────────────────────────────────────
                    case 'create': {
                        const sourcePath = this.getNodeParameter('sourcePath', i);
                        const createType = this.getNodeParameter('createType', i);
                        // FIX: explicit type selection avoids dotted-folder misdetection
                        let createAsFile;
                        if (createType === 'file')
                            createAsFile = true;
                        else if (createType === 'folder')
                            createAsFile = false;
                        else
                            createAsFile = path.extname(sourcePath) !== '';
                        if (createAsFile) {
                            await ensureDir(sourcePath);
                            await fs_1.promises.writeFile(sourcePath, '', 'utf8');
                            json.created = 'file';
                        }
                        else {
                            await fs_1.promises.mkdir(sourcePath, { recursive: true });
                            json.created = 'folder';
                        }
                        json.sourcePath = sourcePath;
                        break;
                    }
                    // ── REMOVE ────────────────────────────────────────────────────
                    case 'remove': {
                        const sourcePath = this.getNodeParameter('sourcePath', i);
                        const recursive = this.getNodeParameter('recursive', i);
                        let isDir = false;
                        try {
                            const s = await fs_1.promises.lstat(sourcePath);
                            isDir = s.isDirectory();
                        }
                        catch {
                            isDir = false;
                        }
                        if (isDir) {
                            if (recursive)
                                await fs_1.promises.rm(sourcePath, { recursive: true, force: true });
                            else
                                await fs_1.promises.rmdir(sourcePath);
                        }
                        else {
                            await fs_1.promises.unlink(sourcePath);
                        }
                        json.sourcePath = sourcePath;
                        break;
                    }
                    // ── READ ──────────────────────────────────────────────────────
                    case 'read': {
                        const targetPath = this.getNodeParameter('targetPath', i);
                        const encoding = this.getNodeParameter('encoding', i);
                        json.data = await fs_1.promises.readFile(targetPath, { encoding });
                        json.targetPath = targetPath;
                        break;
                    }
                    // ── WRITE ─────────────────────────────────────────────────────
                    case 'write': {
                        const targetPath = this.getNodeParameter('targetPath', i);
                        const content = this.getNodeParameter('data', i);
                        const encoding = this.getNodeParameter('encoding', i);
                        const autoCreateParent = this.getNodeParameter('autoCreateParentDir', i);
                        if (autoCreateParent)
                            await ensureDir(targetPath);
                        await fs_1.promises.writeFile(targetPath, content, { encoding });
                        json.targetPath = targetPath;
                        break;
                    }
                    // ── APPEND ────────────────────────────────────────────────────
                    case 'append': {
                        const targetPath = this.getNodeParameter('targetPath', i);
                        const content = this.getNodeParameter('data', i);
                        const encoding = this.getNodeParameter('encoding', i);
                        await fs_1.promises.appendFile(targetPath, content, { encoding });
                        json.targetPath = targetPath;
                        break;
                    }
                    // ── EXISTS ────────────────────────────────────────────────────
                    case 'exists': {
                        const targetPath = this.getNodeParameter('targetPath', i);
                        let exists = true, isDirectory = false, isFile = false;
                        try {
                            const stats = await fs_1.promises.lstat(targetPath);
                            isDirectory = stats.isDirectory();
                            isFile = stats.isFile();
                        }
                        catch {
                            exists = false;
                        }
                        json.exists = exists;
                        json.isDirectory = isDirectory;
                        json.isFile = isFile;
                        json.targetPath = targetPath;
                        break;
                    }
                    // ── SEARCH ────────────────────────────────────────────────────
                    case 'search': {
                        const basePath = this.getNodeParameter('basePath', i);
                        const pattern = this.getNodeParameter('pattern', i);
                        const searchType = this.getNodeParameter('searchType', i);
                        const outputMode = this.getNodeParameter('outputMode', i);
                        const regex = new RegExp(pattern, 'i');
                        const matches = [];
                        const walk = async (dir) => {
                            const entries = await fs_1.promises.readdir(dir, { withFileTypes: true });
                            for (const entry of entries) {
                                // FIX #1 & #2: Normalize backslashes → forward slashes before regex matching
                                // so patterns like .*/PDF$ work correctly on Windows.
                                const fullPath = normalizePath(path.join(dir, entry.name));
                                const isDir = entry.isDirectory();
                                const isFile = entry.isFile();
                                if (regex.test(fullPath)) {
                                    const include = searchType === 'all' ||
                                        (searchType === 'files' && isFile) ||
                                        (searchType === 'folders' && isDir);
                                    if (include) {
                                        const stats = await fs_1.promises.lstat(fullPath);
                                        matches.push({
                                            name: entry.name,
                                            fullPath,
                                            size: isFile ? stats.size : null,
                                            extension: isDir ? '' : path.extname(entry.name),
                                            isDirectory: isDir,
                                            isFile,
                                            lastWriteTime: stats.mtime.toISOString(),
                                            lastWriteTimeLocal: toLocalTimeString(stats.mtime),
                                        });
                                    }
                                }
                                if (isDir)
                                    await walk(fullPath);
                            }
                        };
                        await walk(basePath);
                        if (outputMode === 'table') {
                            // Each match becomes an independent n8n item — directly Table view
                            // Zero results → zero items output (intentional, consistent with test spec)
                            for (const entry of matches) {
                                returnItems.push({
                                    json: {
                                        ...serializeFileEntry(entry),
                                        operation,
                                        success: true,
                                    },
                                    pairedItem: i,
                                });
                            }
                            continue;
                        }
                        else {
                            // Array mode: original single-item behavior
                            json.paths = matches;
                            json.count = matches.length;
                            json.basePath = basePath;
                            json.pattern = pattern;
                        }
                        break;
                    }
                    default:
                        throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Unknown operation: "${operation}"`);
                }
                json.operation = operation;
                json.success = true;
                returnItems.push({ json, pairedItem: i });
            }
            catch (error) {
                if (this.continueOnFail()) {
                    returnItems.push({
                        json: { success: false, error: error.message },
                        pairedItem: i,
                    });
                    continue;
                }
                if (error instanceof n8n_workflow_1.NodeOperationError)
                    throw error;
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), error, { itemIndex: i });
            }
        }
        return [returnItems];
    }
}
exports.FileManagerAi = FileManagerAi;
//# sourceMappingURL=FileManagerAi.node.js.map