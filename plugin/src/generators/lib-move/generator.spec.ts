import { GeneratorCallback, Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { moveGenerator } from '@nx/workspace';
import * as utils from '../../shared/utils';
import { libTagsGenerator } from '../lib-tags/generator';
import { libMoveGenerator } from './generator';

jest.mock('enquirer', () => ({ AutoComplete: jest.fn() }));
jest.mock('@nx/workspace', () => ({ moveGenerator: jest.fn() }));
jest.mock('../lib-tags/generator', () => ({ libTagsGenerator: jest.fn() }));
jest.mock('../../shared/utils', () => ({
  ...jest.requireActual('../../shared/utils'),
  getLibraryDetailsByName: jest.fn(),
  selectProject: jest.fn(),
  askQuestion: jest.fn(),
}));

describe('libMoveGenerator', () => {
  let tree: Tree;

  const libraryDetails = {
    name: 'profile-shared-utils',
    path: 'libs/profile/shared/utils',
  };
  const selectedProject = { name: 'mobile', path: 'apps/mobile' };
  const answer = 'account';

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    jest.mocked(utils.getLibraryDetailsByName).mockResolvedValue(libraryDetails);
    jest.mocked(utils.selectProject).mockResolvedValue(selectedProject);
    jest.mocked(utils.askQuestion).mockResolvedValue(answer);
  });

  const runGenerator = (): ReturnType<typeof libMoveGenerator> =>
    libMoveGenerator(tree, { srcLibName: libraryDetails.name, type: 'ui' });

  it('moves the library to the path built from the options', async () => {
    await runGenerator();

    expect(moveGenerator).toHaveBeenCalledWith(tree, {
      projectName: libraryDetails.name,
      newProjectName: 'mobile-account-ui-account',
      destination: 'libs/mobile/account/ui/account',
      importPath: '@proj/mobile/account/ui/account',
      updateImportPath: true,
    });
  });

  it('checks the tags after the move', async () => {
    await runGenerator();

    expect(libTagsGenerator).toHaveBeenCalledWith(tree, { skipRepoCheck: true });

    const [moveOrder] = jest.mocked(moveGenerator).mock.invocationCallOrder;
    const [libTagsOrder] = jest.mocked(libTagsGenerator).mock.invocationCallOrder;
    expect(moveOrder).toBeLessThan(libTagsOrder);
  });

  it('returns the callback of the move', async () => {
    const install = jest.fn();
    jest.mocked(moveGenerator).mockResolvedValue(install);

    expect(await runGenerator()).toBe(install);
  });

  it('returns undefined when the move has no install task', async () => {
    jest.mocked(moveGenerator).mockResolvedValue(undefined as unknown as GeneratorCallback);

    expect(await runGenerator()).toBeUndefined();
  });

  it('asks for the library type when type is not provided', async () => {
    const { AutoComplete } = require('enquirer');
    const run = jest.fn().mockResolvedValue('ui');

    jest.mocked(AutoComplete).mockReturnValue({ run });

    await libMoveGenerator(tree, {
      srcLibName: libraryDetails.name,
      app: selectedProject.name,
      scope: answer,
      name: answer,
    });

    expect(AutoComplete).toHaveBeenCalledWith({
      name: 'library type',
      message: 'Select the library type:',
      choices: ['ui', 'data-access', 'features', 'utils'],
    });
    expect(run).toHaveBeenCalled();
    expect(moveGenerator).toHaveBeenCalledWith(
      tree,
      expect.objectContaining({ destination: 'libs/mobile/account/ui/account' }),
    );
  });
});
