import * as fs from 'node:fs';
import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { Tree } from '@nx/devkit';

const BINARY_FILE_PATTERN = /\.(ttf|otf|eot|woff2?|png|jpe?g|gif|ico|webp|pdf)$/i;

function fileNameMatchesIgnorePattern(fileName: string, pattern: string): boolean {
  if (!pattern.includes('*')) {
    return fileName === pattern;
  }

  const regexSource = pattern
    .split('*')
    .map((segment) => segment.replace(/[.+^${}()|[\]\\]/g, '\\$&'))
    .join('.*');

  return new RegExp(`^${regexSource}$`).test(fileName);
}

function replacePlaceholders(text: string, placeholders: Record<string, string>): string {
  let result = text;

  for (const [key, value] of Object.entries(placeholders)) {
    result = result.replace(new RegExp(`<%=\\s*${key}\\s*%>|__${key}__`, 'g'), value);
  }

  return result;
}

interface AssertFirstLineOptions {
  placeholders?: Record<string, string>;
  /** Basename match, or glob with `*` (e.g. `*.ttf`). */
  ignoreFiles?: Array<string>;
}

export function assertFirstLine(
  sourceDir: string,
  targetDir: string,
  tree: devkit.Tree,
  options: AssertFirstLineOptions = {},
): void {
  const { placeholders = {}, ignoreFiles = [] } = options;

  const entries = fs.readdirSync(sourceDir, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(sourceDir, entry.name);

    if (entry.isDirectory()) {
      assertFirstLine(srcPath, path.join(targetDir, entry.name), tree, options);
    } else {
      if (ignoreFiles.some((p) => fileNameMatchesIgnorePattern(entry.name, p))) {
        continue;
      }

      const fileName = replacePlaceholders(entry.name.replace(/\.template$/, ''), placeholders);

      const targetFile = path.join(targetDir, fileName).split(path.sep).join('/');

      const templateFirstLine = fs.readFileSync(srcPath, 'utf8').split('\n')[0].trim();
      const expectedFirstLine = replacePlaceholders(templateFirstLine, placeholders);

      // Check for unresolved placeholders in expected line
      const unresolved = expectedFirstLine.match(/<%=?\s*\w+\s*%>|__\w+__/);

      if (unresolved) {
        throw new Error(
          `Unresolved placeholder '${unresolved[0]}' found in template '${srcPath}' first line: '${expectedFirstLine}'. ` +
            `You may have forgotten to pass it in placeholders.`,
        );
      }

      const generatedContent = tree.read(targetFile, 'utf-8');

      if (!generatedContent) {
        throw new Error(`Expected generated file not found: ${targetFile}`);
      }

      const actualFirstLine = generatedContent.split('\n', 1)[0].trim();
      expect(actualFirstLine).toBe(expectedFirstLine);
    }
  }
}

export function mockGenerateFiles(
  tree: Tree,
  srcDir: string,
  destDir: string,
  templateVars: Record<string, string> = {},
): void {
  function copyRecursive(src: string, dest: string): void {
    const entries = fs.readdirSync(src, { withFileTypes: true });

    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);

      if (entry.isDirectory()) {
        copyRecursive(srcPath, path.join(dest, entry.name));
      } else {
        const fileName = replacePlaceholders(entry.name.replace(/\.template$/, ''), templateVars);
        const destPath = path.join(dest, fileName).split(path.sep).join('/');

        if (BINARY_FILE_PATTERN.test(fileName)) {
          tree.write(destPath, fs.readFileSync(srcPath));
          continue;
        }

        tree.write(destPath, replacePlaceholders(fs.readFileSync(srcPath, 'utf8'), templateVars));
      }
    }
  }
  copyRecursive(srcDir, destDir.split(path.sep).join('/'));
}
