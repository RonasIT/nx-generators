import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { getNxLibsPaths, LibraryType, searchAliasPath } from './cli-utils';

describe('cli-utils', () => {
  let tree: Tree;
  let workspaceRoot: string;

  const writePaths = (fileName: string, paths: Record<string, Array<string>>): void =>
    fs.writeFileSync(path.join(workspaceRoot, fileName), JSON.stringify({ compilerOptions: { paths } }));

  beforeEach(() => {
    workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nx-gen-cli-utils-'));
    tree = Object.assign(createTreeWithEmptyWorkspace(), { root: workspaceRoot });
  });

  afterEach(() => {
    fs.rmSync(workspaceRoot, { recursive: true, force: true });
  });

  it('reads library paths from tsconfig.base.json in the workspace root', () => {
    writePaths('tsconfig.base.json', {
      '@proj/web/shared/ui/button': ['libs/web/shared/ui/button/src/index.ts'],
      '@proj/web/shared/utils/date': ['libs/web/shared/utils/date/src/index.ts'],
    });
    writePaths('tsconfig.json', {});

    expect(getNxLibsPaths(tree, [LibraryType.UTILS])).toEqual(['libs/web/shared/utils/date/src']);
    expect(searchAliasPath(tree, 'libs/web/shared/ui/button/src')).toBe('@proj/web/shared/ui/button');
  });

  it('reads library paths from tsconfig.json when the workspace has no tsconfig.base.json', () => {
    writePaths('tsconfig.json', { '@proj/web/shared/ui/button': ['libs/web/shared/ui/button/src/index.ts'] });

    expect(getNxLibsPaths(tree, [LibraryType.UI])).toEqual(['libs/web/shared/ui/button/src']);
  });
});
