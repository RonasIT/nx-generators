import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { assertFirstLine } from '../../tests-utils';
import { runI18nNextGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runI18nNextGenerator', () => {
  let tree: devkit.Tree;

  const templatesDir = path.join(__dirname, 'lib-files');
  const targetDir = 'libs/myapp';

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('generates the i18n library with files from the templates', async () => {
    const options = {
      directory: 'myapp',
      name: 'myapp',
    };

    await runI18nNextGenerator(tree, options);

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: 'myapp',
      scope: 'shared',
      type: 'utils',
      name: 'i18n',
      withComponent: false,
    });

    assertFirstLine(templatesDir, targetDir, tree);
  });
});
