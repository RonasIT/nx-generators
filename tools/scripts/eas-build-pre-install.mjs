/*
 * This script is used to patch the '@nx/expo' package to work with EAS Build.
 * It is run as the eas-build-pre-install script in the 'package.json' of expo app.
 * It is executed as 'node tools/scripts/eas-build-pre-install.mjs <workspace root> <project root>'
 * It merges the dependencies and devDependencies from the workspace package.json into the project's package.json,
 * preserving the project's own dependencies and versions, and aligns the project's package-lock.json.
 * This is needed because EAS Build does the install in project's directory and not workspace's directory.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [workspaceRoot, projectRoot] = process.argv.slice(2);

if (!workspaceRoot) {
  throw new Error('Missing workspace root');
}
if (!projectRoot) {
  throw new Error('Missing project root');
}

function readPackage(path) {
  const content = readFileSync(path, 'utf8');
  let manifest;
  try {
    manifest = JSON.parse(content);
  } catch (error) {
    throw new Error(`Failed to parse ${path}`, { cause: error });
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error(`Invalid ${path}: expected a JSON object`);
  }
  return manifest;
}

const projectPath = resolve(projectRoot, 'package.json');
const project = readPackage(projectPath);
const workspace = readPackage(resolve(workspaceRoot, 'package.json'));

for (const name of Object.keys({ ...project.dependencies, ...project.devDependencies })) {
  delete workspace.dependencies?.[name];
  delete workspace.devDependencies?.[name];
}

project.dependencies = { ...workspace.dependencies, ...project.dependencies };
project.devDependencies = { ...workspace.devDependencies, ...project.devDependencies };
writeFileSync(projectPath, `${JSON.stringify(project, null, 2)}\n`);

const workspaceLock = resolve(workspaceRoot, 'package-lock.json');
const projectLock = resolve(projectRoot, 'package-lock.json');
if (workspaceLock !== projectLock && existsSync(workspaceLock)) {
  copyFileSync(workspaceLock, projectLock);
}

execFileSync(
  process.platform === 'win32' ? 'npm.cmd' : 'npm',
  ['install', '--package-lock-only', '--workspaces=false', '--ignore-scripts', '--no-audit', '--no-fund'],
  { cwd: projectRoot, stdio: 'inherit' },
);
