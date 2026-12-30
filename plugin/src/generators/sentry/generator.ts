import { formatFiles, GeneratorCallback, installPackagesTask, Tree } from '@nx/devkit';
import { askQuestion, getAppFrameworkName, selectProject } from '../../shared/utils';
import { SentryGeneratorSchema } from './schema';
import { generateSentryNext, generateSentryExpo } from './utils';

const sentryDsnPlaceholder = 'INSERT_DSN_HERE';

function isNonInteractive(): boolean {
  return process.env.NX_NON_INTERACTIVE === 'true' || process.argv.includes('--no-interactive');
}

export async function sentryGenerator(tree: Tree, options: SentryGeneratorSchema): Promise<GeneratorCallback> {
  options.directory ||= (await selectProject(tree, 'application', 'Select the application: ', true)).path;

  if (!options.dsn && isNonInteractive()) {
    options.dsn = sentryDsnPlaceholder;
  }

  // Nx prompts for the missing options only when the generator is run from the command line
  if (options.dsn === undefined && process.stdout.isTTY && process.env.CI !== 'true') {
    options.dsn = await askQuestion('What is your Sentry DSN?');
  }

  const appFrameworkName = getAppFrameworkName(tree, options.directory);

  if (appFrameworkName === 'next') {
    generateSentryNext(tree, options, options.directory);
  } else if (appFrameworkName === 'expo') {
    generateSentryExpo(tree, options, options.directory);
  }

  if (!options.skipFormat) {
    await formatFiles(tree);
  }

  return (): void => {
    installPackagesTask(tree);
  };
}

export default sentryGenerator;
