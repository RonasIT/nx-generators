/// <reference types="jest" />
import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { moveGenerator } from '@nx/workspace';
import * as utils from '../../shared/utils';
import { libTagsGenerator } from '../lib-tags/generator';
import { libMoveGenerator } from './generator';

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

  it('should move the library with correct options', async () => {
    await runGenerator();

    expect(moveGenerator).toHaveBeenCalledWith(tree, {
      projectName: libraryDetails.name,
      newProjectName: 'mobile-account-ui-account',
      destination: 'libs/mobile/account/ui/account',
      importPath: '@proj/mobile/account/ui/account',
      updateImportPath: true,
    });
  });

  it('should check the tags after the move', async () => {
    await runGenerator();

    expect(libTagsGenerator).toHaveBeenCalledWith(tree, { skipRepoCheck: true });

    const [moveOrder] = jest.mocked(moveGenerator).mock.invocationCallOrder;
    const [libTagsOrder] = jest.mocked(libTagsGenerator).mock.invocationCallOrder;
    expect(moveOrder).toBeLessThan(libTagsOrder);
  });

  it('should return the callback of the move', async () => {
    const install = jest.fn();
    jest.mocked(moveGenerator).mockResolvedValue(install);

    expect(await runGenerator()).toBe(install);
  });
});
