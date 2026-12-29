import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { getProjects } from '@nx/devkit';
import { setEnvironment } from '../tests-utils/environment';
import {
  askQuestion,
  confirm,
  getLibraryDetailsByName,
  getNxLibsPaths,
  isInteractive,
  LibraryType,
  resolveBooleanOption,
  resolveChoice,
  resolveLibraryOptions,
  selectProject,
} from './cli-utils';

jest.mock('@nx/devkit', () => ({
  getProjects: jest.fn(),
}));

jest.mock('enquirer', () => ({
  Input: jest.fn(),
  Confirm: jest.fn(),
  AutoComplete: jest.fn(),
}));

describe('cli-utils', () => {
  beforeEach(() => {
    setEnvironment();
  });

  describe('isInteractive', () => {
    it('is interactive when NX_INTERACTIVE is true, CI is not set, and stdout is a TTY', () => {
      expect(isInteractive()).toBe(true);
    });

    it.each([
      ['NX_INTERACTIVE=false', () => setEnvironment({ interactive: false })],
      ['CI=true', () => setEnvironment({ ci: 'true' })],
      ['a missing TTY', () => setEnvironment({ isTTY: false })],
      ['NX_INTERACTIVE is unset', () => delete process.env.NX_INTERACTIVE],
    ])('is non-interactive with %s', (_, setup) => {
      setup();

      expect(isInteractive()).toBe(false);
    });

    it('stays interactive when CI is explicitly false', () => {
      setEnvironment({ ci: 'false' });

      expect(isInteractive()).toBe(true);
    });

    it('ignores the legacy NX_NON_INTERACTIVE variable', () => {
      process.env.NX_NON_INTERACTIVE = 'true';

      expect(isInteractive()).toBe(true);
    });
  });

  describe('selectProject', () => {
    it.each([
      [
        'library',
        'libName',
        false,
        new Map([
          ['mobile-shared-data-access-api', { root: 'libs/mobile/shared/data-access/api', projectType: 'library' }],
        ]),
        { name: 'mobile-shared-data-access-api', path: 'libs/mobile/shared/data-access/api' },
      ],
      [
        'application',
        'directory',
        true,
        new Map([['mobile', { root: 'apps/mobile', projectType: 'application' }]]),
        { name: 'mobile', path: 'apps/mobile' },
      ],
    ])(
      'auto-selects the only %s in non-interactive mode',
      async (projectType, optionName, applicationsOnly, projects, expected) => {
        jest.mocked(getProjects).mockReturnValue(projects as any);
        setEnvironment({ interactive: false });

        expect(await selectProject({} as any, projectType as any, 'Select: ', optionName, applicationsOnly)).toEqual(
          expected,
        );
      },
    );

    it.each([
      [
        'libraries',
        'library',
        false,
        'srcLibName',
        new Map([
          ['web-shared-ui', { root: 'libs/web/shared/ui', projectType: 'library' }],
          ['web-shared-features', { root: 'libs/web/shared/features', projectType: 'library' }],
        ]),
        'Multiple libraries found: web-shared-ui, web-shared-features. Specify one with --srcLibName when running in non-interactive mode.',
      ],
      [
        'applications',
        'application',
        true,
        'directory',
        new Map([
          ['mobile', { root: 'apps/mobile', projectType: 'application' }],
          ['web', { root: 'apps/web', projectType: 'application' }],
        ]),
        'Multiple applications found: apps/mobile, apps/web. Specify one with --directory when running in non-interactive mode.',
      ],
      [
        'applications',
        'application',
        false,
        'app',
        new Map([
          ['mobile', { root: 'apps/mobile', projectType: 'application' }],
          ['web', { root: 'apps/web', projectType: 'application' }],
        ]),
        'Multiple applications found: mobile, web, shared. Specify one with --app when running in non-interactive mode.',
      ],
    ])(
      'fails with the supported CLI option when several %s exist in non-interactive mode',
      async (_, projectType, applicationsOnly, optionName, projects, error) => {
        jest.mocked(getProjects).mockReturnValue(projects as any);
        setEnvironment({ interactive: false });

        await expect(
          selectProject({} as any, projectType as any, 'Select: ', optionName as string, applicationsOnly as boolean),
        ).rejects.toThrow(error as string);
      },
    );

    it('prompts interactively when several projects exist', async () => {
      const { AutoComplete } = require('enquirer');
      const run = jest.fn().mockResolvedValue('web (apps/web)');

      jest.mocked(AutoComplete).mockReturnValueOnce({ run });
      jest.mocked(getProjects).mockReturnValue(
        new Map([
          ['mobile', { root: 'apps/mobile', projectType: 'application' }],
          ['web', { root: 'apps/web', projectType: 'application' }],
        ]) as any,
      );

      expect(await selectProject({} as any, 'application', 'Select the application: ', 'app', true)).toEqual({
        name: 'web',
        path: 'apps/web',
      });
      expect(AutoComplete).toHaveBeenCalledWith({
        name: 'project',
        message: 'Select the application: ',
        limit: 10,
        choices: ['mobile (apps/mobile)', 'web (apps/web)'],
      });
    });

    it('prompts interactively even when only one project exists', async () => {
      const { AutoComplete } = require('enquirer');
      const run = jest.fn().mockResolvedValue('my-lib (libs/my-lib)');

      jest.mocked(AutoComplete).mockReturnValueOnce({ run });
      jest
        .mocked(getProjects)
        .mockReturnValue(new Map([['my-lib', { root: 'libs/my-lib', projectType: 'library' }]]) as any);

      expect(await selectProject({} as any, 'library', 'Select the library: ', 'libName')).toEqual({
        name: 'my-lib',
        path: 'libs/my-lib',
      });
      expect(AutoComplete).toHaveBeenCalledWith({
        name: 'project',
        message: 'Select the library: ',
        limit: 10,
        choices: ['my-lib (libs/my-lib)'],
      });
    });
  });

  describe('getLibraryDetailsByName', () => {
    it.each(['missing', 'app'])('throws when %s is not a library', async (name) => {
      jest
        .mocked(getProjects)
        .mockReturnValue(new Map([['app', { root: 'apps/app', projectType: 'application' }]]) as any);

      await expect(getLibraryDetailsByName({} as any, name, 'libName')).rejects.toThrow(`Library ${name} not found`);
    });

    it('uses the option supported by the calling generator in non-interactive mode', async () => {
      setEnvironment({ interactive: false });
      jest.mocked(getProjects).mockReturnValue(
        new Map([
          ['first-lib', { root: 'libs/first-lib', projectType: 'library' }],
          ['second-lib', { root: 'libs/second-lib', projectType: 'library' }],
        ]) as any,
      );

      await expect(getLibraryDetailsByName({} as any, undefined, 'currentLibName')).rejects.toThrow(
        'Specify one with --currentLibName when running in non-interactive mode.',
      );
    });

    it('uses a neutral prompt when selecting a library interactively', async () => {
      const { AutoComplete } = require('enquirer');
      const run = jest.fn().mockResolvedValue('my-lib (libs/my-lib)');

      jest.mocked(AutoComplete).mockReturnValueOnce({ run });
      jest
        .mocked(getProjects)
        .mockReturnValue(new Map([['my-lib', { root: 'libs/my-lib', projectType: 'library' }]]) as any);

      await expect(getLibraryDetailsByName({} as any, undefined, 'srcLibName')).resolves.toEqual({
        name: 'my-lib',
        path: 'libs/my-lib',
      });
      expect(AutoComplete).toHaveBeenCalledWith({
        name: 'project',
        message: 'Select the library: ',
        limit: 10,
        choices: ['my-lib (libs/my-lib)'],
      });
    });
  });

  describe('getNxLibsPaths', () => {
    it('returns only library entry paths matching the requested types', () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nx-generators-libs-'));
      const tsconfig = {
        compilerOptions: {
          paths: {
            '@proj/shared/ui': ['libs/shared/ui/src/index.ts'],
            '@proj/shared/ui/styles': ['libs/shared/ui/styles/_variables.scss'],
            '@proj/shared/utils': ['./libs/shared/utils/src/index.ts'],
            '@proj/web/shared/features': ['libs/web/shared/features/src/index.ts'],
          },
        },
      };

      fs.writeFileSync(path.join(tempDir, 'tsconfig.base.json'), JSON.stringify(tsconfig));

      try {
        expect(
          getNxLibsPaths({ root: tempDir } as any, [LibraryType.UI, LibraryType.FEATURES, LibraryType.UTILS]),
        ).toEqual(['libs/shared/ui/src', './libs/shared/utils/src', 'libs/web/shared/features/src']);
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });
  });

  describe('resolveChoice', () => {
    it('auto-selects the only choice', async () => {
      expect(
        await resolveChoice(undefined, {
          message: 'Select:',
          choices: ['only'],
          optionName: 'option',
        }),
      ).toBe('only');
    });

    it.each([
      [['only'], 'Invalid value "" for --option. Available options: only'],
      [['first', 'second'], 'Invalid value "" for --option. Available options: first, second'],
      [[], 'Invalid value "" for --option.'],
    ])('rejects an explicit empty choice instead of treating it as omitted', async (choices, error) => {
      await expect(
        resolveChoice('', {
          message: 'Select:',
          choices,
          optionName: 'option',
        }),
      ).rejects.toThrow(error);
    });

    it('validates and normalizes an explicit choice', async () => {
      expect(
        await resolveChoice('second/', {
          message: 'Select:',
          choices: ['./first', './second'],
          optionName: 'option',
        }),
      ).toBe('./second');
    });

    it('fails with available options for an invalid explicit choice', async () => {
      await expect(
        resolveChoice('third', {
          message: 'Select:',
          choices: ['first', 'second'],
          optionName: 'option',
        }),
      ).rejects.toThrow('Invalid value "third" for --option. Available options: first, second');
    });

    it('fails for an invalid explicit choice even when no options are available', async () => {
      await expect(
        resolveChoice('missing', {
          message: 'Select:',
          choices: [],
          optionName: 'option',
        }),
      ).rejects.toThrow('Invalid value "missing" for --option.');
    });

    it('fails when no choices are available', async () => {
      await expect(
        resolveChoice(undefined, {
          message: 'Select:',
          choices: [],
          optionName: 'option',
        }),
      ).rejects.toThrow('No options available for --option.');
    });

    it('fails with a descriptive error when several choices exist in non-interactive mode', async () => {
      setEnvironment({ interactive: false });

      await expect(
        resolveChoice(undefined, {
          message: 'Select:',
          choices: ['first', 'second'],
          optionName: 'option',
        }),
      ).rejects.toThrow('Missing required option --option in non-interactive mode. Available options: first, second');
    });

    it('prompts interactively when several choices exist', async () => {
      const { AutoComplete } = require('enquirer');
      const run = jest.fn().mockResolvedValue('second');

      jest.mocked(AutoComplete).mockReturnValueOnce({ run });

      expect(
        await resolveChoice(undefined, {
          name: 'choice',
          message: 'Select:',
          choices: ['first', 'second'],
          optionName: 'option',
        }),
      ).toBe('second');
      expect(AutoComplete).toHaveBeenCalledWith({
        name: 'choice',
        message: 'Select:',
        limit: 10,
        choices: ['first', 'second'],
      });
    });
  });

  describe('resolveBooleanOption', () => {
    it('returns an explicitly provided value without prompting', async () => {
      expect(await resolveBooleanOption(true, 'Confirm?')).toBe(true);
      expect(await resolveBooleanOption(false, 'Confirm?')).toBe(false);
    });

    it('returns false without prompting in non-interactive mode', async () => {
      setEnvironment({ interactive: false });

      expect(await resolveBooleanOption(undefined, 'Confirm?')).toBe(false);
    });

    it('prompts interactively when the value is omitted', async () => {
      const { Confirm } = require('enquirer');

      jest.mocked(Confirm).mockReturnValueOnce({ run: jest.fn().mockResolvedValue(true) });

      expect(await resolveBooleanOption(undefined, 'Confirm?')).toBe(true);
      expect(Confirm).toHaveBeenCalledWith({ name: 'question', message: 'Confirm?' });
    });
  });

  describe('resolveLibraryOptions', () => {
    it('selects the application interactively when app is omitted', async () => {
      const { AutoComplete } = require('enquirer');
      const options: { app?: string; scope?: string } = { scope: 'profile' };

      jest.mocked(AutoComplete).mockReturnValueOnce({ run: jest.fn().mockResolvedValue('myapp (apps/myapp)') });
      jest
        .mocked(getProjects)
        .mockReturnValue(new Map([['myapp', { root: 'apps/myapp', projectType: 'application' }]]) as any);

      await resolveLibraryOptions({} as any, options);

      expect(options.app).toBe('myapp');
    });

    it('uses an empty scope for shared libraries without prompting', async () => {
      const options = { app: 'shared', scope: undefined };

      await resolveLibraryOptions({} as any, options);

      expect(options.scope).toBe('');
    });

    it('prompts for the scope interactively for a non-shared library', async () => {
      const { Input } = require('enquirer');
      const options: { app?: string; scope?: string } = { app: 'myapp' };

      jest.mocked(Input).mockReturnValueOnce({ run: jest.fn().mockResolvedValue('profile') });

      await resolveLibraryOptions({} as any, options);

      expect(options.scope).toBe('profile');
      expect(Input).toHaveBeenCalledWith({
        message: "Enter the scope (e.g: profile) or 'shared': ",
        initial: undefined,
      });
    });

    it('fails in non-interactive mode when scope is omitted for a non-shared library', async () => {
      setEnvironment({ interactive: false });

      await expect(resolveLibraryOptions({} as any, { app: 'myapp' })).rejects.toThrow(
        'Missing required option --scope in non-interactive mode for a non-shared library. Specify a scope or use --app=shared.',
      );
    });
  });

  describe('askQuestion / confirm', () => {
    it('does not prompt in non-interactive mode', async () => {
      setEnvironment({ interactive: false });

      await expect(askQuestion('Question?')).rejects.toThrow(
        'Cannot prompt for input in non-interactive mode: Question?',
      );
      await expect(confirm('Confirm?')).rejects.toThrow(
        'Cannot prompt for confirmation in non-interactive mode: Confirm?',
      );
    });
  });
});
