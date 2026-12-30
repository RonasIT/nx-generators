import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { assertFirstLine, generateFilesMock } from '../../tests-utils';
import { runStorageGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runStorageGenerator', () => {
  let tree: devkit.Tree;
  const options = { name: 'my-storage', directory: 'myapp' };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('generates the library with react-lib', async () => {
    await runStorageGenerator(tree, options);

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: options.directory,
      scope: 'shared',
      type: 'data-access',
      name: 'storage',
    });
  });

  it('generates files from the templates', async () => {
    await runStorageGenerator(tree, options);

    expect(generateFilesMock).toHaveBeenCalledTimes(1);
    const [calledTree, calledSourcePath, calledDestPath, calledVars] = generateFilesMock.mock.calls[0];

    expect(calledTree).toBe(tree);
    expect(calledSourcePath).toBe(path.join(__dirname, 'lib-files'));
    expect(calledDestPath).toBe(`libs/${options.directory}`);

    expect(calledVars).toEqual(options);

    assertFirstLine(calledSourcePath, calledDestPath, tree);
  });
});
