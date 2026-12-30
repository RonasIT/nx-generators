import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { devDependencies } from '../../shared/dependencies';
import {
  addDependenciesMock,
  assertFirstLine,
  formatFilesMock,
  generateFilesMock,
  installPackagesTaskMock,
  readJsonMock,
  writeJsonMock,
} from '../../shared/tests-utils';
import engines from './engines';
import { repoConfigGenerator } from './generator';
import scripts from './scripts';

describe('repoConfigGenerator', () => {
  let tree: devkit.Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    readJsonMock.mockImplementation(jest.requireActual('@nx/devkit').readJson);
  });

  it('updates package.json, generates files, adds dependencies, formats files and returns install callback', async () => {
    tree.root = '/myorg';
    tree.write('package.json', JSON.stringify({ name: '@myorg/source' }));

    const callback = await repoConfigGenerator(tree);

    expect(readJsonMock).toHaveBeenCalledWith(tree, 'package.json');

    expect(writeJsonMock).toHaveBeenCalledWith(
      tree,
      'package.json',
      expect.objectContaining({
        name: '@myorg/source',
        workspaces: ['apps/*'],
        scripts,
        engines,
      }),
    );

    expect(generateFilesMock).toHaveBeenCalledWith(
      tree,
      expect.stringContaining('files'),
      '.',
      expect.objectContaining({
        name: 'myorg',
        formatName: expect.any(Function),
      }),
    );

    const templatesDir = path.join(__dirname, 'files');
    assertFirstLine(templatesDir, '.', tree, {
      placeholders: { name: 'myorg' },
    });

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, {}, devDependencies['repo-config']);
    expect(formatFilesMock).toHaveBeenCalledWith(tree);

    callback();
    expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
  });

  it('keeps min-release-age enabled while installing dependencies', async () => {
    const previous = process.env.npm_config_min_release_age;
    process.env.npm_config_min_release_age = '3';

    try {
      const callback = await repoConfigGenerator(tree);

      installPackagesTaskMock.mockImplementationOnce(() => {
        expect(process.env.npm_config_min_release_age).toBe('3');
      });
      callback();

      expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
    } finally {
      if (previous === undefined) {
        delete process.env.npm_config_min_release_age;
      } else {
        process.env.npm_config_min_release_age = previous;
      }
    }
  });

  it('sets package name from workspace directory name', async () => {
    tree.root = '/my-project';
    tree.write('package.json', JSON.stringify({ name: '@org/source' }));
    tree.write(
      'tsconfig.base.json',
      JSON.stringify({ compilerOptions: { customConditions: ['@org/source', 'development'] } }),
    );

    await repoConfigGenerator(tree);

    expect(writeJsonMock).toHaveBeenCalledWith(
      tree,
      'package.json',
      expect.objectContaining({ name: '@my-project/source' }),
    );

    expect(writeJsonMock).toHaveBeenCalledWith(
      tree,
      'tsconfig.base.json',
      expect.objectContaining({
        compilerOptions: expect.objectContaining({
          customConditions: ['@my-project/source', 'development'],
        }),
      }),
    );

    expect(generateFilesMock).toHaveBeenCalledWith(
      tree,
      expect.stringContaining('files'),
      '.',
      expect.objectContaining({ name: 'my-project' }),
    );
  });

  it('normalizes workspace directory name using Nx naming rules', async () => {
    tree.root = '/MyProject';
    tree.write('package.json', JSON.stringify({ name: '@org/source' }));

    await repoConfigGenerator(tree);

    expect(writeJsonMock).toHaveBeenCalledWith(
      tree,
      'package.json',
      expect.objectContaining({ name: '@my-project/source' }),
    );
  });

  it('keeps a manually configured package name', async () => {
    tree.root = '/renamed-folder';
    tree.write('package.json', JSON.stringify({ name: '@acme/source' }));
    tree.write(
      'tsconfig.base.json',
      JSON.stringify({ compilerOptions: { customConditions: ['@org/source', '@renamed-folder/source'] } }),
    );

    await repoConfigGenerator(tree);

    expect(writeJsonMock).toHaveBeenCalledWith(tree, 'package.json', expect.objectContaining({ name: '@acme/source' }));

    expect(writeJsonMock).toHaveBeenCalledWith(
      tree,
      'tsconfig.base.json',
      expect.objectContaining({
        compilerOptions: expect.objectContaining({ customConditions: ['@acme/source', '@acme/source'] }),
      }),
    );

    expect(generateFilesMock).toHaveBeenCalledWith(
      tree,
      expect.stringContaining('files'),
      '.',
      expect.objectContaining({ name: 'acme' }),
    );
  });

  it('uses the provided name option over the package name and directory name', async () => {
    tree.root = '/renamed-folder';
    tree.write('package.json', JSON.stringify({ name: '@acme/source' }));
    tree.write('tsconfig.base.json', JSON.stringify({ compilerOptions: { customConditions: ['@acme/source'] } }));

    await repoConfigGenerator(tree, { name: 'custom-name' });

    expect(writeJsonMock).toHaveBeenCalledWith(
      tree,
      'package.json',
      expect.objectContaining({ name: '@custom-name/source' }),
    );

    expect(writeJsonMock).toHaveBeenCalledWith(
      tree,
      'tsconfig.base.json',
      expect.objectContaining({
        compilerOptions: expect.objectContaining({ customConditions: ['@custom-name/source'] }),
      }),
    );

    expect(generateFilesMock).toHaveBeenCalledWith(
      tree,
      expect.stringContaining('files'),
      '.',
      expect.objectContaining({ name: 'custom-name' }),
    );
  });

  it('leaves tsconfig.base.json untouched when custom conditions already match the package name', async () => {
    tree.root = '/my-project';
    tree.write('package.json', JSON.stringify({ name: '@my-project/source' }));
    tree.write('tsconfig.base.json', JSON.stringify({ compilerOptions: { customConditions: ['@my-project/source'] } }));

    await repoConfigGenerator(tree);

    expect(writeJsonMock).not.toHaveBeenCalledWith(tree, 'tsconfig.base.json', expect.anything());
  });
});
