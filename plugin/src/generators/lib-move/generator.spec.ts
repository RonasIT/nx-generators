/// <reference types="jest" />
import * as child_process from 'node:child_process';
import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import * as utils from '../../shared/utils';
import { libMoveGenerator } from './generator';

jest.mock('../../shared/utils', () => ({
  ...jest.requireActual('../../shared/utils'),
  getLibraryDetailsByName: jest.fn(),
  selectProject: jest.fn(),
  askQuestion: jest.fn(),
}));

describe('libMoveGenerator', () => {
  let tree: Tree;
  let execSyncMock: jest.SpiedFunction<typeof child_process.execSync>;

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

    execSyncMock = jest.spyOn(child_process, 'execSync').mockImplementation(() => Buffer.from(''));
  });

  const runGenerator = async (): Promise<() => void> =>
    libMoveGenerator(tree, { srcLibName: libraryDetails.name, type: 'ui' });

  it('should call nx mv with correct args', async () => {
    await runGenerator();

    expect(execSyncMock).toHaveBeenCalledWith(
      expect.stringContaining(
        [
          'npx nx g mv',
          `--projectName=${libraryDetails.name}`,
          '--newProjectName=mobile-account-ui-account',
          '--destination=libs/mobile/account/ui/account',
          '--importPath=@proj/mobile/account/ui/account',
        ].join(' '),
      ),
      { stdio: 'inherit' },
    );
  });

  it('should run lib-tags after move', async () => {
    const postMoveCallback = await runGenerator();

    postMoveCallback();

    expect(execSyncMock).toHaveBeenCalledWith('npx nx g lib-tags --skipRepoCheck', { stdio: 'inherit' });
  });
});
