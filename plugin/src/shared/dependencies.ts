export const dependencies = {
  'expo-app': {
    '@expo/metro': '~58.1.1',
    '@expo/metro-runtime': '~58.0.19',
    '@ronas-it/react-native-common-modules': '~2.0.1',
    'react-native-mmkv': '^4.3.2',
    'expo-constants': '~58.0.16',
    'expo-dev-client': '~58.0.23',
    'expo-router': '~58.1.0',
    'react-native-safe-area-context': '~5.11.1',
    'react-native-screens': '4.31.0',
    expo: '~58.1.3',
    'expo-linking': '~58.0.17',
    'expo-splash-screen': '~58.0.15',
    'expo-status-bar': '~58.0.6',
    'expo-system-ui': '~58.0.7',
    'expo-updates': '~58.0.23',
    'expo-insights': '~58.0.11',
    'expo-localization': '~58.0.5',
    'i18n-js': '~4.5.1',
    'lodash-es': '^4.18.1',
    react: '19.3.0',
    'react-dom': '19.3.0',
    'react-native': '~0.88.2',
    'react-native-svg': '~15.16.0',
    'react-native-svg-transformer': '~1.5.1',
  },
  'next-app': {
    'next-intl': '~4.17.2',
    'lodash-es': '^4.18.1',
    'class-transformer': '~0.5.1',
    next: '~16.5.1',
    react: '19.3.0',
    'react-dom': '19.3.0',
  },
  'api-client': {
    '@ronas-it/axios-api-client': '^0.3.0',
  },
  auth: {
    luxon: '^3.7.2',
  },
  'next-auth': {
    'js-cookie': '^3.0.8',
  },
  'rn-styles': {
    'react-native-unistyles': '^3.2.5',
    'react-native-edge-to-edge': '^1.8.1',
    'react-native-nitro-modules': '0.35.10',
  },
  'ui-kit': {
    'expo-constants': '~58.0.16',
    'react-native-reanimated': '4.7.1',
    'react-native-worklets': '0.13.0',
    'expo-image': '~58.0.19',
    'expo-router': '~58.1.0',
    'react-native-toast-message': '^2.3.3',
    'react-native-keyboard-controller': '1.22.7',
  },
  store: {
    '@ronas-it/rtkq-entity-api': '^1.1.1',
    'react-redux': '^9.3.0',
  },
  form: {
    '@hookform/resolvers': '^5.4.0',
    'react-hook-form': '^7.80.0',
    yup: '^1.7.1',
  },
  sentry: {
    expo: {
      '@sentry/react-native': '~8.28.1',
    },
    next: {
      '@sentry/nextjs': '^10.73.0',
    },
  },
  nuqs: {
    nuqs: '^2.9.0',
  },
  mantine: {
    '@mantine/core': '^9.0.0',
    '@mantine/hooks': '^9.0.0',
    clsx: '^2.1.1',
  },
};

export const eslintDependencies = {
  'code-checks': {
    '@eslint/js': '^9.39.0',
    eslint: '^9.39.0',
    globals: '^17.15.0',
    'eslint-config-prettier': '^10.1.8',
    'eslint-import-resolver-typescript': '^4.4.4',
    'eslint-plugin-import-x': '^4.19.0',
    'eslint-plugin-jsx-a11y': '^6.10.2',
    'eslint-plugin-react': '^7.37.5',
    'eslint-plugin-react-hooks': '^7.0.0',
    'eslint-plugin-react-native': '^5.0.0',
    'eslint-plugin-react-native-unistyles': '^3.0.7',
    'eslint-plugin-unused-imports': '^4.2.0',
    '@stylistic/eslint-plugin': '^5.10.0',
    '@typescript-eslint/eslint-plugin': '^8.74.0',
    '@typescript-eslint/parser': '^8.74.0',
    'typescript-eslint': '^8.74.0',
  },
  'next-app': {
    'eslint-config-next': '~16.5.1',
  },
};

export const devDependencies = {
  oxlint: {
    oxlint: '1.93.0',
    oxfmt: '0.78.0',
  },
  'code-checks': {
    ...eslintDependencies['code-checks'],
    prettier: '^3.6.2',
    husky: '^9.1.7',
    'lint-staged': '^16.2.4',
    'tsc-files': '^1.1.4',
    stylelint: '^17.12.0',
    'stylelint-config-standard-scss': '^17.0.0',
  },
  'expo-app': {
    '@types/lodash-es': '^4.17.12',
    '@types/react': '~19.3.0',
    '@types/react-dom': '~19.3.0',
    '@expo/cli': '^58.1.25',
    '@react-native/jest-preset': '0.88.2',
    'babel-preset-expo': '~58.0.0',
    'reactotron-react-native': '^5.1.18',
    'reactotron-redux': '^3.2.1',
  },
  'next-app': {
    ...eslintDependencies['next-app'],
    '@types/lodash-es': '^4.17.12',
    '@types/react': '~19.3.0',
    '@types/react-dom': '~19.3.0',
    'babel-plugin-react-compiler': '^1.0.0',
  },
  'next-tests': {
    vite: '8.1.7',
    vitest: '4.1.12',
    '@vitejs/plugin-react': '5.2.0',
    jsdom: '27.4.0',
    '@testing-library/react': '16.3.2',
    '@testing-library/dom': '10.4.1',
    playwright: '1.65.1',
    'vitest-browser-react': '2.1.0',
    sass: '1.97.2',
  },
  'repo-config': {
    syncpack: '^15.3.2',
    'cross-env': '^10.1.0',
    typescript: '~6.0.3',
  },
  auth: {
    '@types/luxon': '3.7.2',
  },
  'next-auth': {
    '@types/js-cookie': '^3.0.6',
  },
  mantine: {
    postcss: '^8.5.8',
    'postcss-preset-mantine': '^1.18.0',
    'postcss-simple-vars': '^7.0.1',
  },
};
